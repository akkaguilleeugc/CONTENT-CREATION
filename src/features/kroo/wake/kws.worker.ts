/// <reference lib="webworker" />
/* Local «KROO» check in its own thread (same model as KROO on the computer): trains on your samples and
   scores each candidate without blocking the page. The model files are downloaded once, only when
   hands-free mode is turned on. Your voice never leaves the device as audio here — only numbers. */
import { b64ToF32, type Classifier, f32ToB64, loadWeights, scoreClip, train, trainingSet, unpackBank, unpackSpeech, type Weights } from './kws';

export type WorkerRequest =
  | { id: number; type: 'train'; samples: Float32Array[] }
  | { id: number; type: 'retrain'; pos: string; selfNeg: string; learnedPos: string[]; learnedNeg: string[] }
  | { id: number; type: 'score'; clf: Classifier; clip: Float32Array };
export type WorkerReply = { id: number; type: 'progress'; p: number } | { id: number; type: 'done'; ok: true; result: unknown } | { id: number; type: 'done'; ok: false; error: string };

const bin = async (name: string) => {
  const r = await fetch(`/kroo/${name}`);
  if (!r.ok) throw new Error(`model file ${name}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
};
let weights: Promise<Weights> | null = null;
let bank: Promise<Float32Array[]> | null = null;
let speech: Promise<Float32Array[]> | null = null;
const getWeights = () => (weights ??= bin('kws-embed.bin').then(loadWeights));
const getBank = () => (bank ??= bin('kws-bank.bin').then(unpackBank));
const getSpeech = () => (speech ??= bin('kws-speech.bin').then(unpackSpeech));

async function fit(pos: Float32Array[], selfNeg: Float32Array[], learnedPos: Float32Array[], learnedNeg: Float32Array[]) {
  // False alarms that already happened weigh more than any example from the bank.
  const neg = [...(await getBank()), ...selfNeg, ...learnedNeg, ...learnedNeg, ...learnedNeg];
  return train([...pos, ...learnedPos], neg, { hidden: 16, epochs: 200 });
}

const post = (m: WorkerReply) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  try {
    if (msg.type === 'train') {
      const w = await getWeights();
      let last = 0;
      const set = trainingSet(msg.samples, await getSpeech(), w, 7, (p) => {
        if (p - last >= 0.02 || p === 1) {
          last = p;
          post({ id: msg.id, type: 'progress', p: p * 0.85 });
        }
      });
      const clf = await fit(set.pos, set.selfNeg, [], []);
      post({ id: msg.id, type: 'done', ok: true, result: { clf, pos: f32ToB64(set.pos), selfNeg: f32ToB64(set.selfNeg) } });
    } else if (msg.type === 'retrain') {
      const clf = await fit(b64ToF32(msg.pos), b64ToF32(msg.selfNeg), msg.learnedPos.flatMap(b64ToF32), msg.learnedNeg.flatMap(b64ToF32));
      post({ id: msg.id, type: 'done', ok: true, result: { clf } });
    } else if (msg.type === 'score') {
      const r = scoreClip(msg.clf, msg.clip, await getWeights());
      post({ id: msg.id, type: 'done', ok: true, result: { score: r.score, feat: f32ToB64([r.feat]) } });
    }
  } catch (err) {
    post({ id: msg.id, type: 'done', ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
