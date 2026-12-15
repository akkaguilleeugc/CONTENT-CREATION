// Subtítulos (.srt) de un vídeo: se saca el audio aquí mismo (Chromium sabe leer MP4/MOV/WebM), se pasa a 16 kHz
// mono, se trocea en partes de menos de 10 minutos (cortando en un silencio), se transcribe con tiempos por
// palabra y se montan los subtítulos: frases completas, como mucho 2 líneas, sin pisarse.

export type SubStyle = 'normal' | 'corto';
export interface Cue {
  start: number;
  end: number;
  text: string;
}
export interface Transcript {
  words: KrooTimedWord[];
  segments: KrooTimedWord[];
  text: string;
  duration: number;
}

const RATE = 16000;
const MAX_CHUNK = 600; // s: 600 s × 32 000 B/s ≈ 19 MB (el límite de OpenAI son 25 MB)
const MAX_BYTES = 2 * 1024 ** 3;
const MAX_MINUTES = 60;

export const mediaUrl = (id: string) => `kroo-media://v/${id}`;

/** Audio del vídeo, en 16 kHz mono. */
export async function extractAudio(f: Pick<KrooExport, 'id' | 'size'>): Promise<Float32Array> {
  if (f.size > MAX_BYTES) throw new Error('El vídeo pesa más de 2 GB: expórtalo más ligero (1080p) para hacerle los subtítulos.');
  const res = await fetch(mediaUrl(f.id));
  if (!res.ok) throw new Error('No puedo abrir el vídeo (¿lo has movido o borrado?).');
  const buf = await res.arrayBuffer();
  let audio: AudioBuffer;
  try {
    // Un contexto a 16 kHz decodifica y remuestrea a la vez.
    audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(buf);
  } catch {
    throw new Error('No he podido sacar el audio: el vídeo no tiene sonido o su formato no se puede leer. Prueba a exportarlo en MP4 (H.264 + AAC).');
  }
  if (audio.duration > MAX_MINUTES * 60) throw new Error(`El vídeo dura más de ${MAX_MINUTES} minutos: los subtítulos de KROO son para vídeos más cortos.`);
  const n = audio.length;
  if (audio.numberOfChannels === 1) return audio.getChannelData(0).slice();
  const out = new Float32Array(n);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const ch = audio.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += ch[i] / audio.numberOfChannels;
  }
  return out;
}

/** Trozos de como mucho 10 minutos, cortados en el momento más silencioso del último medio minuto. */
export function chunks(pcm: Float32Array): { start: number; data: Float32Array }[] {
  const out: { start: number; data: Float32Array }[] = [];
  const max = MAX_CHUNK * RATE;
  let from = 0;
  while (pcm.length - from > max) {
    const win = RATE / 10;
    let best = from + max;
    let low = Infinity;
    for (let at = from + max - 30 * RATE; at + win <= from + max; at += win) {
      let e = 0;
      for (let i = at; i < at + win; i++) e += pcm[i] * pcm[i];
      if (e < low) {
        low = e;
        best = at + win / 2;
      }
    }
    out.push({ start: from / RATE, data: pcm.subarray(from, best) });
    from = best;
  }
  out.push({ start: from / RATE, data: pcm.subarray(from) });
  return out;
}

export function wav(pcm: Float32Array): Uint8Array {
  const b = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(b);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length * 2, true);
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
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return new Uint8Array(b);
}

/** Todo el proceso: audio → trozos → transcripción con tiempos (ya colocados en el vídeo). */
export async function transcribeVideo(f: KrooExport, o: { lang?: string; prompt?: string; onStep?: (text: string) => void } = {}): Promise<Transcript> {
  o.onStep?.('Sacando el audio…');
  const pcm = await extractAudio(f);
  const parts = chunks(pcm);
  const words: KrooTimedWord[] = [];
  const segments: KrooTimedWord[] = [];
  const texts: string[] = [];
  for (const [i, c] of parts.entries()) {
    o.onStep?.(parts.length > 1 ? `Transcribiendo (${i + 1} de ${parts.length})…` : 'Transcribiendo…');
    const r = await window.kroo!.studio.transcribe(wav(c.data), o.lang ?? 'es', o.prompt ?? '');
    if (!r.ok) throw new Error(r.error ?? 'No se pudo transcribir.');
    const shift = (w: KrooTimedWord) => ({ text: w.text, start: w.start + c.start, end: w.end + c.start });
    words.push(...r.words.map(shift));
    segments.push(...r.segments.map(shift));
    texts.push(r.text);
  }
  return { words, segments, text: texts.join(' ').trim(), duration: pcm.length / RATE };
}

// ---------- de palabras a subtítulos ----------

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ]/g, '');

/**
 * Las palabras con tiempos vienen sin puntuación; las frases, con puntuación pero sin tiempos por palabra.
 * Se juntan: cada palabra se queda con su forma puntuada («¿Sabías», «espalda?»).
 */
export function punctuate(words: KrooTimedWord[], segments: KrooTimedWord[]): KrooTimedWord[] {
  if (!words.length) {
    // Sin tiempos por palabra: se reparten las frases por letras.
    return segments.flatMap((s) => {
      const toks = s.text.split(/\s+/).filter(Boolean);
      const total = toks.reduce((a, t) => a + t.length + 1, 0) || 1;
      let at = s.start;
      return toks.map((t) => {
        const d = ((s.end - s.start) * (t.length + 1)) / total;
        const w = { text: t, start: at, end: at + d * 0.92 };
        at += d;
        return w;
      });
    });
  }
  const toks = segments.flatMap((s) => s.text.split(/\s+/).filter(Boolean));
  const out = words.map((w) => ({ ...w }));
  let j = 0;
  for (const w of out) {
    const key = norm(w.text);
    if (!key) continue;
    // Busca su forma puntuada unos pocos tokens más adelante (por si sobra o falta alguno).
    for (let k = j; k < Math.min(toks.length, j + 4); k++) {
      if (norm(toks[k]) === key) {
        w.text = toks[k];
        j = k + 1;
        break;
      }
    }
  }
  return out;
}

const LIMITS: Record<SubStyle, { chars: number; lines: number; maxDur: number }> = {
  normal: { chars: 42, lines: 2, maxDur: 6 },
  corto: { chars: 20, lines: 1, maxDur: 2.4 },
};

/** Parte en 2 líneas lo más iguales posible (por un espacio). */
function wrap(text: string, chars: number, lines: number): string {
  if (lines < 2 || text.length <= chars) return text;
  const mid = text.length / 2;
  let cut = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i;
  return cut < 0 ? text : `${text.slice(0, cut)}\n${text.slice(cut + 1)}`;
}

export function buildCues(words: KrooTimedWord[], style: SubStyle = 'normal'): Cue[] {
  const L = LIMITS[style];
  const max = L.chars * L.lines;
  const cues: Cue[] = [];
  let cur: KrooTimedWord[] = [];
  const len = (ws: KrooTimedWord[]) => ws.reduce((a, w) => a + w.text.length + 1, -1);
  const flush = () => {
    if (!cur.length) return;
    const text = cur.map((w) => w.text).join(' ');
    cues.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: wrap(text, L.chars, L.lines) });
    cur = [];
  };
  for (const w of words) {
    if (!w.text.trim()) continue;
    const last = cur[cur.length - 1];
    if (cur.length && (len([...cur, w]) > max || w.start - last.end > 0.8 || w.end - cur[0].start > L.maxDur)) flush();
    cur.push(w);
    const n = len(cur);
    if (/[.?!…]["»”)]?$/.test(w.text) && n >= (style === 'corto' ? 4 : 14)) flush();
    else if (/[,;:]$/.test(w.text) && n >= (style === 'corto' ? 10 : max * 0.6)) flush();
  }
  flush();
  // Sin pisarse, y que se puedan leer: al menos 0,7 s (sin comerse el siguiente).
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1]?.start ?? Infinity;
    cues[i].end = Math.min(Math.max(cues[i].end, cues[i].start + 0.7), next - 0.04);
    if (cues[i].end <= cues[i].start) cues[i].end = cues[i].start + 0.3;
  }
  return cues;
}

const ts = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function toSrt(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n');
}
