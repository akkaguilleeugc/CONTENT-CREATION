// Detección local de la palabra «KROO», sin internet: huellas de voz (MFCC) comparadas con alineamiento
// temporal dinámico (DTW) contra 3 muestras de tu propia voz. Código puro, sin DOM, para poder probarlo.

export const RATE = 16_000;
const FRAME = 400; // 25 ms
const HOP = 160; // 10 ms
const NFFT = 512;
const NMEL = 26;
const NCEP = 13;
const PRE_ROLL = 12; // tramas de antes del inicio de la voz (120 ms) para no perder la «K»

export type Mfcc = number[][]; // tramas × coeficientes

// ---------- MFCC ----------

const hamming = Float32Array.from({ length: FRAME }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));
const hz2mel = (f: number) => 2595 * Math.log10(1 + f / 700);
const mel2hz = (m: number) => 700 * (10 ** (m / 2595) - 1);

const melBank: { start: number; weights: Float32Array }[] = (() => {
  const lo = hz2mel(60);
  const hi = hz2mel(7600);
  const pts = Array.from({ length: NMEL + 2 }, (_, i) => Math.floor(((NFFT + 1) * mel2hz(lo + ((hi - lo) * i) / (NMEL + 1))) / RATE));
  return Array.from({ length: NMEL }, (_, m) => {
    const [a, b, c] = [pts[m], pts[m + 1], pts[m + 2]];
    const w = new Float32Array(c - a + 1);
    for (let k = a; k <= c; k++) w[k - a] = k < b ? (k - a) / Math.max(1, b - a) : (c - k) / Math.max(1, c - b);
    return { start: a, weights: w };
  });
})();

const dct: Float32Array[] = Array.from({ length: NCEP }, (_, k) =>
  Float32Array.from({ length: NMEL }, (_, n) => Math.cos((Math.PI * k * (n + 0.5)) / NMEL) * Math.sqrt((k === 0 ? 1 : 2) / NMEL)),
);

// FFT radix-2 en sitio.
const bitrev = Uint16Array.from({ length: NFFT }, (_, i) => {
  let r = 0;
  for (let b = 0, x = i; b < Math.log2(NFFT); b++, x >>= 1) r = (r << 1) | (x & 1);
  return r;
});
const cosT = Float32Array.from({ length: NFFT / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / NFFT));
const sinT = Float32Array.from({ length: NFFT / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / NFFT));
const re = new Float32Array(NFFT);
const im = new Float32Array(NFFT);

function powerSpectrum(frame: Float32Array): Float32Array {
  re.fill(0);
  im.fill(0);
  for (let i = 0; i < FRAME; i++) re[bitrev[i]] = frame[i];
  for (let i = FRAME; i < NFFT; i++) re[bitrev[i]] = 0;
  for (let size = 2; size <= NFFT; size <<= 1) {
    const half = size >> 1;
    const step = NFFT / size;
    for (let s = 0; s < NFFT; s += size) {
      for (let j = 0; j < half; j++) {
        const k = j * step;
        const a = s + j;
        const b = a + half;
        const tr = re[b] * cosT[k] - im[b] * sinT[k];
        const ti = re[b] * sinT[k] + im[b] * cosT[k];
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  const p = new Float32Array(NFFT / 2 + 1);
  for (let i = 0; i <= NFFT / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i];
  return p;
}

/** Energías en bandas mel de una trama de 400 muestras (16 kHz). */
export function melFrame(samples: Float32Array, prev = 0): Float32Array {
  const f = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) f[i] = (samples[i] - 0.97 * (i ? samples[i - 1] : prev)) * hamming[i];
  const p = powerSpectrum(f);
  const mel = new Float32Array(NMEL);
  for (let m = 0; m < NMEL; m++) {
    const { start, weights } = melBank[m];
    let s = 0;
    for (let k = 0; k < weights.length; k++) s += weights[k] * (p[start + k] ?? 0);
    mel[m] = s;
  }
  return mel;
}

/** Cepstro de una trama a partir de sus energías mel (log + DCT). */
export function cepstrum(mel: ArrayLike<number>): number[] {
  const logm = new Float32Array(NMEL);
  for (let m = 0; m < NMEL; m++) logm[m] = Math.log(mel[m] + 1e-6);
  const out: number[] = new Array(NCEP);
  for (let k = 0; k < NCEP; k++) {
    let s = 0;
    const row = dct[k];
    for (let n = 0; n < NMEL; n++) s += row[n] * logm[n];
    out[k] = s;
  }
  return out;
}

/** Normalización cepstral (resta la media y escala) para que el micro y la sala importen menos. */
export function normalize(frames: Mfcc): Mfcc {
  return normalizeLike(frames, frames);
}

/** Normaliza `rest` con la media y la escala de `ref`. */
function normalizeLike(ref: Mfcc, rest: Mfcc): Mfcc {
  if (!rest.length || !ref.length) return [];
  const d = ref[0].length;
  const mean = new Array(d).fill(0);
  for (const f of ref) for (let i = 0; i < d; i++) mean[i] += f[i] / ref.length;
  const sd = new Array(d).fill(0);
  for (const f of ref) for (let i = 0; i < d; i++) sd[i] += (f[i] - mean[i]) ** 2 / ref.length;
  return rest.map((f) => f.map((v, i) => (v - mean[i]) / (Math.sqrt(sd[i]) + 1e-3)));
}

// ---------- DTW ----------

/**
 * Distancia media del mejor alineamiento entre la muestra `t` (entera) y el principio de `s`
 * (con final abierto: lo que dices después de «KROO» no cuenta).
 */
export function dtwPrefix(t: Mfcc, s: Mfcc): number {
  const n = t.length;
  const m = Math.min(s.length, Math.ceil(n * 1.7));
  if (n < 5 || m < Math.floor(n * 0.55)) return Infinity;
  const D = new Float64Array(n * m).fill(Infinity);
  const L = new Uint16Array(n * m);
  const d = t[0].length;
  const cost = (i: number, j: number) => {
    let sum = 0;
    for (let k = 1; k < d; k++) {
      const x = t[i][k] - s[j][k];
      sum += x * x;
    }
    return Math.sqrt(sum);
  };
  for (let i = 0; i < n; i++) {
    // banda de Sakoe-Chiba: no se permiten estiramientos absurdos
    const jLo = Math.max(0, Math.floor(i * 0.5) - 8);
    const jHi = Math.min(m - 1, Math.ceil(i * 1.9) + 8);
    for (let j = jLo; j <= jHi; j++) {
      const c = cost(i, j);
      if (i === 0 && j === 0) {
        D[0] = c;
        L[0] = 1;
        continue;
      }
      let best = Infinity;
      let len = 0;
      if (i > 0 && j > 0 && D[(i - 1) * m + j - 1] < Infinity) {
        best = D[(i - 1) * m + j - 1] + 2 * c;
        len = L[(i - 1) * m + j - 1] + 2;
      }
      if (i > 0 && D[(i - 1) * m + j] + c < best) {
        best = D[(i - 1) * m + j] + c;
        len = L[(i - 1) * m + j] + 1;
      }
      if (j > 0 && D[i * m + j - 1] + c < best) {
        best = D[i * m + j - 1] + c;
        len = L[i * m + j - 1] + 1;
      }
      D[i * m + j] = best;
      L[i * m + j] = len;
    }
  }
  let out = Infinity;
  for (let j = Math.floor(n * 0.55); j < m; j++) {
    const k = (n - 1) * m + j;
    if (D[k] < Infinity && L[k]) out = Math.min(out, D[k] / L[k]);
  }
  return out;
}

// ---------- modelo de la palabra ----------

/** Un trozo de voz tal y como lo da el micro: energías mel por trama + el ruido de fondo medido. */
export interface MelSegment {
  mel: Float32Array[];
  noise: Float32Array;
}

export interface WakeTemplate {
  /** Energías mel de tu «KROO» sin el ruido de la sala (redondeadas para guardarlas). */
  clean: number[][];
  /** Volumen de la voz en la muestra. */
  level: number;
  /** Ruido de fondo que había al grabarla (por banda). */
  noise: number[];
}

export interface WakeModel {
  version: 2;
  templates: WakeTemplate[];
  /** Distancia típica entre tus muestras: la base del umbral. */
  base: number;
  createdAt: number;
}

// Más estricto que en 1.2: ahora además cada detección se confirma (en silencio) antes de reaccionar.
export const SENSITIVITY = { baja: 1.22, normal: 1.38, alta: 1.6 } as const;
export type Sensitivity = keyof typeof SENSITIVITY;

/** Potencia de voz (sin ruido) de cada trama. */
function speechPower(mel: ArrayLike<number>[], noise: ArrayLike<number>) {
  return mel.map((f) => {
    let p = 0;
    for (let m = 0; m < NMEL; m++) p += Math.max(0, f[m] - noise[m]);
    return p;
  });
}

/** Volumen de un trozo: media de la mitad más fuerte de sus tramas (robusto a silencios y colas). */
function level(power: number[]) {
  const s = [...power].sort((a, b) => b - a);
  const top = s.slice(0, Math.max(1, Math.ceil(s.length / 2)));
  return top.reduce((a, b) => a + b, 0) / top.length || 1e-9;
}

/** Recorta las tramas sin voz del principio y del final de una muestra de entrenamiento. */
function trim(seg: MelSegment): Float32Array[] {
  const p = speechPower(seg.mel, seg.noise);
  const peak = Math.max(...p, 1e-12);
  let a = 0;
  let b = p.length - 1;
  while (a < b && p[a] < peak * 0.02) a++;
  while (b > a && p[b] < peak * 0.02) b--;
  return seg.mel.slice(Math.max(0, a - 2), Math.min(p.length, b + 3));
}

export function makeTemplate(seg: MelSegment): WakeTemplate {
  const frames = trim(seg);
  const clean = frames.map((f) => Array.from(f, (v, m) => Math.max(0, v - seg.noise[m])));
  const round = (v: number) => (v === 0 ? 0 : Number(v.toPrecision(4)));
  return {
    clean: clean.map((f) => f.map(round)),
    level: level(speechPower(clean, new Float32Array(NMEL))),
    noise: Array.from(seg.noise, round),
  };
}

/**
 * Compara una plantilla con un trozo oído. Antes de comparar pone la plantilla al mismo volumen que el
 * trozo y deja a los dos con el mismo ruido de fondo (el mayor de los dos): así da igual si hay
 * ventilador, si hablas bajito o si entrenaste en otra habitación.
 */
function distance(t: WakeTemplate, seg: MelSegment): number {
  const n = t.clean.length;
  const win = seg.mel.slice(0, Math.ceil(n * 1.7));
  if (win.length < Math.floor(n * 0.55)) return Infinity;
  const head = win.slice(0, Math.ceil(n * 1.1));
  const g = level(speechPower(head, seg.noise)) / t.level;
  const floor = Array.from({ length: NMEL }, (_, m) => Math.max(seg.noise[m], g * t.noise[m]));
  const tmpl = t.clean.map((f) => cepstrum(f.map((v, m) => v * g + floor[m])));
  const test = win.map((f) => cepstrum(f.map((v, m) => v + floor[m] - seg.noise[m])));
  return dtwPrefix(normalize(tmpl), normalizeLike(test.slice(0, head.length), test));
}

export function buildModel(samples: MelSegment[]): WakeModel {
  const templates = samples.map(makeTemplate);
  const pairs: number[] = [];
  samples.forEach((s, b) => templates.forEach((t, a) => a !== b && pairs.push(distance(t, s))));
  const finite = pairs.filter(Number.isFinite);
  const base = finite.length ? finite.reduce((x, y) => x + y, 0) / finite.length : 0.6;
  return { version: 2, templates, base: Math.max(0.35, base), createdAt: Date.now() };
}

/** Puntuación de un trozo (menor = más parecido) y el umbral con la sensibilidad elegida. */
export function score(model: WakeModel, seg: MelSegment, sens: Sensitivity = 'normal') {
  let best = Infinity;
  for (const t of model.templates) best = Math.min(best, distance(t, seg));
  const threshold = model.base * SENSITIVITY[sens];
  return { distance: best, threshold, match: best <= threshold };
}

/** Cuántas tramas hace falta oír para decidir (la muestra más larga × 1.7). */
export function windowFrames(model: WakeModel) {
  return Math.ceil(Math.max(...model.templates.map((t) => t.clean.length)) * 1.7);
}

// ---------- segmentación por voz (VAD) ----------

export interface SegmenterEvents {
  /** Empieza a oírse voz tras un silencio. */
  onStart?(): void;
  /** Hay suficiente voz para decidir si era «KROO» (llamado una vez por trozo). */
  onCandidate?(seg: MelSegment, audio: Float32Array): void;
  /** Termina el trozo de voz. */
  onEnd?(seg: MelSegment, audio: Float32Array): void;
  /** Nivel de 0 a 1 para animaciones. */
  onLevel?(level: number): void;
}

/**
 * Trocea el audio de 16 kHz en frases separadas por silencios y calcula sus MFCC.
 * `candidateFrames` = cuántas tramas hacen falta para evaluar (≈ la muestra más larga × 1.7).
 */
export class Segmenter {
  private buf = new Float32Array(0);
  private prevSample = 0;
  private noise = 0.004;
  private loud = 0;
  private quiet = 0;
  private active = false;
  private ring: { mel: Float32Array; audio: Float32Array }[] = [];
  private seg: { mel: Float32Array; audio: Float32Array }[] = [];
  /** Ruido de fondo por banda mel (media móvil de las tramas sin voz). */
  private noiseMel: Float32Array | null = null;
  private sent = false;
  private frames = 0;
  candidateFrames = 120;
  endSilenceFrames = 28; // 280 ms
  maxFrames = 1200; // 12 s

  constructor(private ev: SegmenterEvents) {}

  get speaking() {
    return this.active;
  }

  /** Umbral de voz actual (RMS), según el ruido de fondo medido. */
  get threshold() {
    return Math.max(0.008, this.noise * 3.2);
  }

  /** Muestras recibidas que aún no forman una trama completa (van justo después del audio del trozo). */
  takeBuffer() {
    const b = this.buf;
    this.buf = new Float32Array(0);
    return b;
  }

  reset() {
    this.active = false;
    this.seg = [];
    this.sent = false;
    this.loud = 0;
    this.quiet = 0;
  }

  push(samples: Float32Array) {
    const merged = new Float32Array(this.buf.length + samples.length);
    merged.set(this.buf);
    merged.set(samples, this.buf.length);
    let off = 0;
    while (off + FRAME <= merged.length) {
      const frame = merged.subarray(off, off + FRAME);
      this.frame(frame, off ? merged[off - 1] : this.prevSample);
      off += HOP;
    }
    this.prevSample = merged[off - 1] ?? this.prevSample;
    this.buf = merged.slice(off);
  }

  private frame(frame: Float32Array, prev: number) {
    this.frames++;
    let e = 0;
    for (let i = 0; i < frame.length; i++) e += frame[i] * frame[i];
    const rms = Math.sqrt(e / frame.length);
    // suelo de ruido adaptativo: baja rápido, sube despacio
    if (!this.active) this.noise = rms < this.noise ? this.noise * 0.9 + rms * 0.1 : this.noise * 0.998 + rms * 0.002;
    this.noise = Math.max(this.noise, 0.0015);
    const threshold = Math.max(0.008, this.noise * 3.2);
    this.ev.onLevel?.(Math.min(1, rms * 9));

    const item = { mel: melFrame(frame, prev), audio: frame.slice(0, HOP) };
    if (!this.active) {
      if (rms <= threshold) {
        if (!this.noiseMel) this.noiseMel = item.mel.slice();
        else for (let m = 0; m < NMEL; m++) this.noiseMel[m] = this.noiseMel[m] * 0.95 + item.mel[m] * 0.05;
      }
      this.ring.push(item);
      if (this.ring.length > PRE_ROLL) this.ring.shift();
      this.loud = rms > threshold ? this.loud + 1 : 0;
      if (this.loud >= 3) {
        this.active = true;
        this.quiet = 0;
        this.sent = false;
        this.seg = [...this.ring];
        this.ring = [];
        this.ev.onStart?.();
      }
      return;
    }
    this.seg.push(item);
    this.quiet = rms > threshold * 0.8 ? 0 : this.quiet + 1;
    if (!this.sent && this.seg.length >= this.candidateFrames) {
      this.sent = true;
      this.ev.onCandidate?.(this.melSeg(), this.audio());
    }
    if (this.quiet >= this.endSilenceFrames || this.seg.length >= this.maxFrames) {
      const speech = this.seg.length - this.quiet;
      if (!this.sent && speech >= 18) this.ev.onCandidate?.(this.melSeg(speech), this.audio());
      this.ev.onEnd?.(this.melSeg(speech), this.audio());
      this.reset();
    }
  }

  private melSeg(upTo = this.seg.length): MelSegment {
    return { mel: this.seg.slice(0, upTo).map((x) => x.mel), noise: this.noiseMel?.slice() ?? new Float32Array(NMEL) };
  }
  /** Audio (16 kHz) del trozo hasta ahora. */
  audio() {
    const out = new Float32Array(this.seg.length * HOP);
    this.seg.forEach((x, i) => out.set(x.audio, i * HOP));
    return out;
  }
}

// ---------- utilidades de audio ----------

/** Pasa a 16 kHz trozo a trozo, sin perder muestras entre trozos (media por bloques). */
export class Resampler {
  private acc = 0;
  private cnt = 0;
  private t = 0;
  private edge: number;
  constructor(private ratio: number) {
    this.edge = ratio;
  }
  push(x: Float32Array): Float32Array {
    if (Math.abs(this.ratio - 1) < 1e-6) return x.slice();
    const out = new Float32Array(Math.ceil(x.length / this.ratio) + 1);
    let n = 0;
    for (let i = 0; i < x.length; i++) {
      this.acc += x[i];
      this.cnt++;
      if (++this.t >= this.edge) {
        out[n++] = this.acc / this.cnt;
        this.acc = 0;
        this.cnt = 0;
        this.edge += this.ratio;
      }
    }
    if (this.t > 1e7) {
      this.t -= 1e7;
      this.edge -= 1e7;
    }
    return out.subarray(0, n);
  }
}

/** Pasa de la frecuencia del micro a 16 kHz (promedio por bloques: suficiente para voz). */
export function downsample(input: Float32Array, from: number): Float32Array {
  if (from === RATE) return input.slice();
  const ratio = from / RATE;
  const n = Math.floor(input.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(input.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let k = a; k < b; k++) s += input[k];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

/** WAV PCM 16 bits mono para enviar a la transcripción. */
export function toWav(samples: Float32Array, rate = RATE): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return buf;
}

// ---------- texto ----------

const WAKE_RE = /^(?:(?:oye|hey|ey|eh|hola|vale|ok|okay)\s+)?(?:kroo+|krou|kru+|cru+|crou|croo+|kro|cro|crew|krew|gru|kuru|cruz|crus|kroos)\b[\s,.:;!¡?¿-]*/i;

/** Si el texto empieza por «KROO» (o cómo lo suele escribir la transcripción), devuelve lo que sigue. */
export function matchWake(text: string): { rest: string } | null {
  const t = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^[\s¡¿"'«»(),.]+/, '')
    .trim();
  const m = t.match(WAKE_RE);
  if (!m) return null;
  // devolvemos el resto con sus tildes: cortamos el texto original por la misma longitud
  const original = text.normalize('NFC').replace(/^[\s¡¿"'«»(),.]+/, '').trim();
  const rest = original.slice(m[0].length).replace(/^[\s,.:;!¡?¿-]+/, '').trim();
  return { rest };
}
