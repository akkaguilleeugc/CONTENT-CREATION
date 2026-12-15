// Comprobación local de «KROO», sin internet y sin coste por comprobación.
//
// 1. Rasgos de voz: el modelo abierto «speech_embedding» de Google (Apache 2.0), en la versión que publica
//    openWakeWord (Apache 2.0). Convierte ~0,8 s de audio en 96 números que describen qué se dice.
//    Aquí está reescrito en TypeScript puro (sin librerías): 25 capas pequeñas, ~1,3 MB de pesos.
// 2. Un clasificador diminuto (96×4 → 16 → 1) entrenado en este PC con TUS muestras de «KROO» contra
//    ejemplos de voz que no lo son (incluidas variaciones de tu propia voz sin la «KR» del principio).
//
// Código puro (sin Node ni DOM) para poder probarlo y usarlo en un hilo aparte.

export const RATE = 16_000;
const NFFT = 512;
const HOP = 160;
const NMEL = 32;
const WIN = 76; // tramas mel por ventana de rasgos (~0,8 s)
const EMB = 96;
/** Ventanas (en tramas mel desde el inicio del recorte rellenado) que forman un vector: la palabra y lo que la rodea. */
const STARTS = [20, 28, 36, 44];
/** Desplazamientos que se prueban al comprobar (±80 ms), por si el inicio de la voz se detecta un poco antes o después. */
const SHIFTS = [-8, -4, 0, 4, 8];
export const FEAT = STARTS.length * EMB;
const LEAD = 0.15; // s antes del inicio de la voz
const CLIP = 1.0; // s que se miran desde ahí
const PRE = 0.4; // s de relleno (ruido suave) antes del recorte
const TOTAL = 2.0; // s del recorte rellenado

// Capas del modelo de rasgos: [salidas, entradas, alto, ancho, relleno en ancho, activación] o [0, alto, ancho] = max-pool.
const OPS = [
  [24, 1, 3, 3, 1, 1],
  [24, 24, 1, 3, 1, 1],
  [24, 24, 3, 1, 0, 1],
  [0, 2, 2],
  [48, 24, 1, 3, 1, 1],
  [48, 48, 3, 1, 0, 1],
  [48, 48, 1, 3, 1, 1],
  [48, 48, 3, 1, 0, 1],
  [0, 1, 2],
  [72, 48, 1, 3, 1, 1],
  [72, 72, 3, 1, 0, 1],
  [72, 72, 1, 3, 1, 1],
  [72, 72, 3, 1, 0, 1],
  [0, 2, 2],
  [96, 72, 1, 3, 1, 1],
  [96, 96, 3, 1, 0, 1],
  [96, 96, 1, 3, 1, 1],
  [96, 96, 3, 1, 0, 1],
  [0, 1, 2],
  [96, 96, 1, 3, 1, 1],
  [96, 96, 3, 1, 0, 1],
  [96, 96, 1, 3, 1, 1],
  [96, 96, 3, 1, 0, 1],
  [0, 2, 2],
  [96, 96, 3, 1, 0, 0],
];

type Layer = { kind: 'conv'; o: number; i: number; kh: number; kw: number; pw: number; act: boolean; w: Float32Array; b: Float32Array } | { kind: 'pool'; kh: number; kw: number };

export interface Weights {
  window: Float32Array;
  melW: Float32Array;
  layers: Layer[];
}

/** Lee `kws-embed.bin`: ventana (512) | filtros mel (257×32) | por capa: pesos y sesgos (float32). */
export function loadWeights(bytes: Uint8Array): Weights {
  const all = new Float32Array(bytes.byteLength / 4);
  new Uint8Array(all.buffer).set(bytes.subarray(0, all.length * 4));
  let off = 0;
  const take = (n: number) => {
    const v = all.subarray(off, off + n);
    off += n;
    return v;
  };
  const window = take(NFFT);
  const melW = take((NFFT / 2 + 1) * NMEL);
  const layers: Layer[] = OPS.map((op) => {
    if (op[0] === 0) return { kind: 'pool', kh: op[1], kw: op[2] };
    const [o, i, kh, kw, pw, act] = op;
    return { kind: 'conv', o, i, kh, kw, pw, act: !!act, w: take(o * i * kh * kw), b: take(o) };
  });
  if (off !== all.length) throw new Error('Pesos de voz con un tamaño inesperado.');
  return { window, melW, layers };
}

// ---------- espectrograma mel (igual que el modelo «melspectrogram» de openWakeWord) ----------

let fftCache: { rev: Uint16Array; cos: Float32Array; sin: Float32Array } | null = null;
function fftTables() {
  if (fftCache) return fftCache;
  const bits = Math.log2(NFFT);
  const rev = new Uint16Array(NFFT);
  for (let i = 0; i < NFFT; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float32Array(NFFT / 2);
  const sin = new Float32Array(NFFT / 2);
  for (let i = 0; i < NFFT / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / NFFT);
    sin[i] = -Math.sin((2 * Math.PI * i) / NFFT);
  }
  return (fftCache = { rev, cos, sin });
}

function fft(re: Float64Array, im: Float64Array) {
  const { rev, cos, sin } = fftTables();
  for (let i = 0; i < NFFT; i++) {
    const j = rev[i];
    if (j > i) {
      const t = re[i];
      re[i] = re[j];
      re[j] = t;
    }
  }
  for (let size = 2; size <= NFFT; size <<= 1) {
    const half = size >> 1;
    const step = NFFT / size;
    for (let s = 0; s < NFFT; s += size) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step];
        const n = sin[k * step];
        const a = s + k;
        const b = a + half;
        const tr = re[b] * c - im[b] * n;
        const ti = re[b] * n + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/** Espectrograma mel en la escala que espera el modelo de rasgos: tramas × 32 (cada 10 ms). */
export function melspec(x: Float32Array, w: Weights): { data: Float32Array; frames: number } {
  const frames = x.length < NFFT ? 0 : Math.floor((x.length - NFFT) / HOP) + 1;
  const data = new Float32Array(frames * NMEL);
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  const pw = new Float64Array(NFFT / 2 + 1);
  let max = -Infinity;
  for (let f = 0; f < frames; f++) {
    const o = f * HOP;
    for (let k = 0; k < NFFT; k++) {
      re[k] = x[o + k] * 32767 * w.window[k];
      im[k] = 0;
    }
    fft(re, im);
    for (let b = 0; b <= NFFT / 2; b++) pw[b] = re[b] * re[b] + im[b] * im[b];
    for (let m = 0; m < NMEL; m++) {
      let s = 0;
      for (let b = 0; b <= NFFT / 2; b++) s += pw[b] * w.melW[b * NMEL + m];
      const db = (10 * Math.log(Math.max(s, 1e-10))) / Math.LN10;
      data[f * NMEL + m] = db;
      if (db > max) max = db;
    }
  }
  const floor = max - 80;
  for (let i = 0; i < data.length; i++) data[i] = Math.max(data[i], floor) / 10 + 2;
  return { data, frames };
}

// ---------- modelo de rasgos ----------

function conv(inp: Float32Array, C: number, H: number, W: number, l: Extract<Layer, { kind: 'conv' }>) {
  const { o: O, kh, kw, pw } = l;
  const Ho = H - kh + 1;
  const Wo = W + 2 * pw - kw + 1;
  const plane = Ho * Wo;
  const out = new Float32Array(O * plane);
  for (let o = 0; o < O; o++) out.fill(l.b[o], o * plane, (o + 1) * plane);
  // Por cada (canal, desplazamiento) se prepara el plano de entrada desplazado una vez y se suma a todas
  // las salidas: el bucle interno recorre el plano entero seguido, que es lo que más rápido va.
  const col = new Float32Array(plane);
  for (let c = 0; c < C; c++) {
    const ib = c * H * W;
    for (let ky = 0; ky < kh; ky++) {
      for (let kx = 0; kx < kw; kx++) {
        const dx = kx - pw;
        const x0 = Math.max(0, -dx);
        const x1 = Math.min(Wo, W - dx);
        col.fill(0);
        for (let y = 0; y < Ho; y++) {
          const ir = ib + (y + ky) * W + dx;
          const cr = y * Wo;
          for (let x = x0; x < x1; x++) col[cr + x] = inp[ir + x];
        }
        for (let o = 0; o < O; o++) {
          const wt = l.w[((o * C + c) * kh + ky) * kw + kx];
          if (wt === 0) continue;
          const ob = o * plane;
          for (let p = 0; p < plane; p++) out[ob + p] += wt * col[p];
        }
      }
    }
  }
  if (l.act) for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i] > 0 ? out[i] : out[i] * 0.2, -0.4);
  return { out, C: O, H: Ho, W: Wo };
}

function pool(inp: Float32Array, C: number, H: number, W: number, kh: number, kw: number) {
  const Ho = Math.floor(H / kh);
  const Wo = Math.floor(W / kw);
  const out = new Float32Array(C * Ho * Wo);
  for (let c = 0; c < C; c++)
    for (let y = 0; y < Ho; y++)
      for (let x = 0; x < Wo; x++) {
        let m = -Infinity;
        for (let a = 0; a < kh; a++) for (let b = 0; b < kw; b++) m = Math.max(m, inp[c * H * W + (y * kh + a) * W + x * kw + b]);
        out[(c * Ho + y) * Wo + x] = m;
      }
  return { out, C, H: Ho, W: Wo };
}

/**
 * Rasgos de `count` ventanas seguidas que empiezan en `start` y avanzan de 8 en 8 tramas (80 ms).
 * La red solo mira hacia delante y reduce el tiempo ×8, así que una sola pasada sobre el tramo entero
 * da exactamente lo mismo que pasar cada ventana por separado, pero unas 3 veces más rápido.
 */
export function embedRun(mel: { data: Float32Array; frames: number }, start: number, count: number, w: Weights): Float32Array[] {
  const T = WIN + 8 * (count - 1);
  if (start < 0 || start + T > mel.frames) throw new Error('Recorte demasiado corto.');
  let x = { out: mel.data.slice(start * NMEL, (start + T) * NMEL), C: 1, H: T, W: NMEL };
  for (const l of w.layers) x = l.kind === 'conv' ? conv(x.out, x.C, x.H, x.W, l) : pool(x.out, x.C, x.H, x.W, l.kh, l.kw);
  // salida: 96 canales × count × 1
  const res: Float32Array[] = [];
  for (let t = 0; t < count; t++) {
    const e = new Float32Array(EMB);
    for (let c = 0; c < EMB; c++) e[c] = x.out[c * x.H * x.W + t * x.W];
    res.push(e);
  }
  return res;
}

// ---------- recorte alrededor de la palabra ----------

/** Generador pseudoaleatorio con semilla (para que el entrenamiento sea repetible). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const gauss = () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = next();
    v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return { next, gauss, range: (a: number, b: number) => a + (b - a) * next(), int: (n: number) => Math.floor(next() * n) };
}
export type Rng = ReturnType<typeof rng>;

function frameRms(x: Float32Array) {
  const n = Math.floor(x.length / HOP);
  const r = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) e += x[i] * x[i];
    r[f] = Math.sqrt(e / HOP);
  }
  return r;
}

function percentile(v: Float32Array, p: number) {
  if (!v.length) return 0;
  const s = Float32Array.from(v).sort();
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

/** Dónde empieza la voz (en muestras): 3 tramas seguidas por encima del ruido de fondo. */
export function onset(x: Float32Array): number {
  const r = frameRms(x);
  if (!r.length) return 0;
  let peak = 0;
  for (const v of r) peak = Math.max(peak, v);
  const th = Math.max(peak * 0.08, percentile(r, 10) * 2.5, 0.002);
  for (let f = 0; f + 2 < r.length; f++) if (r[f] > th && r[f + 1] > th && r[f + 2] > th) return f * HOP;
  return 0;
}

/** Dónde acaba la voz (en muestras). */
export function offset(x: Float32Array): number {
  const r = frameRms(x);
  let peak = 0;
  for (const v of r) peak = Math.max(peak, v);
  const th = Math.max(peak * 0.08, percentile(r, 10) * 2.5, 0.002);
  for (let f = r.length - 1; f >= 2; f--) if (r[f] > th && r[f - 1] > th && r[f - 2] > th) return (f + 1) * HOP;
  return x.length;
}

/** El trozo que se compara: desde 0,15 s antes de la voz, 1 s, rodeado de ruido suave del nivel del fondo. */
export function padded(x: Float32Array, r: Rng, jitter = 0): Float32Array {
  const a = Math.max(0, Math.min(x.length, onset(x) - Math.round(LEAD * RATE) + jitter));
  const c = x.subarray(a, Math.min(x.length, a + Math.round(CLIP * RATE)));
  const nr = Math.max(percentile(frameRms(c), 10), 1e-4);
  const out = new Float32Array(Math.round(TOTAL * RATE));
  const pre = Math.round(PRE * RATE);
  for (let i = 0; i < out.length; i++) out[i] = r.gauss() * nr;
  out.set(c.subarray(0, Math.min(c.length, out.length - pre)), pre);
  return out;
}

/**
 * Vectores de rasgos de un trozo (uno por desplazamiento). Con `shifts = false` solo el centrado
 * (para entrenar); al comprobar se prueban ±80 ms y se queda la mejor puntuación.
 */
export function features(x: Float32Array, w: Weights, r: Rng, shifts = true): Float32Array[] {
  const mel = melspec(padded(x, r), w);
  const offs = shifts ? SHIFTS : [0];
  // Ventanas que hacen falta, agrupadas por su resto módulo 8 para pasarlas de una vez.
  const need = new Set<number>();
  for (const d of offs) for (const s of STARTS) need.add(s + d);
  const emb = new Map<number, Float32Array>();
  const groups = new Map<number, number[]>();
  for (const s of need) groups.set(s % 8, [...(groups.get(s % 8) ?? []), s]);
  for (const list of groups.values()) {
    const lo = Math.min(...list);
    const hi = Math.max(...list);
    const run = embedRun(mel, lo, (hi - lo) / 8 + 1, w);
    for (const s of list) emb.set(s, run[(s - lo) / 8]);
  }
  return offs.map((d) => {
    const v = new Float32Array(FEAT);
    STARTS.forEach((s, i) => v.set(emb.get(s + d)!, i * EMB));
    return v;
  });
}

// ---------- aumentos para entrenar con pocas muestras ----------

function rms(x: Float32Array) {
  let e = 0;
  for (let i = 0; i < x.length; i++) e += x[i] * x[i];
  return Math.sqrt(e / Math.max(1, x.length));
}

function concat(parts: Float32Array[]) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function reversed(x: Float32Array) {
  return Float32Array.from(x).reverse();
}

function scaled(x: Float32Array, g: number) {
  return x.map((v) => v * g);
}

/** Velocidad ±8 % (interpolación lineal). */
function speed(x: Float32Array, f: number) {
  const n = Math.floor((x.length - 1) / f);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * f;
    const a = Math.floor(p);
    out[i] = x[a] + (x[a + 1] - x[a]) * (p - a);
  }
  return out;
}

/** Voces de fondo: varias frases del paquete mezcladas y desplazadas (ininteligible, como una tele o un bar). */
function babble(speech: Float32Array[], n: number, r: Rng) {
  const out = new Float32Array(n);
  for (let k = 0; k < 4; k++) {
    const s = speech[r.int(speech.length)];
    let o = -r.int(s.length);
    while (o < n) {
      for (let i = 0; i < s.length; i++) if (o + i >= 0 && o + i < n) out[o + i] += s[i];
      o += s.length;
    }
  }
  return out;
}

function addNoise(x: Float32Array, snrDb: number, kind: 'white' | 'babble', speech: Float32Array[], r: Rng) {
  let n: Float32Array;
  if (kind === 'white') {
    n = new Float32Array(x.length);
    for (let i = 0; i < n.length; i++) n[i] = r.gauss();
  } else n = babble(speech, x.length, r);
  const g = (rms(x) + 1e-9) / (rms(n) + 1e-9) / Math.pow(10, snrDb / 20);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] + n[i] * g;
  return out;
}

function augment(x: Float32Array, speech: Float32Array[], r: Rng) {
  let y = scaled(x, Math.pow(10, r.range(-12, 6) / 20));
  if (r.next() < 0.4) y = speed(y, r.range(0.92, 1.08));
  if (r.next() < 0.8) y = addNoise(y, r.range(6, 30), r.next() < 0.4 ? 'white' : 'babble', speech, r);
  return y;
}

/**
 * «KROO» seguido de una orden (como «KROO, pon música»). La orden sale del paquete de frases reales:
 * así el clasificador aprende a fijarse en cómo EMPIEZA el trozo y no en lo que viene detrás.
 */
function continued(x: Float32Array, speech: Float32Array[], r: Rng) {
  if (r.next() >= 0.5) return x;
  const end = offset(x);
  const next = speech[r.int(speech.length)];
  const gap = new Float32Array(Math.round(r.range(0.03, 0.3) * RATE));
  const word = x.subarray(onset(x), end);
  const g = ((rms(word) + 1e-9) / (rms(next) + 1e-9)) * r.range(0.5, 1.4);
  return concat([x.subarray(0, end), gap, scaled(next, g)]);
}

/** Tu voz sin la «KR» del principio, con otro arranque (como «su», «tú», «nu»…): ejemplos de lo que NO es «KROO». */
function reonset(x: Float32Array, kind: 'fric' | 'plos' | 'nasal', r: Rng) {
  const o = onset(x);
  const v = x.subarray(Math.min(x.length, o + Math.round(r.range(0.07, 0.13) * RATE)));
  const vr = rms(v.subarray(0, 3200)) + 1e-6;
  let head: Float32Array;
  if (kind === 'fric') {
    const n = Math.round(r.range(0.07, 0.15) * RATE);
    head = new Float32Array(n);
    const amp = vr * r.range(0.15, 0.5);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const g = r.gauss();
      head[i] = (g - prev) * amp;
      prev = g;
    }
  } else if (kind === 'plos') {
    const z = Math.round(r.range(0.02, 0.06) * RATE);
    head = new Float32Array(z + HOP);
    for (let i = z; i < head.length; i++) head[i] = r.gauss() * vr * 0.8;
  } else {
    const n = Math.round(r.range(0.06, 0.12) * RATE);
    const f0 = r.range(90, 220);
    head = new Float32Array(n);
    for (let i = 0; i < n; i++) head[i] = (Math.sin((2 * Math.PI * f0 * i) / RATE) * 0.6 + Math.sin((4 * Math.PI * f0 * i) / RATE) * 0.2) * vr * 0.5;
  }
  return concat([new Float32Array(o), head, v]);
}

export interface TrainingSet {
  pos: Float32Array[];
  selfNeg: Float32Array[];
}

/**
 * Vectores para entrenar a partir de tus muestras (audio de 16 kHz) y del paquete de frases (`speech`).
 * `progress` va de 0 a 1.
 */
export function trainingSet(samples: Float32Array[], speech: Float32Array[], w: Weights, seed = 7, progress?: (p: number) => void, naug = 12): TrainingSet {
  const r = rng(seed);
  const pos: Float32Array[] = [];
  const selfNeg: Float32Array[] = [];
  const jobs: (() => void)[] = [];
  for (const x of samples) {
    jobs.push(() => pos.push(features(x, w, r, false)[0]));
    for (let k = 0; k < naug; k++)
      jobs.push(() => {
        const y = augment(continued(x, speech, r), speech, r);
        // el inicio detectado puede bailar ±50 ms: se entrena con ese baile
        const j = Math.round(r.range(-800, 800));
        const shifted = j >= 0 ? concat([new Float32Array(j), y]) : y.subarray(-j);
        pos.push(features(shifted, w, r, false)[0]);
      });
    for (const kind of ['fric', 'plos', 'nasal'] as const)
      for (let k = 0; k < 4; k++) jobs.push(() => selfNeg.push(features(augment(reonset(x, kind, r), speech, r), w, r, false)[0]));
    for (let k = 0; k < 4; k++) jobs.push(() => selfNeg.push(features(augment(reversed(x), speech, r), w, r, false)[0]));
  }
  jobs.forEach((job, i) => {
    job();
    progress?.((i + 1) / jobs.length);
  });
  return { pos, selfNeg };
}

// ---------- clasificador ----------

export interface Classifier {
  mu: number[];
  sd: number[];
  w1: number[]; // FEAT × H
  b1: number[];
  w2: number[];
  b2: number;
  hidden: number;
}

/** Red diminuta (FEAT → 16 → 1) entrenada con Adam; las dos clases pesan lo mismo aunque haya muchos más negativos. */
export function train(pos: Float32Array[], neg: Float32Array[], opts: { hidden?: number; epochs?: number; l2?: number; seed?: number } = {}): Classifier {
  const H = opts.hidden ?? 16;
  const epochs = opts.epochs ?? 200;
  const l2 = opts.l2 ?? 3e-3;
  const lr = 0.01;
  const r = rng(opts.seed ?? 11);
  const X = [...pos, ...neg];
  const N = X.length;
  const D = FEAT;
  const y = new Float32Array(N);
  y.fill(1, 0, pos.length);
  const cw = new Float32Array(N);
  for (let n = 0; n < N; n++) cw[n] = y[n] ? 0.5 / (pos.length / N) : 0.5 / (neg.length / N);
  const mu = new Float64Array(D);
  const sd = new Float64Array(D);
  for (const v of X) for (let d = 0; d < D; d++) mu[d] += v[d] / N;
  for (const v of X) for (let d = 0; d < D; d++) sd[d] += (v[d] - mu[d]) ** 2 / N;
  for (let d = 0; d < D; d++) sd[d] = Math.sqrt(sd[d]) + 1e-3;
  const Xn = new Float32Array(N * D);
  X.forEach((v, n) => {
    for (let d = 0; d < D; d++) Xn[n * D + d] = (v[d] - mu[d]) / sd[d];
  });
  const W1 = new Float64Array(D * H);
  for (let i = 0; i < W1.length; i++) W1[i] = r.gauss() * Math.sqrt(2 / D);
  const b1 = new Float64Array(H);
  const W2 = new Float64Array(H);
  for (let i = 0; i < H; i++) W2[i] = r.gauss() * 0.1;
  let b2 = 0;
  const params = [W1, b1, W2];
  const m = params.map((p) => new Float64Array(p.length));
  const v = params.map((p) => new Float64Array(p.length));
  let mb = 0;
  let vb = 0;
  const Hact = new Float64Array(N * H);
  const g = new Float64Array(N);
  const gW1 = new Float64Array(D * H);
  const gb1 = new Float64Array(H);
  const gW2 = new Float64Array(H);
  for (let t = 1; t <= epochs; t++) {
    // adelante
    for (let n = 0; n < N; n++) {
      let z = b2;
      for (let h = 0; h < H; h++) {
        let a = b1[h];
        for (let d = 0; d < D; d++) a += Xn[n * D + d] * W1[d * H + h];
        a = a > 0 ? a : 0;
        Hact[n * H + h] = a;
        z += a * W2[h];
      }
      const p = 1 / (1 + Math.exp(-z));
      g[n] = ((p - y[n]) * cw[n]) / N;
    }
    // atrás
    gW1.fill(0);
    gb1.fill(0);
    let gb2 = 0;
    for (let h = 0; h < H; h++) gW2[h] = l2 * W2[h];
    for (let n = 0; n < N; n++) {
      gb2 += g[n];
      for (let h = 0; h < H; h++) {
        const a = Hact[n * H + h];
        gW2[h] += a * g[n];
        if (a <= 0) continue;
        const gh = g[n] * W2[h];
        gb1[h] += gh;
        for (let d = 0; d < D; d++) gW1[d * H + h] += Xn[n * D + d] * gh;
      }
    }
    for (let i = 0; i < gW1.length; i++) gW1[i] += l2 * W1[i];
    const grads = [gW1, gb1, gW2];
    const c1 = 1 - 0.9 ** t;
    const c2 = 1 - 0.999 ** t;
    params.forEach((p, k) => {
      const gr = grads[k];
      for (let i = 0; i < p.length; i++) {
        m[k][i] = 0.9 * m[k][i] + 0.1 * gr[i];
        v[k][i] = 0.999 * v[k][i] + 0.001 * gr[i] * gr[i];
        p[i] -= (lr * (m[k][i] / c1)) / (Math.sqrt(v[k][i] / c2) + 1e-8);
      }
    });
    mb = 0.9 * mb + 0.1 * gb2;
    vb = 0.999 * vb + 0.001 * gb2 * gb2;
    b2 -= (lr * (mb / c1)) / (Math.sqrt(vb / c2) + 1e-8);
  }
  const r6 = (x: number) => Number(x.toPrecision(6));
  return { mu: Array.from(mu, r6), sd: Array.from(sd, r6), w1: Array.from(W1, r6), b1: Array.from(b1, r6), w2: Array.from(W2, r6), b2: r6(b2), hidden: H };
}

/** Probabilidad (0–1) de que el vector sea «KROO». */
export function predict(c: Classifier, f: Float32Array): number {
  let z = c.b2;
  const H = c.hidden;
  for (let h = 0; h < H; h++) {
    let a = c.b1[h];
    for (let d = 0; d < FEAT; d++) a += ((f[d] - c.mu[d]) / c.sd[d]) * c.w1[d * H + h];
    if (a > 0) z += a * c.w2[h];
  }
  return 1 / (1 + Math.exp(-z));
}

/** Puntuación de un trozo oído: la mejor de los desplazamientos, y el vector que la dio (para aprender de él). */
export function scoreClip(c: Classifier, x: Float32Array, w: Weights, seed = 3): { score: number; feat: Float32Array } {
  const fs = features(x, w, rng(seed), true);
  let best = -1;
  let feat = fs[0];
  for (const f of fs) {
    const p = predict(c, f);
    if (p > best) {
      best = p;
      feat = f;
    }
  }
  return { score: best, feat };
}

// ---------- banco de ejemplos que no son «KROO» (va con la app) ----------

/** Cuantiza vectores a 8 bits por dimensión (min y escala por dimensión): 384 bytes por vector. */
export function packBank(vs: Float32Array[]): Uint8Array {
  const D = FEAT;
  const lo = new Float32Array(D).fill(Infinity);
  const hi = new Float32Array(D).fill(-Infinity);
  for (const v of vs)
    for (let d = 0; d < D; d++) {
      lo[d] = Math.min(lo[d], v[d]);
      hi[d] = Math.max(hi[d], v[d]);
    }
  const head = new Float32Array(2 + D * 2);
  head[0] = vs.length;
  head[1] = D;
  head.set(lo, 2);
  for (let d = 0; d < D; d++) head[2 + D + d] = (hi[d] - lo[d]) / 255 || 1;
  const out = new Uint8Array(head.byteLength + vs.length * D);
  out.set(new Uint8Array(head.buffer), 0);
  vs.forEach((v, n) => {
    for (let d = 0; d < D; d++) out[head.byteLength + n * D + d] = Math.round((v[d] - lo[d]) / head[2 + D + d]);
  });
  return out;
}

export function unpackBank(bytes: Uint8Array): Float32Array[] {
  const first = new Float32Array(new Uint8Array(bytes.subarray(0, 8)).buffer);
  const n = first[0];
  const D = first[1];
  if (D !== FEAT) throw new Error('Banco de voz incompatible.');
  const headLen = (2 + D * 2) * 4;
  const head = new Float32Array(new Uint8Array(bytes.subarray(0, headLen)).buffer);
  const out: Float32Array[] = [];
  for (let k = 0; k < n; k++) {
    const v = new Float32Array(D);
    for (let d = 0; d < D; d++) v[d] = head[2 + d] + bytes[headLen + k * D + d] * head[2 + D + d];
    out.push(v);
  }
  return out;
}

// ---------- paquete de frases (va con la app) ----------

/** Lee `kws-speech.bin`: nº de frases, sus longitudes y el audio en µ-law de 8 bits a 16 kHz. */
export function unpackSpeech(bytes: Uint8Array): Float32Array[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint32(0, true);
  const lens: number[] = [];
  for (let i = 0; i < n; i++) lens.push(dv.getUint32(4 + i * 4, true));
  const table = new Float32Array(256);
  for (let q = 0; q < 256; q++) {
    const y = (q / 255) * 2 - 1;
    table[q] = (Math.sign(y) * (Math.pow(256, Math.abs(y)) - 1)) / 255;
  }
  let o = 4 + n * 4;
  return lens.map((L) => {
    const x = new Float32Array(L);
    for (let i = 0; i < L; i++) x[i] = table[bytes[o + i]];
    o += L;
    return x;
  });
}

// ---------- guardado (vectores en base64) ----------

export function f32ToB64(vs: Float32Array[]): string {
  const all = new Float32Array(vs.length * FEAT);
  vs.forEach((v, i) => all.set(v, i * FEAT));
  const u8 = new Uint8Array(all.buffer);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

export function b64ToF32(b64: string): Float32Array[] {
  if (!b64) return [];
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const all = new Float32Array(u8.buffer);
  const out: Float32Array[] = [];
  for (let i = 0; i + FEAT <= all.length; i += FEAT) out.push(all.slice(i, i + FEAT));
  return out;
}
