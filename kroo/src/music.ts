// La música que suena en el PC, para la isla y la pantalla de inicio: estado compartido, posición en vivo,
// controles (con respuesta inmediata) y la letra sincronizada (LRC) con la línea que toca en cada momento.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

export type LyricWord = { t: number; text: string };
export type LyricLine = { t: number; text: string; words?: LyricWord[] };
export type LyricsState = {
  key: string;
  status: 'idle' | 'loading' | 'synced' | 'plain' | 'instrumental' | 'none' | 'off' | 'error';
  lines: LyricLine[];
  plain?: string;
  error?: string;
};
export type MusicPrefs = { music: boolean; lyrics: boolean; lyricsIsland: boolean; musicSource: 'any' | 'spotify' };
export type MusicState = {
  np: KrooNowPlaying | null;
  /** Color dominante de la carátula («r, g, b»), ya aclarado para verse sobre negro. */
  color: string;
  lyrics: LyricsState;
  prefs: MusicPrefs;
  /** Última vez que algo sonaba (para esconder la música en pausa al rato). */
  lastPlaying: number;
  error?: string;
};

/** Verde lima de KROOPY: el color si la carátula no tiene uno claro. */
export const LIME = '212, 245, 60';
/** La letra se adelanta un pelín: se lee mejor un instante antes de oírla. */
const LEAD = 180;
/** En pausa, la música se queda en la isla este rato. */
export const PAUSED_KEEP = 3 * 60_000;

let state: MusicState = { np: null, color: LIME, lyrics: { key: '', status: 'idle', lines: [] }, prefs: { music: true, lyrics: true, lyricsIsland: true, musicSource: 'any' }, lastPlaying: 0 };
const subs = new Set<() => void>();
function set(patch: Partial<MusicState>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export const getMusic = () => state;

// ---------- arranque ----------

let started = false;
export function startMusic() {
  if (started || !window.kroo?.music) return;
  started = true;
  void window.kroo.music.get().then((r) => {
    apply(r.np);
    if (r.status.error) set({ error: r.status.error });
  });
  window.kroo.music.onState(apply);
  window.kroo.music.onStatus((s) => set({ error: s.error }));
  const prefs = (m: Partial<KrooMainSettings>) =>
    set({ prefs: { music: m.music !== false, lyrics: m.lyrics !== false, lyricsIsland: m.lyricsIsland !== false, musicSource: m.musicSource === 'spotify' ? 'spotify' : 'any' } });
  void window.kroo.mainSettings().then((m) => {
    prefs(m);
    loadLyrics();
  });
  window.kroo.onMainSettings((m: KrooMainSettings) => {
    const was = state.prefs.lyrics;
    prefs(m);
    if (was !== state.prefs.lyrics) loadLyrics(true);
  });
}

function apply(np: KrooNowPlaying | null) {
  const prev = state.np;
  const now = Date.now();
  // Mientras se espera la respuesta de un control, no se pisa el estado optimista con uno viejo.
  if (np && pending && now < pending.until && np.key === pending.key && np.status !== pending.status && pending.action === 'toggle')
    np = { ...np, status: pending.status, pos: positionOf(prev, now), at: now };
  else if (pending && (!np || np.status === pending.status || now >= pending.until)) pending = null;
  set({ np, lastPlaying: np?.status === 'playing' ? now : prev?.status === 'playing' ? now : state.lastPlaying });
  if (np?.key !== prev?.key) {
    if (np?.art) void artColor(np.art).then((c) => state.np?.key === np!.key && set({ color: c }));
    else set({ color: LIME });
    loadLyrics();
  } else if (np?.art && np.art !== prev?.art) void artColor(np.art).then((c) => set({ color: c }));
}

// ---------- posición ----------

/** Posición actual (ms), contando el tiempo desde la última vez que Windows la dio. */
export function positionOf(np: KrooNowPlaying | null, now = Date.now()) {
  if (!np) return 0;
  const p = np.status === 'playing' ? np.pos + (now - np.at) : np.pos;
  return Math.max(0, np.dur ? Math.min(np.dur, p) : p);
}
export const position = () => positionOf(state.np);

export const clockOf = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

// ---------- controles ----------

let pending: { key: string; status: KrooNowPlaying['status']; until: number; action: string } | null = null;

/** Pausa/sigue, siguiente, anterior o salta a un momento. El cambio se ve al instante; si la app no lo acepta, vuelve. */
export async function control(action: 'toggle' | 'next' | 'prev' | 'seek', value = 0): Promise<boolean> {
  const np = state.np;
  if (!np || !window.kroo?.music) return false;
  const now = Date.now();
  const pos = positionOf(np, now);
  if (action === 'toggle') {
    const status = np.status === 'playing' ? 'paused' : 'playing';
    pending = { key: np.key, status, until: now + 2500, action };
    set({ np: { ...np, status, pos, at: now }, lastPlaying: now });
  }
  if (action === 'seek') {
    const to = Math.max(0, Math.min(np.dur || Infinity, value));
    set({ np: { ...np, pos: to, at: now } });
  }
  if (action === 'prev' && pos > 3500 && np.canSeek) set({ np: { ...np, pos: 0, at: now } });
  const ok = await window.kroo.music.control(action, value).catch(() => false);
  if (!ok) {
    pending = null;
    const r = await window.kroo.music.get().catch(() => null);
    if (r) apply(r.np);
  }
  return ok;
}

// ---------- letra ----------

/** Lee una letra LRC: «[01:02.35]Texto», varias marcas por línea, «[offset:+250]» y palabras «<01:02.50>palabra». */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  let offset = 0;
  const ts = (m: string, s: string, f = '') => (Number(m) * 60 + Number(s)) * 1000 + (f ? Number(f.padEnd(3, '0').slice(0, 3)) : 0);
  for (const raw of lrc.replace(/\r/g, '').split('\n')) {
    const off = raw.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
    if (off) {
      offset = Number(off[1]) || 0;
      continue;
    }
    const stamps: number[] = [];
    let rest = raw;
    let m: RegExpMatchArray | null;
    while ((m = rest.match(/^\s*\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/))) {
      stamps.push(ts(m[1], m[2], m[3]));
      rest = rest.slice(m[0].length);
    }
    if (!stamps.length) continue;
    // Palabras con tiempo (LRC mejorado): «<00:12.30>hola <00:12.80>mundo».
    let words: LyricWord[] | undefined;
    if (/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/.test(rest)) {
      words = [];
      for (const w of rest.matchAll(/<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>([^<]*)/g)) if (w[4].trim()) words.push({ t: ts(w[1], w[2], w[3]) - offset, text: w[4] });
      rest = rest.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '');
    }
    const text = rest.replace(/\s+/g, ' ').trim();
    for (const t of stamps) out.push({ t: Math.max(0, t - offset), text, words: words?.length ? words : undefined });
  }
  out.sort((a, b) => a.t - b.t);
  // Líneas vacías seguidas: una sola pausa musical.
  return out.filter((l, i) => l.text || (i > 0 && out[i - 1].text));
}

/** Índice de la línea que toca en `ms` (−1 antes de la primera). */
export function lineIndex(lines: LyricLine[], ms: number) {
  const t = ms + LEAD;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** Cuánto de la línea `i` se ha cantado ya (0–1): por palabras si las hay; si no, a ritmo de lectura. */
export function lineProgress(lines: LyricLine[], i: number, ms: number, dur = 0) {
  const l = lines[i];
  if (!l) return 0;
  const t = ms + LEAD;
  const end = lines[i + 1]?.t ?? (dur || l.t + 5000);
  if (l.words?.length) {
    const total = l.words.reduce((n, w) => n + w.text.length, 0) || 1;
    let done = 0;
    for (let k = 0; k < l.words.length; k++) {
      const w = l.words[k];
      const wEnd = l.words[k + 1]?.t ?? end;
      if (t >= wEnd) done += w.text.length;
      else {
        if (t > w.t) done += w.text.length * Math.min(1, (t - w.t) / Math.max(120, wEnd - w.t));
        break;
      }
    }
    return Math.max(0, Math.min(1, done / total));
  }
  // Sin palabras: la línea se «canta» en lo que se tarda en leerla (no en todo el hueco hasta la siguiente).
  const span = Math.max(900, Math.min(end - l.t, 900 + l.text.length * 75));
  return Math.max(0, Math.min(1, (t - l.t) / span));
}

let lyricsReq = 0;
function loadLyrics(force = false) {
  const np = state.np;
  if (!np) return set({ lyrics: { key: '', status: 'idle', lines: [] } });
  if (!force && state.lyrics.key === np.key && state.lyrics.status !== 'idle') return;
  if (!state.prefs.lyrics) return set({ lyrics: { key: np.key, status: 'off', lines: [] } });
  const req = ++lyricsReq;
  set({ lyrics: { key: np.key, status: 'loading', lines: [] } });
  void window.kroo?.music
    .lyrics({ title: np.title, artist: np.artist, album: np.album, dur: np.dur })
    .then((r) => {
      if (req !== lyricsReq || state.np?.key !== np.key) return;
      if (r.ok && r.synced) {
        const lines = parseLrc(r.synced);
        if (lines.length) return set({ lyrics: { key: np.key, status: 'synced', lines } });
      }
      if (r.ok && r.plain) return set({ lyrics: { key: np.key, status: 'plain', lines: [], plain: r.plain } });
      if (r.ok && r.instrumental) return set({ lyrics: { key: np.key, status: 'instrumental', lines: [] } });
      set({ lyrics: { key: np.key, status: r.error === 'off' ? 'off' : r.error && /No pude/.test(r.error) ? 'error' : 'none', lines: [], error: r.error } });
    })
    .catch(() => req === lyricsReq && set({ lyrics: { key: np.key, status: 'error', lines: [], error: 'No pude buscar la letra.' } }));
}
export const retryLyrics = () => loadLyrics(true);

// ---------- color de la carátula ----------

const colorCache = new Map<string, string>();
/** El color más vivo de la carátula (agrupando por tono), aclarado para que luzca sobre el negro de la isla. */
export function artColor(src: string): Promise<string> {
  const k = src.length + ':' + src.slice(-64);
  const hit = colorCache.get(k);
  if (hit) return Promise.resolve(hit);
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 28;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 28, 28);
        const d = g.getImageData(0, 0, 28, 28).data;
        const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
        for (let i = 0; i < d.length; i += 4) {
          const [r, gg, b] = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
          const max = Math.max(r, gg, b);
          const min = Math.min(r, gg, b);
          const sat = max ? (max - min) / max : 0;
          if (max < 0.12) continue;
          let h = 0;
          if (max !== min) h = max === r ? ((gg - b) / (max - min) + 6) % 6 : max === gg ? (b - r) / (max - min) + 2 : (r - gg) / (max - min) + 4;
          const w = sat * sat * max + 0.002;
          const bin = bins[Math.floor(h * 2) % 12];
          bin.w += w;
          bin.r += r * w;
          bin.g += gg * w;
          bin.b += b * w;
        }
        const best = bins.sort((a, b) => b.w - a.w)[0];
        let out = LIME;
        if (best.w > 0.6) out = brighten(best.r / best.w, best.g / best.w, best.b / best.w);
        colorCache.set(k, out);
        res(out);
      } catch {
        res(LIME);
      }
    };
    img.onerror = () => res(LIME);
    img.src = src;
  });
}
function brighten(r: number, g: number, b: number) {
  // RGB → HSL, con luz y saturación mínimas para el fondo negro, y de vuelta.
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;
  if (max !== min) {
    const dd = max - min;
    s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min);
    h = max === r ? (g - b) / dd + (g < b ? 6 : 0) : max === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
    h /= 6;
  }
  s = Math.max(0.5, Math.min(0.95, s));
  l = Math.max(0.58, Math.min(0.72, l));
  const hue = (p: number, q: number, t: number) => {
    t = (t + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)].map((v) => Math.round(v * 255)).join(', ');
}

// ---------- React ----------

export function useMusic() {
  useEffect(startMusic, []);
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

/** ¿Hay música que enseñar? Sonando, o en pausa hace menos de 3 minutos. */
export function useMusicVisible(m: MusicState) {
  const [, tick] = useState(0);
  const np = m.np;
  const paused = !!np && np.status !== 'playing';
  const left = paused ? PAUSED_KEEP - (Date.now() - m.lastPlaying) : 0;
  useEffect(() => {
    if (!paused || left <= 0) return;
    const t = window.setTimeout(() => tick((x) => x + 1), left + 50);
    return () => window.clearTimeout(t);
  }, [paused, left > 0, m.lastPlaying]);
  if (!np || !m.prefs.music || np.status === 'stopped') return false;
  return np.status === 'playing' || np.status === 'changing' || left > 0;
}

/** Llama a `fn(pos)` en cada fotograma mientras suena (para barras y letra sin re-renderizar React). */
export function useFrame(fn: (ms: number) => void, on: boolean) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    ref.current(position());
    if (!on) return;
    let raf = 0;
    const loop = () => {
      ref.current(position());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on]);
}

/** La línea de la letra que toca ahora (re-renderiza solo al cambiar de línea). */
export function useLyricLine(m: MusicState) {
  const lines = m.lyrics.status === 'synced' ? m.lyrics.lines : null;
  const playing = m.np?.status === 'playing';
  const [i, setI] = useState(() => (lines ? lineIndex(lines, position()) : -1));
  useFrame((ms) => {
    if (!lines) return;
    const k = lineIndex(lines, ms);
    setI((old) => (old === k ? old : k));
  }, !!lines && playing);
  useEffect(() => {
    if (lines) setI(lineIndex(lines, position()));
    else setI(-1);
  }, [lines, m.np?.pos, m.np?.at]);
  return { lines, i };
}

/** Para la IA: qué suena y por dónde va la letra. */
export function nowPlayingForAI() {
  const m = state;
  const np = m.np;
  if (!np) return { ok: false, error: m.prefs.music ? 'Ahora mismo no suena nada en el PC.' : 'La música en la isla está desactivada (Ajustes → Isla → Música).' };
  const ms = position();
  const out: Record<string, unknown> = {
    ok: true,
    app: np.app,
    title: np.title,
    artist: np.artist,
    album: np.album || undefined,
    status: np.status === 'playing' ? 'sonando' : 'en pausa',
    position: clockOf(ms),
    duration: np.dur ? clockOf(np.dur) : undefined,
  };
  if (m.lyrics.status === 'synced') {
    const i = lineIndex(m.lyrics.lines, ms);
    out.lyricsNow = m.lyrics.lines[i]?.text || undefined;
    out.lyricsNext = m.lyrics.lines
      .slice(i + 1, i + 3)
      .map((l) => l.text)
      .filter(Boolean);
  } else if (m.lyrics.status === 'plain') out.lyrics = (m.lyrics.plain ?? '').slice(0, 1200);
  else if (m.lyrics.status === 'instrumental') out.lyrics = 'Instrumental (sin letra).';
  return out;
}
