// Vídeos exportados: lista, a qué proyecto de KROOPY corresponde cada uno, subtítulos (.srt) y copy + hashtags.
// Lo usan el panel de «Contenido» y el cerebro (herramientas video_subtitles y video_caption).
import { useEffect, useState } from 'react';
import { getKroopy } from './kroopy';
import { buildCues, punctuate, toSrt, transcribeVideo, type SubStyle } from './subtitles';

export interface StudioState {
  dir: string;
  watching: boolean;
  notify: boolean;
  files: KrooExport[];
}
const EMPTY: StudioState = { dir: '', watching: false, notify: true, files: [] };

export async function loadStudio(): Promise<StudioState> {
  return (await window.kroo?.studio.list()) ?? EMPTY;
}

export function useStudio(): [StudioState, () => void] {
  const [st, setSt] = useState<StudioState>(EMPTY);
  const refresh = () => void loadStudio().then(setSt);
  useEffect(() => {
    refresh();
    const off = window.kroo?.studio.onNew(() => refresh());
    return () => off?.();
  }, []);
  return [st, refresh];
}

// ---------- a qué proyecto corresponde ----------

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
const NOISE = new Set([
  'final',
  'export',
  'exportado',
  'video',
  'vid',
  'edit',
  'edicion',
  'version',
  'copy',
  'copia',
  'tiktok',
  'reels',
  'reel',
  'shorts',
  'short',
  'mp4',
  'mov',
  'def',
  'definitivo',
  'ok',
  'hd',
  'fhd',
  '4k',
  '1080p',
  '720p',
  'vertical',
  'horizontal',
  'para',
  'con',
  'los',
  'las',
  'del',
  'que',
  'una',
  'mis',
]);
const tokens = (s: string) =>
  norm(s)
    .split(' ')
    .filter((t) => t.length >= 3 && !NOISE.has(t) && !/^\d+$/.test(t) && !/^v\d+$/.test(t));

/** El proyecto de KROOPY que más se parece al nombre del archivo; si ninguno, el que está en edición. */
export function matchProject(fileName: string): KroopyProject | null {
  const snap = getKroopy().snap;
  if (!snap) return null;
  const live = snap.projects.filter((p) => p.stage !== 'published');
  const words = new Set(tokens(fileName.replace(/\.[a-z0-9]+$/i, '')));
  let best: KroopyProject | null = null;
  let score = 0;
  for (const p of live) {
    const t = tokens(p.title);
    const hit = t.filter((x) => words.has(x)).length;
    const sc = t.length ? hit / Math.sqrt(t.length) : 0;
    if (hit > 0 && sc > score) {
      score = sc;
      best = p;
    }
  }
  if (best) return best;
  const order = ['review', 'editing', 'recording'];
  return live.filter((p) => order.includes(p.stage)).sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage) || String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))[0] ?? null;
}

// ---------- transcripciones (para el copy) ----------

const TKEY = 'kroo.transcripts.v1';
function transcripts(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(TKEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
export const transcriptOf = (path: string) => transcripts()[path] ?? '';
function keepTranscript(path: string, text: string) {
  const all = transcripts();
  delete all[path];
  const next = Object.fromEntries([[path, text.slice(0, 8000)], ...Object.entries(all).slice(0, 9)]);
  try {
    localStorage.setItem(TKEY, JSON.stringify(next));
  } catch {
    /* sin espacio */
  }
}

// ---------- subtítulos ----------

export async function makeSubtitles(f: KrooExport, o: { style?: SubStyle; projectTitle?: string; onStep?: (t: string) => void } = {}) {
  const t = await transcribeVideo(f, { lang: 'es', prompt: o.projectTitle ? `Vídeo: ${o.projectTitle}.` : '', onStep: o.onStep });
  if (!t.words.length && !t.segments.length) throw new Error('No he oído nada que subtitular en ese vídeo.');
  keepTranscript(f.path, t.text);
  const cues = buildCues(punctuate(t.words, t.segments), o.style ?? 'normal');
  o.onStep?.('Guardando…');
  const r = await window.kroo!.studio.saveSrt(f.id, toSrt(cues));
  if (!r.ok) throw new Error(r.error ?? 'No se pudo guardar el .srt.');
  return { path: r.path!, cues: cues.length, seconds: Math.round(t.duration), text: t.text };
}

// ---------- copy y hashtags ----------

export async function makeCaption(f: KrooExport | null, project: KroopyProject | null, notes = '') {
  const title = project?.title || (f ? f.name.replace(/\.[a-z0-9]+$/i, '') : '');
  const r = await window.kroo!.studio.caption({ title, projectId: project?.id, transcript: f ? transcriptOf(f.path) : '', notes });
  if (!r.ok) throw new Error(r.error ?? 'No he podido escribir el copy.');
  return { caption: r.caption ?? '', hashtags: r.hashtags ?? '' };
}

/** Busca un vídeo de la lista por nombre (o el último si no se dice). */
export async function findExport(q?: string): Promise<KrooExport | null> {
  const { files } = await loadStudio();
  if (!q?.trim()) return files[0] ?? null;
  const n = norm(q);
  return files.find((f) => norm(f.name).includes(n)) ?? files.find((f) => tokens(q).some((t) => norm(f.name).includes(t))) ?? null;
}

export const sizeText = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);
