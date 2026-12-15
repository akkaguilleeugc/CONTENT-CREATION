// Comprobación local de «KROO» (proceso principal): guarda el modelo, habla con el hilo que calcula
// y aprende de los aciertos y falsas alarmas. Nunca guarda audio: solo vectores de números.
import { app } from 'electron';
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { Classifier } from './kws';
import type { WorkerReply, WorkerRequest } from './kws-worker';

export type Sensitivity = 'baja' | 'normal' | 'alta';
/** Probabilidad mínima para aceptar «KROO» según la sensibilidad elegida. */
const THRESHOLD: Record<Sensitivity, number> = { baja: 0.7, normal: 0.5, alta: 0.3 };
const MAX_LEARNED = 40;

interface Saved {
  version: 1;
  trainedAt: number;
  samples: number;
  clf: Classifier;
  pos: string;
  selfNeg: string;
  learnedPos: string[];
  learnedNeg: string[];
}

export interface WakeLocalStatus {
  ready: boolean;
  training: boolean;
  progress: number;
  trainedAt: number | null;
  samples: number;
  learnedPos: number;
  learnedNeg: number;
  error?: string;
}

const file = () => join(app.getPath('userData'), 'wake-local.json');
let saved: Saved | null | undefined;
let training = false;
let progress = 0;
let lastError = '';
let onChange: (s: WakeLocalStatus) => void = () => {};
/** El último trozo comprobado (su vector), por si luego resulta ser un acierto o una falsa alarma. */
let last: { feat: string; at: number } | null = null;
let retrainTimer: NodeJS.Timeout | null = null;

function load(): Saved | null {
  if (saved !== undefined) return saved;
  try {
    const s = JSON.parse(readFileSync(file(), 'utf8')) as Saved;
    saved = s?.version === 1 && s.clf ? s : null;
  } catch {
    saved = null;
  }
  return saved;
}

function persist(s: Saved | null) {
  saved = s;
  if (!s) {
    if (existsSync(file())) unlinkSync(file());
    return;
  }
  const tmp = `${file()}.tmp`;
  writeFileSync(tmp, JSON.stringify(s));
  renameSync(tmp, file());
}

export function status(): WakeLocalStatus {
  const s = load();
  return {
    ready: !!s,
    training,
    progress,
    trainedAt: s?.trainedAt ?? null,
    samples: s?.samples ?? 0,
    learnedPos: s?.learnedPos.length ?? 0,
    learnedNeg: s?.learnedNeg.length ?? 0,
    ...(lastError ? { error: lastError } : {}),
  };
}

const changed = () => onChange(status());

// ---------- hilo de cálculo ----------

let worker: Worker | null = null;
let idleTimer: NodeJS.Timeout | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; progress?: (p: number) => void }>();

function getWorker(): Worker {
  if (idleTimer) clearTimeout(idleTimer);
  // Si no se usa en 10 minutos, se cierra (y con él, la memoria de los pesos).
  idleTimer = setTimeout(() => {
    if (!pending.size) {
      void worker?.terminate();
      worker = null;
    }
  }, 10 * 60_000);
  if (worker) return worker;
  const code = readFileSync(join(__dirname, 'kws-worker.cjs'), 'utf8');
  const w = new Worker(code, { eval: true });
  w.on('message', (m: WorkerReply) => {
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') return p.progress?.(m.p);
    pending.delete(m.id);
    if (m.ok) p.resolve(m.result);
    else p.reject(new Error(m.error));
  });
  const fail = (e: Error) => {
    for (const p of pending.values()) p.reject(e);
    pending.clear();
    worker = null;
  };
  w.on('error', fail);
  w.on('exit', (code) => code && fail(new Error(`El cálculo local se cerró (código ${code}).`)));
  worker = w;
  return w;
}

type Req = WorkerRequest extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;
function call<T>(req: Req, onProgress?: (p: number) => void, transfer: ArrayBuffer[] = []): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, progress: onProgress });
    getWorker().postMessage({ ...req, id }, transfer);
  });
}

// ---------- audio ----------

/** WAV PCM de 16 bits (como lo manda la isla) o Float32 crudo → muestras de 16 kHz. */
export function decode(data: ArrayBuffer | Uint8Array): Float32Array {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length >= 44 && String.fromCharCode(...u8.subarray(0, 4)) === 'RIFF') {
    let o = 12;
    let rate = 16000;
    let bits = 16;
    let channels = 1;
    while (o + 8 <= u8.length) {
      const id = String.fromCharCode(...u8.subarray(o, o + 4));
      const len = dv.getUint32(o + 4, true);
      if (id === 'fmt ') {
        channels = dv.getUint16(o + 10, true);
        rate = dv.getUint32(o + 12, true);
        bits = dv.getUint16(o + 22, true);
      } else if (id === 'data') {
        if (bits !== 16 || rate !== 16000) throw new Error('Formato de audio inesperado.');
        const n = Math.floor(Math.min(len, u8.length - o - 8) / 2 / channels);
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = dv.getInt16(o + 8 + i * 2 * channels, true) / 32768;
        return out;
      }
      o += 8 + len + (len % 2);
    }
    throw new Error('Audio sin datos.');
  }
  return new Float32Array(u8.slice().buffer);
}

// ---------- uso ----------

export function init(cb: (s: WakeLocalStatus) => void) {
  onChange = cb;
}

/** Entrena con tus muestras (audio de 16 kHz). Tarda unos segundos; el avance llega por `onChange`. */
export async function trainFrom(samples: (ArrayBuffer | Uint8Array)[]): Promise<{ ok: boolean; error?: string }> {
  if (training) return { ok: false, error: 'Ya estoy preparándolo.' };
  const clips = samples.slice(0, 10).map(decode).filter((x) => x.length >= 4000 && x.length <= 16000 * 6);
  if (clips.length < 3) return { ok: false, error: 'Faltan muestras de tu «KROO».' };
  training = true;
  progress = 0;
  lastError = '';
  changed();
  let lastSent = 0;
  try {
    const r = await call<{ clf: Classifier; pos: string; selfNeg: string }>({ type: 'train', samples: clips }, (p) => {
      progress = p;
      if (p - lastSent >= 0.05) {
        lastSent = p;
        changed();
      }
    });
    persist({ version: 1, trainedAt: Date.now(), samples: clips.length, clf: r.clf, pos: r.pos, selfNeg: r.selfNeg, learnedPos: [], learnedNeg: [] });
    return { ok: true };
  } catch (e) {
    lastError = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `No pude preparar la comprobación local: ${lastError}` };
  } finally {
    training = false;
    progress = 0;
    changed();
  }
}

/** ¿Es «KROO»? Solo mira el trozo que te pasa la isla; no se guarda nada de él salvo su vector, en memoria. */
export async function verify(wav: ArrayBuffer | Uint8Array, sens: Sensitivity = 'normal') {
  const s = load();
  if (!s) return { ok: false as const, error: 'Sin modelo local.' };
  const clip = decode(wav);
  if (clip.length < 1600) return { ok: true as const, score: 0, threshold: THRESHOLD[sens] ?? 0.5, match: false };
  const r = await call<{ score: number; feat: string }>({ type: 'score', clf: s.clf, clip }, undefined, [clip.buffer as ArrayBuffer]);
  last = { feat: r.feat, at: Date.now() };
  const threshold = THRESHOLD[sens] ?? 0.5;
  const score = Math.round(r.score * 1000) / 1000;
  return { ok: true as const, score, threshold, match: score >= threshold };
}

/**
 * Lo último que se aceptó resultó ser «KROO» (`pos`) o una falsa alarma (`neg`, la transcripción no
 * empezaba por KROO). Se guarda su vector y la red se reentrena en segundo plano.
 */
export function learn(kind: 'pos' | 'neg') {
  const s = load();
  if (!s || !last || Date.now() - last.at > 60_000) return false;
  const list = kind === 'pos' ? s.learnedPos : s.learnedNeg;
  list.push(last.feat);
  if (list.length > MAX_LEARNED) list.splice(0, list.length - MAX_LEARNED);
  last = null;
  persist(s);
  if (retrainTimer) clearTimeout(retrainTimer);
  retrainTimer = setTimeout(() => void retrain(), 3000);
  changed();
  return true;
}

async function retrain() {
  const s = load();
  if (!s || training) return;
  try {
    const r = await call<{ clf: Classifier }>({ type: 'retrain', pos: s.pos, selfNeg: s.selfNeg, learnedPos: s.learnedPos, learnedNeg: s.learnedNeg });
    const now = load();
    if (now && now.trainedAt === s.trainedAt) {
      persist({ ...now, clf: r.clf });
      if (process.env.KROO_MOCK_LOG) console.log(`[wake-local] reentrenado (${now.learnedPos.length} aciertos, ${now.learnedNeg.length} falsas alarmas)`);
    }
  } catch {
    // se queda con la red anterior
  }
}

export function clear() {
  last = null;
  persist(null);
  changed();
}
