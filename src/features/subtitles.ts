/* Subtitles (.srt) from a video, in the browser: the audio is taken out of the file here (the video itself never
   leaves the device), turned into small 16 kHz mono pieces of under a minute, and each piece is transcribed by
   KROOPY AI with its timings. The lines are then cut short for vertical video and written as an .srt file. */
import { aiToken } from '@/lib/ai';
import { LANG } from '@/lib/i18n';

const RATE = 16_000;
const PIECE = 55; // seconds per request (16 kHz × 16 bit × 55 s ≈ 1.8 MB, under the 2.5 MB limit)
export const MAX_MINUTES = 20;
export const MAX_FILE_BYTES = 400 * 1024 * 1024;

export interface Segment {
  start: number;
  end: number;
  text: string;
}

/** The audio of a video or audio file, as 16 kHz mono samples. */
export async function audioOf(file: Blob): Promise<Float32Array> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    void ctx.close().catch(() => undefined);
  }
  if (decoded.duration > MAX_MINUTES * 60 + 5) throw new Error('too_long');
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

/** Where to cut near `target` (a sample index): the quietest 100 ms of the last 3 seconds, so no word is split. */
function quietCut(s: Float32Array, from: number, target: number) {
  const win = RATE / 10;
  let best = target;
  let bestE = Infinity;
  for (let a = Math.max(from + RATE * 10, target - RATE * 3); a + win <= target; a += win / 2) {
    let e = 0;
    for (let i = a; i < a + win; i++) e += s[i]! * s[i]!;
    if (e < bestE) {
      bestE = e;
      best = a + win / 2;
    }
  }
  return Math.round(best);
}

/** Pieces of under a minute: [start sample, end sample]. */
export function pieces(s: Float32Array): [number, number][] {
  const out: [number, number][] = [];
  let a = 0;
  while (a < s.length) {
    const target = a + PIECE * RATE;
    const b = target >= s.length ? s.length : quietCut(s, a, target);
    out.push([a, b]);
    a = b;
  }
  return out;
}

/** 16-bit PCM WAV of samples [a, b). */
export function wav(s: Float32Array, a: number, b: number): Blob {
  const n = b - a;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, s[a + i]!));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** Is there anyone talking in [a, b)? (skips silent pieces, which cost money and come back as nonsense) */
function hasSound(s: Float32Array, a: number, b: number) {
  let peak = 0;
  for (let i = a; i < b; i += 8) peak = Math.max(peak, Math.abs(s[i]!));
  return peak > 0.01;
}

async function transcribePiece(blob: Blob, offset: number, signal?: AbortSignal): Promise<Segment[]> {
  const t = aiToken();
  if (!t) throw new Error('signin');
  const res = await fetch(`/api/ai/subtitles?lang=${encodeURIComponent(LANG)}&offset=${offset.toFixed(3)}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${t}`, 'content-type': 'audio/wav' },
    body: blob,
    signal,
  });
  const j = (await res.json().catch(() => ({}))) as { segments?: Segment[]; error?: string };
  if (!res.ok) throw new Error(j.error || `${res.status}`);
  return j.segments ?? [];
}

/** Transcribes the whole file, one piece after another. `onProgress(done, total)`. */
export async function transcribeFile(file: Blob, onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<Segment[]> {
  const s = await audioOf(file);
  const parts = pieces(s);
  const out: Segment[] = [];
  onProgress(0, parts.length);
  for (let i = 0; i < parts.length; i++) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const [a, b] = parts[i]!;
    if (hasSound(s, a, b)) out.push(...(await transcribePiece(wav(s, a, b), a / RATE, signal)));
    onProgress(i + 1, parts.length);
  }
  return out;
}

/** Short lines for vertical video: at most `maxChars` per cue, timing shared out by length. */
export function cues(segments: Segment[], maxChars = 42): Segment[] {
  const out: Segment[] = [];
  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > maxChars) {
        lines.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) lines.push(cur);
    const total = lines.reduce((n, l) => n + l.length, 0) || 1;
    let t = seg.start;
    for (const l of lines) {
      const d = ((seg.end - seg.start) * l.length) / total;
      out.push({ start: t, end: t + d, text: l });
      t += d;
    }
  }
  return out;
}

const stamp = (sec: number) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function toSrt(list: Segment[]) {
  return list.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n');
}
