// Oído de KROO: escucha el micrófono en segundo plano y avisa cuando dices «KROO». Todo se decide en
// este equipo; solo la frase que sigue a un «KROO» detectado se envía a transcribir.
import { buildModel, RATE, Resampler, score, Segmenter, toWav, windowFrames, type MelSegment, type Sensitivity, type WakeModel } from './engine';

const KEY = 'kroo.wake.v1';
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

/** Abre el micrófono y entrega audio a 16 kHz en trozos. Devuelve la función para cerrarlo. */
export async function openMic(onPcm: (x: Float32Array) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const ctx = new AudioContext();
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
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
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
  /** «KROO» detectado: empieza a grabar lo que sigue. */
  onWake?(): void;
  /** La frase completa tras «KROO» (WAV de 16 kHz), o null si se canceló. */
  onUtterance?(wav: ArrayBuffer | null): void;
  onError?(message: string): void;
}

export interface WakeOptions {
  model: WakeModel;
  sensitivity: Sensitivity;
  /** Grabar la frase que sigue a «KROO» (false en la prueba de Ajustes). */
  capture?: boolean;
}

/** Escucha continua: detecta «KROO» y graba lo que dices a continuación. */
export class WakeListener {
  private _paused = false;
  private close: (() => void) | null = null;
  private seg: Segmenter;
  private t = 0; // muestras procesadas
  private cooldownUntil = 0;
  private cap: { parts: Float32Array[]; start: number; lastVoice: number; heard: boolean } | null = null;
  private starting = false;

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
  get capturing() {
    return !!this.cap;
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
      this.ev.onError?.('No puedo usar el micrófono para oír «KROO». Revisa en Windows: Configuración → Privacidad → Micrófono.');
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
    if (!this.cap) return;
    this.cap = null;
    this.cooldownUntil = this.t + RATE;
    this.ev.onUtterance?.(null);
  }

  /** Procesa audio (16 kHz). Público para poder probarlo sin micrófono. */
  push(x: Float32Array) {
    // En pasos de 10 ms para que, si se detecta «KROO» a mitad de trozo, el resto vaya a la grabación.
    for (let o = 0; o < x.length; o += HOP) {
      const piece = x.subarray(o, Math.min(x.length, o + HOP));
      this.t += piece.length;
      if (this.cap) this.capture(piece);
      else this.seg.push(piece);
    }
  }

  private candidate(m: MelSegment) {
    if (this.cap || this.paused || this.t < this.cooldownUntil) return;
    const r = score(this.opts.model, m, this.opts.sensitivity);
    this.ev.onScore?.(r);
    if (!r.match) return;
    if (this.opts.capture === false) {
      this.cooldownUntil = this.t + RATE / 2;
      this.ev.onWake?.();
      return;
    }
    // El audio del trozo + lo que el segmentador tenía a medias = la grabación hasta ahora.
    const audio = this.seg.audio();
    const pending = this.seg.takeBuffer();
    this.seg.reset();
    this.cap = { parts: [audio, pending], start: this.t, lastVoice: this.t, heard: false };
    this.ev.onWake?.();
  }

  private capture(piece: Float32Array) {
    const c = this.cap!;
    c.parts.push(piece.slice());
    const rms = rmsOf(piece);
    this.ev.onLevel?.(Math.min(1, rms * 9));
    if (rms > this.seg.threshold) {
      c.lastVoice = this.t;
      c.heard = true;
    }
    const since = this.t - c.start;
    const silent = this.t - c.lastVoice;
    // Tras «KROO»: hasta 3,5 s para empezar a hablar; luego, 1,2 s de silencio cierran la frase; 12 s como máximo.
    const done = (c.heard && silent > RATE * 1.2) || (!c.heard && since > RATE * 3.5) || since > RATE * 12;
    if (!done) return;
    this.cap = null;
    this.cooldownUntil = this.t + RATE;
    const all = concat(c.parts);
    // Quita el silencio final (deja 0,3 s) para que la transcripción sea más rápida.
    const keep = Math.min(all.length, all.length - Math.max(0, this.t - c.lastVoice - RATE * 0.3));
    this.ev.onUtterance?.(toWav(all.subarray(0, Math.max(keep, RATE / 2))));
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
  private close: (() => void) | null = null;
  private seg = new Segmenter({
    onLevel: (l) => this.ev.onLevel?.(l),
    onEnd: (m) => this.end(m),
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

  private end(m: MelSegment) {
    const n = m.mel.length;
    if (n < 22) return this.ev.onHint?.('Muy corto. Di «KROO» con claridad.');
    if (n > 160) return this.ev.onHint?.('Demasiado largo: di solo «KROO», sin nada más.');
    this.samples.push(m);
    this.ev.onSample?.(this.samples.length);
  }

  build(): WakeModel {
    return buildModel(this.samples);
  }
}
