/* Hands-free KROO in KROOPY (same code as KROO on the computer): listens to the microphone while the page
   is open and reacts when you say «KROO». Everything is decided on this device; only the phrase that
   follows a confirmed «KROO» is sent to be transcribed. */
import { $t } from '@/lib/i18n';
import { audioContext, openMic as openStream } from '@/lib/kroo';
import { buildModel, RATE, Resampler, score, Segmenter, toWav, windowFrames, type MelSegment, type Sensitivity, type WakeModel } from './engine';

const KEY = 'kroopy:kroo-wake';
const HOP = 160;

// ---------- modelo guardado ----------

export function loadModel(): WakeModel | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return m?.version === 2 && Array.isArray(m.templates) && m.templates.length ? (m as WakeModel) : null;
  } catch {
    return null;
  }
}

export function saveModel(m: WakeModel | null) {
  if (m) localStorage.setItem(KEY, JSON.stringify(m));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event('kroo-wake-model'));
}

/** Avisa cuando cambia el modelo (en esta ventana o en otra). */
export function onModelChange(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener('storage', onStorage);
  window.addEventListener('kroo-wake-model', cb);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('kroo-wake-model', cb);
  };
}

// ---------- micrófono ----------

/** Opens the microphone and delivers 16 kHz audio in pieces. Returns the function that closes it.
    Uses the page's shared AudioContext (unlocked by a tap, which iOS requires). */
export async function openMic(onPcm: (x: Float32Array) => void): Promise<() => void> {
  const stream = await openStream();
  const ctx = audioContext();
  await ctx.resume().catch(() => {});
  const src = ctx.createMediaStreamSource(stream);
  // ScriptProcessor: sencillo y sin archivos extra; 2048 muestras ≈ 43 ms a 48 kHz.
  const proc = ctx.createScriptProcessor(2048, 1, 1);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(proc);
  proc.connect(mute);
  mute.connect(ctx.destination);
  const rs = new Resampler(ctx.sampleRate / RATE);
  proc.onaudioprocess = (e) => onPcm(rs.push(e.inputBuffer.getChannelData(0)));
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    proc.onaudioprocess = null;
    proc.disconnect();
    src.disconnect();
    mute.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };
}

const rmsOf = (x: Float32Array) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
};

function concat(parts: Float32Array[]) {
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---------- detector ----------

export interface WakeEvents {
  /** Nivel 0–1 del micro. */
  onLevel?(level: number): void;
  /** Puntuación de cada trozo de voz evaluado (para la prueba en Ajustes). */
  onScore?(r: { distance: number; threshold: number; match: boolean }): void;
  /**
   * Parece «KROO» (decidido en este equipo). Se sigue grabando EN SILENCIO mientras se confirma con
   * `confirm()` o se descarta con `reject()`: así un falso «KROO» no suena ni cambia nada en pantalla.
   * Recibe solo el trozo de la palabra (WAV de 16 kHz, ~1 s).
   */
  onCandidate?(wav: ArrayBuffer): void;
  /** «KROO» confirmado: KROO te escucha. `speaking` = ya estás diciendo la orden. */
  onWake?(speaking: boolean): void;
  /** La frase completa tras «KROO» (WAV de 16 kHz), o null si se canceló. */
  onUtterance?(wav: ArrayBuffer | null): void;
  onError?(message: string): void;
}

export interface WakeOptions {
  model: WakeModel;
  sensitivity: Sensitivity;
  /** Grabar la frase que sigue a «KROO» (false en la prueba de Ajustes). */
  capture?: boolean;
  /** Confirmar cada detección antes de reaccionar (onCandidate → confirm/reject). */
  verify?: boolean;
}

type Capture = {
  parts: Float32Array[];
  start: number;
  lastVoice: number;
  heard: boolean;
  /** null = confirmando; true = es «KROO». */
  verified: boolean | null;
  /** Si la frase terminó antes de confirmar, aquí espera. */
  done: ArrayBuffer | null;
};

/** Escucha continua: detecta «KROO» y graba lo que dices a continuación. */
export class WakeListener {
  private _paused = false;
  private close: (() => void) | null = null;
  private seg: Segmenter;
  private t = 0; // muestras procesadas
  private cooldownUntil = 0;
  private cap: Capture | null = null;
  private starting = false;
  /** Momentos (en muestras) de falsas alarmas recientes: si se acumulan, KROO se vuelve más exigente. */
  private rejects: number[] = [];

  constructor(
    private opts: WakeOptions,
    private ev: WakeEvents,
  ) {
    this.seg = this.makeSegmenter();
  }

  /** Mientras KROO está ocupado (hablando, pensando…) no se buscan nuevas activaciones. */
  get paused() {
    return this._paused;
  }
  set paused(p: boolean) {
    // Al volver de una pausa, un momento de margen: que no se active con el final de su propia voz.
    if (this._paused && !p) this.cooldownUntil = Math.max(this.cooldownUntil, this.t + RATE * 1.2);
    if (p && !this._paused) this.seg.reset();
    this._paused = p;
  }

  get running() {
    return !!this.close;
  }
  /** Grabando lo que dices tras un «KROO» confirmado. */
  get capturing() {
    return !!this.cap && this.cap.verified === true;
  }

  /** 1 = normal; menos de 1 = más exigente tras varias falsas alarmas seguidas. */
  get strictness() {
    const now = this.t;
    this.rejects = this.rejects.filter((r) => now - r < RATE * 600);
    const last3 = this.rejects.filter((r) => now - r < RATE * 180).length;
    if (this.rejects.length >= 6) return 0.8;
    if (last3 >= 3) return 0.88;
    return 1;
  }

  /** Era «KROO» de verdad: a partir de aquí KROO reacciona. */
  confirm() {
    const c = this.cap;
    if (!c || c.verified !== null) return;
    c.verified = true;
    this.ev.onWake?.(c.heard);
    if (c.done) {
      this.cap = null;
      this.ev.onUtterance?.(c.done);
    }
  }

  /** No era «KROO»: se descarta sin decir nada y se anota la falsa alarma. */
  reject() {
    const c = this.cap;
    if (!c || c.verified !== null) return;
    this.cap = null;
    this.rejects.push(this.t);
    // Tras varias seguidas, un respiro más largo (p. ej. si hay un vídeo o una llamada de fondo).
    this.cooldownUntil = this.t + RATE * (this.strictness < 1 ? 6 : 1);
    this.seg.reset();
  }

  setOptions(o: Partial<WakeOptions>) {
    this.opts = { ...this.opts, ...o };
    this.seg.candidateFrames = windowFrames(this.opts.model);
  }

  private makeSegmenter() {
    const s = new Segmenter({
      onLevel: (l) => this.ev.onLevel?.(l),
      onCandidate: (m) => this.candidate(m),
    });
    s.candidateFrames = windowFrames(this.opts.model);
    return s;
  }

  async start() {
    if (this.close || this.starting) return;
    this.starting = true;
    try {
      this.close = await openMic((x) => this.push(x));
    } catch {
      this.ev.onError?.($t('KROO can’t use the microphone. Allow it for this site in your browser settings.'));
    } finally {
      this.starting = false;
    }
  }

  stop() {
    this.close?.();
    this.close = null;
    if (this.cap) this.abortCapture();
    this.seg = this.makeSegmenter();
  }

  /** Corta la grabación en curso sin enviarla. */
  abortCapture() {
    const c = this.cap;
    if (!c) return;
    this.cap = null;
    this.cooldownUntil = this.t + RATE;
    if (c.verified) this.ev.onUtterance?.(null);
  }

  /** Procesa audio (16 kHz). Público para poder probarlo sin micrófono. */
  push(x: Float32Array) {
    // En pasos de 10 ms para que, si se detecta «KROO» a mitad de trozo, el resto vaya a la grabación.
    for (let o = 0; o < x.length; o += HOP) {
      const piece = x.subarray(o, Math.min(x.length, o + HOP));
      this.t += piece.length;
      // Si la confirmación no llega (sin internet…), se descarta a los 8 s.
      if (this.cap?.verified === null && this.t - this.cap.start > RATE * 8) this.reject();
      if (this.cap && !this.cap.done) this.capture(piece);
      else if (!this.cap) this.seg.push(piece);
    }
  }

  private candidate(m: MelSegment) {
    if (this.cap || this.paused || this.t < this.cooldownUntil) return;
    const raw = score(this.opts.model, m, this.opts.sensitivity);
    const r = { ...raw, threshold: raw.threshold * this.strictness };
    r.match = r.distance <= r.threshold;
    this.ev.onScore?.(r);
    if (!r.match) return;
    if (this.opts.capture === false) {
      this.cooldownUntil = this.t + RATE / 2;
      this.ev.onWake?.(false);
      return;
    }
    // El audio del trozo + lo que el segmentador tenía a medias = la grabación hasta ahora.
    const audio = this.seg.audio();
    const pending = this.seg.takeBuffer();
    this.seg.reset();
    const verify = this.opts.verify !== false && !!this.ev.onCandidate;
    this.cap = { parts: [audio, pending], start: this.t, lastVoice: this.t, heard: false, verified: verify ? null : true, done: null };
    if (verify) this.ev.onCandidate!(toWav(concat([audio, pending])));
    else this.ev.onWake?.(false);
  }

  private capture(piece: Float32Array) {
    const c = this.cap!;
    c.parts.push(piece.slice());
    const rms = rmsOf(piece);
    if (c.verified) this.ev.onLevel?.(Math.min(1, rms * 9));
    if (rms > this.seg.threshold) {
      c.lastVoice = this.t;
      c.heard = true;
    }
    const since = this.t - c.start;
    const silent = this.t - c.lastVoice;
    // Tras «KROO»: hasta 3,5 s para empezar a hablar; luego, 1,2 s de silencio cierran la frase; 12 s como máximo.
    const done = (c.heard && silent > RATE * 1.2) || (!c.heard && since > RATE * 3.5) || since > RATE * 12;
    if (!done) return;
    this.cooldownUntil = this.t + RATE;
    const all = concat(c.parts);
    // Quita el silencio final (deja 0,3 s) para que la transcripción sea más rápida.
    const keep = Math.min(all.length, all.length - Math.max(0, this.t - c.lastVoice - RATE * 0.3));
    const wav = toWav(all.subarray(0, Math.max(keep, RATE / 2)));
    if (c.verified === null) {
      // Aún confirmando: la frase espera (y si resulta no ser «KROO», se tira).
      c.done = wav;
      return;
    }
    this.cap = null;
    this.ev.onUtterance?.(wav);
  }
}

// ---------- entrenamiento ----------

export interface EnrollEvents {
  onLevel?(level: number): void;
  /** Una muestra aceptada (número de muestras hasta ahora). */
  onSample?(count: number): void;
  /** Aviso para repetir (demasiado larga, demasiado corta…). */
  onHint?(message: string): void;
}

/** Graba tus muestras de «KROO». */
export class Enroller {
  samples: MelSegment[] = [];
  /** El audio de cada muestra (16 kHz), para preparar también la comprobación local. Solo en memoria. */
  audios: Float32Array[] = [];
  private close: (() => void) | null = null;
  private seg = new Segmenter({
    onLevel: (l) => this.ev.onLevel?.(l),
    onEnd: (m, a) => this.end(m, a),
  });

  constructor(private ev: EnrollEvents) {
    this.seg.candidateFrames = 99_999;
  }

  async start() {
    this.close = await openMic((x) => this.seg.push(x));
  }

  stop() {
    this.close?.();
    this.close = null;
  }

  private end(m: MelSegment, audio: Float32Array) {
    const n = m.mel.length;
    if (n < 22) return this.ev.onHint?.($t('Too short. Say «KROO» clearly.'));
    if (n > 160) return this.ev.onHint?.($t('Too long: say just «KROO», nothing else.'));
    this.samples.push(m);
    this.audios.push(audio);
    this.ev.onSample?.(this.samples.length);
  }

  build(): WakeModel {
    return buildModel(this.samples);
  }
}
