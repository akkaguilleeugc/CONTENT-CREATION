// Letras sincronizadas para lo que suena, de LRCLIB (lrclib.net): una base de datos abierta y gratuita de letras
// con tiempos (formato LRC), sin cuenta ni clave.
// Privacidad: solo se envían el título, el artista, el álbum y la duración de la canción; nada tuyo. Se puede
// desactivar en Ajustes → Isla → Música. Las letras se guardan en tu PC para no volver a pedirlas.
import { app, net } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Lyrics {
  ok: boolean;
  /** Letra con tiempos (LRC), si la hay. */
  synced?: string;
  /** Letra sin tiempos, si no hay otra. */
  plain?: string;
  instrumental?: boolean;
  /** No se encontró (o no se pudo buscar). */
  error?: string;
}

export interface TrackQuery {
  title: string;
  artist: string;
  album?: string;
  /** Duración en ms (0 si no se sabe). */
  dur?: number;
}

const API = () => (process.env.KROO_LYRICS_API || 'https://lrclib.net').replace(/\/+$/, '');
// Sin datos personales: solo el nombre de la app (LRCLIB pide que las apps se identifiquen).
const UA = 'KROO/1.5 (asistente de escritorio; letras sincronizadas)';
const MAX_CACHE = 400;
const NONE_TTL = 3 * 24 * 3600_000;

type Entry = { at: number; v: Lyrics };
let cache: Record<string, Entry> | null = null;
const inflight = new Map<string, Promise<Lyrics>>();
const file = () => join(app.getPath('userData'), 'lyrics-cache.json');

function load() {
  if (cache) return cache;
  try {
    cache = existsSync(file()) ? JSON.parse(readFileSync(file(), 'utf8')) : {};
  } catch {
    cache = {};
  }
  return cache!;
}
let saveTimer: NodeJS.Timeout | null = null;
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const c = load();
    const keys = Object.keys(c);
    if (keys.length > MAX_CACHE) for (const k of keys.sort((a, b) => c[a].at - c[b].at).slice(0, keys.length - MAX_CACHE)) delete c[k];
    try {
      writeFileSync(file(), JSON.stringify(c));
    } catch {
      /* sin disco */
    }
  }, 1500);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** «Canción - Remastered 2011», «Canción (feat. X)», «Canción - En directo» → «Canción». */
export function cleanTitle(t: string) {
  return t
    .replace(/\s*[([](feat\.?|ft\.?|with|con)\s[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+((\d{4}\s+)?remaster(ed)?(\s+\d{4})?|live|en directo|en vivo|radio edit|single version|mono|stereo|acoustic|ac[uú]stico|from .*|bonus track)\b.*$/i, '')
    .replace(/\s*[([](official\s+)?(music\s+)?(video|audio|lyrics?|letra|videoclip|visualizer)[)\]]/gi, '')
    .trim();
}
/** «Artista, Otro & Más» → «Artista». */
export const mainArtist = (a: string) => a.split(/\s*(?:,|&|;|\sx\s|\sfeat\.?\s|\sft\.?\s|\sy\s)\s*/i)[0].trim();

/** En YouTube y el navegador el título suele ser «Artista - Canción»: se separa. */
function splitDashed(q: TrackQuery): TrackQuery {
  if (q.artist && !/ - topic$/i.test(q.artist) && !/vevo$/i.test(q.artist)) return q;
  const m = q.title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  return m
    ? { ...q, artist: m[1].trim(), title: m[2].trim() }
    : {
        ...q,
        artist: q.artist
          .replace(/ - topic$/i, '')
          .replace(/vevo$/i, '')
          .trim(),
      };
}

async function getJson(path: string): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await net.fetch(`${API()}${path}`, { headers: { 'User-Agent': UA, 'Lrclib-Client': UA, Accept: 'application/json' }, signal: ctl.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

type Rec = { trackName?: string; artistName?: string; albumName?: string; duration?: number; instrumental?: boolean; plainLyrics?: string | null; syncedLyrics?: string | null };
const toLyrics = (r: Rec): Lyrics => {
  const synced = typeof r.syncedLyrics === 'string' && r.syncedLyrics.trim() ? r.syncedLyrics.slice(0, 120_000) : undefined;
  const plain = typeof r.plainLyrics === 'string' && r.plainLyrics.trim() ? r.plainLyrics.slice(0, 120_000) : undefined;
  if (r.instrumental && !synced && !plain) return { ok: true, instrumental: true };
  return synced || plain ? { ok: true, synced, plain } : { ok: false, error: 'Sin letra.' };
};

/** Busca la letra de una canción (primero exacta; si no, la más parecida con la misma duración). */
export function findLyrics(q0: TrackQuery): Promise<Lyrics> {
  const q1 = splitDashed({ title: String(q0.title ?? '').slice(0, 200), artist: String(q0.artist ?? '').slice(0, 200), album: String(q0.album ?? '').slice(0, 200), dur: Number(q0.dur) || 0 });
  if (!q1.title.trim()) return Promise.resolve({ ok: false, error: 'Sin título.' });
  const key = `${norm(q1.artist)}|${norm(q1.title)}|${Math.round((q1.dur ?? 0) / 2000)}`;
  const hit = load()[key];
  if (hit && (hit.v.ok || Date.now() - hit.at < NONE_TTL)) return Promise.resolve(hit.v);
  const running = inflight.get(key);
  if (running) return running;
  const p = (async (): Promise<Lyrics> => {
    const secs = Math.round((q1.dur ?? 0) / 1000);
    const title = cleanTitle(q1.title) || q1.title;
    const artist = mainArtist(q1.artist) || q1.artist;
    let found: Lyrics | null = null;
    // 1) Exacta: título, artista, álbum y duración.
    if (artist && secs > 0) {
      const qs = new URLSearchParams({ track_name: title, artist_name: artist, ...(q1.album ? { album_name: q1.album } : {}), duration: String(secs) });
      const r = (await getJson(`/api/get?${qs}`)) as Rec | null;
      if (r) found = toLyrics(r);
    }
    // 2) Búsqueda: la de duración más parecida (±4 s), con tiempos si puede ser.
    if (!found?.ok || (!found.synced && !found.instrumental)) {
      const qs = new URLSearchParams({ track_name: title, ...(artist ? { artist_name: artist } : {}) });
      const list = ((await getJson(`/api/search?${qs}`)) as Rec[] | null) ?? [];
      const nt = norm(title);
      const cands = (Array.isArray(list) ? list : [])
        .filter((r) => r && norm(String(r.trackName ?? '')).includes(nt.split(' ').slice(0, 4).join(' ')))
        .filter((r) => !secs || !r.duration || Math.abs(r.duration - secs) <= 4)
        .sort((a, b) => Number(!!b.syncedLyrics) - Number(!!a.syncedLyrics) || Math.abs((a.duration ?? secs) - secs) - Math.abs((b.duration ?? secs) - secs));
      if (cands[0]) {
        const l = toLyrics(cands[0]);
        if (l.ok && (!found?.ok || l.synced)) found = l;
      }
    }
    return found ?? { ok: false, error: 'No encontré la letra de esta canción.' };
  })()
    .then((v) => {
      load()[key] = { at: Date.now(), v };
      saveSoon();
      return v;
    })
    .catch((e): Lyrics => ({ ok: false, error: `No pude buscar la letra (${String((e as Error).message ?? e).slice(0, 80)}).` }))
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export function clearLyricsCache() {
  cache = {};
  saveSoon();
}
