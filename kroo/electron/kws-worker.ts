// Hilo aparte para la comprobación local de «KROO»: entrenar y puntuar sin trabar la isla ni las ventanas.
// Lleva dentro los pesos del modelo de rasgos, el banco de «no es KROO» y el paquete de frases.
import { parentPort } from 'node:worker_threads';
import bankBin from './assets/kws-bank.bin';
import embedBin from './assets/kws-embed.bin';
import speechBin from './assets/kws-speech.bin';
import { b64ToF32, type Classifier, f32ToB64, loadWeights, scoreClip, train, trainingSet, unpackBank, unpackSpeech } from './kws';

export type WorkerRequest =
  | { id: number; type: 'train'; samples: Float32Array[] }
  | { id: number; type: 'retrain'; pos: string; selfNeg: string; learnedPos: string[]; learnedNeg: string[] }
  | { id: number; type: 'score'; clf: Classifier; clip: Float32Array };

export type WorkerReply =
  | { id: number; type: 'progress'; p: number }
  | { id: number; type: 'done'; ok: true; result: unknown }
  | { id: number; type: 'done'; ok: false; error: string };

const weights = loadWeights(embedBin);
let bank: Float32Array[] | null = null;
let speech: Float32Array[] | null = null;
const getBank = () => (bank ??= unpackBank(bankBin));
const getSpeech = () => (speech ??= unpackSpeech(speechBin));

function fit(pos: Float32Array[], selfNeg: Float32Array[], learnedPos: Float32Array[], learnedNeg: Float32Array[]) {
  // Las falsas alarmas que ya te pasaron pesan más que un ejemplo cualquiera del banco.
  const neg = [...getBank(), ...selfNeg, ...learnedNeg, ...learnedNeg, ...learnedNeg];
  return train([...pos, ...learnedPos], neg, { hidden: 16, epochs: 200 });
}

const post = (m: WorkerReply) => parentPort!.postMessage(m);

parentPort!.on('message', (msg: WorkerRequest) => {
  try {
    if (msg.type === 'train') {
      let last = 0;
      const set = trainingSet(msg.samples, getSpeech(), weights, 7, (p) => {
        // 0–85 %: rasgos; el resto, la red.
        if (p - last >= 0.02 || p === 1) {
          last = p;
          post({ id: msg.id, type: 'progress', p: p * 0.85 });
        }
      });
      const clf = fit(set.pos, set.selfNeg, [], []);
      post({ id: msg.id, type: 'done', ok: true, result: { clf, pos: f32ToB64(set.pos), selfNeg: f32ToB64(set.selfNeg) } });
    } else if (msg.type === 'retrain') {
      const clf = fit(b64ToF32(msg.pos), b64ToF32(msg.selfNeg), msg.learnedPos.flatMap(b64ToF32), msg.learnedNeg.flatMap(b64ToF32));
      post({ id: msg.id, type: 'done', ok: true, result: { clf } });
    } else if (msg.type === 'score') {
      const r = scoreClip(msg.clf, msg.clip, weights);
      post({ id: msg.id, type: 'done', ok: true, result: { score: r.score, feat: f32ToB64([r.feat]) } });
    }
  } catch (e) {
    post({ id: msg.id, type: 'done', ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});
