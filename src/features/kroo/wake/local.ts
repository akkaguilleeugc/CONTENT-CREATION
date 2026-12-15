/* Second opinion on every «KROO» (the same check as KROO on the computer): a small network trained on
   this device with your samples. It learns from hits and false alarms. Only vectors of numbers are kept
   (in this browser), never audio. */
import type { Classifier } from './kws';
import type { WorkerReply, WorkerRequest } from './kws.worker';

export type Sensitivity = 'baja' | 'normal' | 'alta';
const THRESHOLD: Record<Sensitivity, number> = { baja: 0.7, normal: 0.5, alta: 0.3 };
const MAX_LEARNED = 40;
const KEY = 'kroopy:kroo-kws';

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

let saved: Saved | null | undefined;
function load(): Saved | null {
  if (saved !== undefined) return saved;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    saved = s?.version === 1 && s.clf ? s : null;
  } catch {
    saved = null;
  }
  return saved;
}
function persist(s: Saved | null) {
  saved = s;
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage full: keeps working for this visit */
  }
}
export const localReady = () => !!load();

/* ── worker ── */
let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; progress?: (p: number) => void }>();
function getWorker() {
  if (worker) return worker;
  const w = new Worker(new URL('./kws.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<WorkerReply>) => {
    const m = e.data;
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') return p.progress?.(m.p);
    pending.delete(m.id);
    if (m.ok) p.resolve(m.result);
    else p.reject(new Error(m.error));
  };
  w.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'worker'));
    pending.clear();
    worker = null;
  };
  worker = w;
  return w;
}
type Req = WorkerRequest extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;
function call<T>(req: Req, onProgress?: (p: number) => void, transfer: Transferable[] = []): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, progress: onProgress });
    getWorker().postMessage({ ...req, id }, transfer);
  });
}
/** Frees the model's memory when hands-free mode is off. */
export function closeLocal() {
  worker?.terminate();
  worker = null;
}

/** Trains on your samples (16 kHz audio). Takes a few seconds. */
export async function trainLocal(samples: Float32Array[], onProgress?: (p: number) => void) {
  const clips = samples.slice(0, 10).filter((x) => x.length >= 4000 && x.length <= 16000 * 6);
  if (clips.length < 3) throw new Error('few-samples');
  const r = await call<{ clf: Classifier; pos: string; selfNeg: string }>({ type: 'train', samples: clips }, onProgress);
  persist({ version: 1, trainedAt: Date.now(), samples: clips.length, clf: r.clf, pos: r.pos, selfNeg: r.selfNeg, learnedPos: [], learnedNeg: [] });
}

let last: { feat: string; at: number } | null = null;
/** Is this «KROO»? */
export async function verifyLocal(clip: Float32Array, sens: Sensitivity = 'normal') {
  const s = load();
  if (!s) return { match: true, score: 1 }; // no second opinion yet: trust the first check
  if (clip.length < 1600) return { match: false, score: 0 };
  const r = await call<{ score: number; feat: string }>({ type: 'score', clf: s.clf, clip }, undefined, [clip.buffer]);
  last = { feat: r.feat, at: Date.now() };
  return { match: r.score >= THRESHOLD[sens], score: r.score };
}

let retrainTimer: ReturnType<typeof setTimeout> | null = null;
/** The last accepted candidate was really «KROO» (pos) or a false alarm (neg). */
export function learnLocal(kind: 'pos' | 'neg') {
  const s = load();
  if (!s || !last || Date.now() - last.at > 60_000) return;
  const list = kind === 'pos' ? s.learnedPos : s.learnedNeg;
  list.push(last.feat);
  if (list.length > MAX_LEARNED) list.splice(0, list.length - MAX_LEARNED);
  last = null;
  persist(s);
  if (retrainTimer) clearTimeout(retrainTimer);
  retrainTimer = setTimeout(async () => {
    const cur = load();
    if (!cur) return;
    try {
      const r = await call<{ clf: Classifier }>({ type: 'retrain', pos: cur.pos, selfNeg: cur.selfNeg, learnedPos: cur.learnedPos, learnedNeg: cur.learnedNeg });
      const now = load();
      if (now && now.trainedAt === cur.trainedAt) persist({ ...now, clf: r.clf });
    } catch {
      /* keeps the previous network */
    }
  }, 3000);
}

export function clearLocal() {
  last = null;
  persist(null);
}

/** 16-bit 16 kHz WAV → samples. */
export function wavToF32(wav: ArrayBuffer): Float32Array {
  const dv = new DataView(wav);
  const n = Math.floor((wav.byteLength - 44) / 2);
  const out = new Float32Array(Math.max(0, n));
  for (let i = 0; i < n; i++) out[i] = dv.getInt16(44 + i * 2, true) / 32768;
  return out;
}
