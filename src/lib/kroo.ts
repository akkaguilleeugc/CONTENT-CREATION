/* KROO by voice inside KROOPY: the microphone (records one phrase and stops on its own when you stop
   talking), the transcription request, and Kroo's voice (each sentence is spoken as soon as it is
   written, while the rest of the answer is still arriving). Works in any modern mobile browser. */
import { aiToken } from './ai';
import { LANG } from './i18n';

const auth = (): Record<string, string> => {
  const t = aiToken();
  return t ? { authorization: `Bearer ${t}` } : {};
};

async function errorOf(res: Response) {
  const j = (await res.json().catch(() => ({}))) as { error?: string };
  return new Error(j.error || `${res.status}`);
}

/** What was said, as text. */
export async function transcribe(audio: Blob, signal?: AbortSignal): Promise<string> {
  const res = await fetch(`/api/ai/transcribe?lang=${encodeURIComponent(LANG)}`, { method: 'POST', headers: { ...auth(), 'content-type': audio.type || 'audio/webm' }, body: audio, signal });
  if (!res.ok) throw await errorOf(res);
  return ((await res.json()) as { text: string }).text;
}

/* ───────── microphone: one phrase, ends on silence ───────── */

export interface Phrase {
  audio: Blob;
  /** Seconds of the recording. */
  seconds: number;
}
export interface ListenOptions {
  /** Give up if nothing is said within this time (ms). */
  waitMs?: number;
  /** Silence that ends the phrase (ms). */
  silenceMs?: number;
  maxMs?: number;
  /** 0–1, about 20 times a second, for the animation. */
  onLevel?: (level: number) => void;
  /** Called once speech starts. */
  onSpeech?: () => void;
  signal?: AbortSignal;
  /** Abort it to end the phrase now (sends what was said; cancels if nothing was). */
  end?: AbortSignal;
  /** An open stream to reuse (hands-free mode keeps the microphone open). */
  stream?: MediaStream;
}

const MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];
export const recorderMime = () => (typeof MediaRecorder === 'undefined' ? '' : (MIME.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? ''));
export const voiceSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

export const openMic = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });

let sharedCtx: AudioContext | null = null;
/** One AudioContext for the page; resumed inside a tap so iOS lets it play. */
export function audioContext(): AudioContext {
  if (!sharedCtx || sharedCtx.state === 'closed') {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}
/** Call from a tap: unlocks audio output on iOS/Android. */
export function unlockAudio() {
  const ctx = audioContext();
  void ctx.resume().catch(() => undefined);
  try {
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start(0);
  } catch {
    /* ignore */
  }
}

/** Records until the person stops talking. Resolves null when nothing was said (or it was cancelled). */
export async function listenOnce(o: ListenOptions = {}): Promise<Phrase | null> {
  const waitMs = o.waitMs ?? 7000;
  const silenceMs = o.silenceMs ?? 1100;
  const maxMs = o.maxMs ?? 30_000;
  const own = !o.stream;
  const stream = o.stream ?? (await openMic());
  const ctx = audioContext();
  await ctx.resume().catch(() => undefined);
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 1024;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  const mime = recorderMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const started = Date.now();
  rec.start(250);

  // Adaptive threshold: a little above the room's noise floor measured in the first moments.
  let floor = 0.01;
  let calibrated = 0;
  let speaking = false;
  let spokeAt = 0;
  let lastVoice = 0;
  let voicedMs = 0;
  const result = await new Promise<'speech' | 'none'>((resolve) => {
    const finish = (r: 'speech' | 'none') => {
      clearInterval(timer);
      o.signal?.removeEventListener('abort', abort);
      resolve(r);
    };
    const abort = () => finish('none');
    o.signal?.addEventListener('abort', abort);
    o.end?.addEventListener('abort', () => finish(speaking ? 'speech' : 'none'), { once: true });
    const timer = setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i]! * buf[i]!;
      const rms = Math.sqrt(sum / buf.length);
      const now = Date.now();
      if (calibrated < 6) {
        floor = calibrated === 0 ? rms : Math.min(floor, rms) * 0.5 + floor * 0.5;
        calibrated++;
      }
      const threshold = Math.max(0.012, floor * 3.2);
      o.onLevel?.(Math.min(1, rms / Math.max(0.05, threshold * 4)));
      if (rms > threshold) {
        voicedMs += 50;
        lastVoice = now;
        if (!speaking && voicedMs >= 150) {
          speaking = true;
          spokeAt = now;
          o.onSpeech?.();
        }
      } else if (!speaking) voicedMs = Math.max(0, voicedMs - 25);
      if (!speaking && now - started > waitMs) return finish('none');
      if (speaking && now - lastVoice > silenceMs && now - spokeAt > 400) return finish('speech');
      if (now - started > maxMs) return finish(speaking ? 'speech' : 'none');
    }, 50);
  });
  await new Promise<void>((r) => {
    rec.onstop = () => r();
    try {
      rec.stop();
    } catch {
      r();
    }
  });
  src.disconnect();
  if (own) stream.getTracks().forEach((t) => t.stop());
  o.onLevel?.(0);
  if (result === 'none' || !chunks.length) return null;
  return { audio: new Blob(chunks, { type: (mime || chunks[0]!.type || 'audio/webm').split(';')[0] }), seconds: (Date.now() - started) / 1000 };
}

/* ───────── Kroo's voice: a queue of sentences ───────── */

/** Splits finished sentences off a growing text; the unfinished tail stays for later. */
export function takeSentences(text: string, final = false): { sentences: string[]; rest: string } {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const end = c === '\n' || ('.!?…'.includes(c) && (i + 1 >= text.length ? false : /[\s"»”)]/.test(text[i + 1]!)));
    if (!end) continue;
    let j = i + 1;
    while (j < text.length && /["»”)]/.test(text[j]!)) j++;
    const piece = text.slice(from, j).trim();
    if (piece) out.push(piece);
    from = j;
    i = j - 1;
  }
  let rest = text.slice(from);
  if (final && rest.trim()) {
    out.push(rest.trim());
    rest = '';
  }
  // Very short pieces ("Vale.") go with the next sentence, so each request is worth it.
  const merged: string[] = [];
  for (const piece of out) {
    const prev = merged[merged.length - 1];
    if (prev !== undefined && prev.length < 28) merged[merged.length - 1] = `${prev} ${piece}`;
    else merged.push(piece);
  }
  if (!final && merged.length && merged[merged.length - 1]!.length < 28) rest = `${merged.pop()} ${rest}`;
  return { sentences: merged.map(clean).filter(Boolean), rest };
}
/** Spoken form: no Markdown, no URLs. */
export const clean = (s: string) =>
  s
    .replace(/https?:\/\/\S+/g, '')
    .replace(/(^|\s)(?:[-•]|\d+[.)])\s+/g, '$1')
    .replace(/[*_#`>|~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

type SpeakerEvents = { onStart?: () => void; onIdle?: () => void; onLevel?: (l: number) => void; onError?: (e: Error) => void };

/** Plays sentences in order; each one is requested as soon as it is queued. */
export class Speaker {
  private queue: Promise<AudioBuffer | null>[] = [];
  private playing = false;
  private source: AudioBufferSourceNode | null = null;
  private aborts = new Set<AbortController>();
  private gen = 0;
  private analyser: AnalyserNode | null = null;
  private raf = 0;
  constructor(private ev: SpeakerEvents = {}) {}

  get busy() {
    return this.playing || this.queue.length > 0;
  }

  say(text: string) {
    const t = clean(text);
    if (!t) return;
    const ctl = new AbortController();
    this.aborts.add(ctl);
    const gen = this.gen;
    const p = fetch('/api/ai/speak', { method: 'POST', headers: { ...auth(), 'content-type': 'application/json' }, body: JSON.stringify({ text: t, lang: LANG }), signal: ctl.signal })
      .then(async (r) => {
        if (!r.ok) throw await errorOf(r);
        const data = await r.arrayBuffer();
        return await audioContext().decodeAudioData(data);
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError' && gen === this.gen) this.ev.onError?.(e);
        return null;
      })
      .finally(() => this.aborts.delete(ctl));
    this.queue.push(p);
    if (!this.playing) void this.pump();
  }

  private async pump() {
    this.playing = true;
    const gen = this.gen;
    this.ev.onStart?.();
    while (this.queue.length && gen === this.gen) {
      const buf = await this.queue[0]!;
      if (gen !== this.gen) return;
      this.queue.shift();
      if (buf) await this.play(buf);
    }
    if (gen !== this.gen) return;
    this.playing = false;
    this.ev.onLevel?.(0);
    this.ev.onIdle?.();
  }

  private play(buf: AudioBuffer) {
    const ctx = audioContext();
    void ctx.resume().catch(() => undefined);
    return new Promise<void>((resolve) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      if (!this.analyser) {
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.connect(ctx.destination);
      }
      s.connect(this.analyser);
      s.onended = () => {
        cancelAnimationFrame(this.raf);
        resolve();
      };
      this.source = s;
      s.start();
      const data = new Float32Array(this.analyser.fftSize);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!;
        this.ev.onLevel?.(Math.min(1, Math.sqrt(sum / data.length) * 6));
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    });
  }

  /** Stops talking now and forgets what was queued. */
  stop() {
    this.gen++;
    this.aborts.forEach((a) => a.abort());
    this.aborts.clear();
    this.queue = [];
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
    cancelAnimationFrame(this.raf);
    const was = this.playing;
    this.playing = false;
    this.ev.onLevel?.(0);
    if (was) this.ev.onIdle?.();
  }
}

/** A short two-note chime: KROO heard its name. */
export function chime() {
  try {
    const ctx = audioContext();
    const t = ctx.currentTime;
    [660, 990].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.09 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.18);
    });
  } catch {
    /* no audio */
  }
}
