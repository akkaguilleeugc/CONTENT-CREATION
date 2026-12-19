/* Music in KROOPY: a Spotify playlist for each moment (study, workout, recording…), one tap away, and
   started by itself when a workout or the focus timer starts.

   The modes live in settings (they travel between your devices). The player's state is per device.
   Who plays: the official Spotify player (embed) for everyone; or — for the few accounts Spotify allows
   (features/music/remote.ts) — your own Spotify app, controlled from KROOPY.
   The heavy parts (player, Spotify sign-in) load only when music is used: features/music/*. */
import { create } from 'zustand';
import { $t } from './i18n';
import { parseSpotify, type SpotifyRef } from './spotifyLink';
import { useStore } from './store';
import type { MusicMode, MusicModeKey, MusicModeTimer, MusicSettings, WorkActivity } from './types';
import { uid } from './utils';

/* ── modes ── */
export const MODE_TEMPLATES = (): MusicMode[] => [
  { id: 'm-focus', key: 'focus', emoji: '📚', name: $t('Study'), timer: 'focus', minutes: 50, activity: 'learning' },
  { id: 'm-workout', key: 'workout', emoji: '💪', name: $t('Workout'), timer: 'workout' },
  { id: 'm-create', key: 'create', emoji: '🎬', name: $t('Create'), timer: 'focus', minutes: 50, activity: 'editing' },
  { id: 'm-chill', key: 'chill', emoji: '🌙', name: $t('Chill'), timer: 'none' },
];
/** What a starting mode brings when it was saved before modes had timers. */
const TIMER_DEFAULTS: Record<MusicModeKey, Pick<MusicMode, 'timer' | 'minutes' | 'activity'>> = {
  focus: { timer: 'focus', minutes: 50, activity: 'learning' },
  workout: { timer: 'workout' },
  create: { timer: 'focus', minutes: 50, activity: 'editing' },
  chill: { timer: 'none' },
};
export const FOCUS_LENGTHS = [15, 25, 30, 45, 50, 60, 90, 120];
/** The mode's timer, with the defaults filled in. */
export function modeTimer(m: MusicMode | undefined): { kind: MusicModeTimer; minutes: number; activity: WorkActivity } {
  const d = m?.timer === undefined && m?.key ? TIMER_DEFAULTS[m.key] : {};
  const kind = m?.timer ?? d.timer ?? 'none';
  const minutes = Math.min(240, Math.max(5, Math.round(m?.minutes ?? d.minutes ?? 50)));
  return { kind, minutes, activity: m?.activity ?? d.activity ?? 'editing' };
}
export const MODE_EMOJIS = ['📚', '💪', '🎬', '🌙', '🧠', '🔥', '🏃', '🧘', '☕', '🎧', '🎮', '✍️', '🚗', '🌅', '🎉', '💤'];

let seeded: { lang: string; list: MusicMode[] } | null = null;
const music = (): MusicSettings => useStore.getState().settings.music ?? {};

/** Your modes (the starting four until you change something). */
export function getModes(m: MusicSettings | undefined = music()): MusicMode[] {
  if (m?.modes) return m.modes;
  const lang = typeof document === 'undefined' ? 'x' : document.documentElement.lang || 'x';
  if (!seeded || seeded.lang !== lang) seeded = { lang, list: MODE_TEMPLATES() };
  return seeded.list;
}
export const useModes = () => getModes(useStore((s) => s.settings.music));
export const findMode = (id: string | null | undefined, list = getModes()) => (id ? list.find((m) => m.id === id) : undefined);

function saveMusic(patch: Partial<MusicSettings>) {
  const s = useStore.getState();
  s.setSettings({ music: { ...s.settings.music, ...patch } });
}
export const saveModes = (modes: MusicMode[]) => saveMusic({ modes: modes.slice(0, 24) });

export function upsertMode(mode: MusicMode) {
  const list = getModes();
  const phrases = [...new Set((mode.phrases ?? []).map((p) => p.trim().replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean))].slice(0, 4);
  const clean: MusicMode = {
    ...mode,
    name: mode.name.trim().slice(0, 32) || $t('My mode'),
    emoji: mode.emoji || '🎧',
    phrases: phrases.length ? phrases : undefined,
    minutes: mode.timer === 'focus' ? modeTimer(mode).minutes : undefined,
    activity: mode.timer === 'focus' ? modeTimer(mode).activity : undefined,
  };
  saveModes(list.some((m) => m.id === clean.id) ? list.map((m) => (m.id === clean.id ? clean : m)) : [...list, clean]);
  return clean;
}
export function removeMode(id: string) {
  saveModes(getModes().filter((m) => m.id !== id));
  const st = useMusic.getState();
  if (st.modeId === id) closePlayer();
  if (st.activeMode === id) useMusic.setState({ activeMode: null });
  const m = music();
  if (m.onWorkout === id) saveMusic({ onWorkout: '' });
  if (m.onFocus === id) saveMusic({ onFocus: '' });
}
export const newMode = (): MusicMode => ({ id: uid(), name: '', emoji: '🎧' });

/** The Spotify address of a mode, read again from what was saved. */
export const modeRef = (m: MusicMode | undefined): SpotifyRef | null => (m?.url ? parseSpotify(m.url) : null);
export const ready = (m: MusicMode | undefined) => !!modeRef(m);

/** Which mode starts by itself for a workout / the focus timer ('' = none). */
export function cueMode(cue: 'workout' | 'focus', m: MusicSettings = music()): MusicMode | undefined {
  const set = cue === 'workout' ? m.onWorkout : m.onFocus;
  if (set === '') return undefined;
  const list = getModes(m);
  const key: MusicModeKey = cue === 'workout' ? 'workout' : 'focus';
  return (set ? findMode(set, list) : undefined) ?? list.find((x) => x.key === key);
}
export const setCue = (cue: 'workout' | 'focus', id: string) => saveMusic(cue === 'workout' ? { onWorkout: id } : { onFocus: id });

/* ── the player (one per device) ── */
export type Engine = 'embed' | 'remote';
export interface NowPlaying {
  uri?: string;
  name?: string;
  artists?: string;
  cover?: string;
}
export interface MusicPlayer {
  /** The mode loaded in the player. */
  modeId: string | null;
  /** The player is on screen (a mode was started and not closed). */
  open: boolean;
  /** Folded into a small pill. */
  min: boolean;
  /** Tall player with the list of songs. */
  list: boolean;
  /** Who plays: the Spotify player in KROOPY, or your Spotify app (full control). */
  engine: Engine;
  /** Bumped to ask the engine to load `modeId` again. */
  nonce: number;
  /** Start playing once loaded. */
  autoplay: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  paused: boolean;
  /** ms */
  position: number;
  duration: number;
  at: number;
  now?: NowPlaying;
  /** A short note under the player («tap ▶ in Spotify to start»). */
  hint?: string;
  volume?: number;
  device?: string;
  /** The mode switched on as a whole (its timer + music: «KROO, study mode»). */
  activeMode: string | null;
}

const KEY = 'kroopy:music';
const saved = (): Partial<MusicPlayer> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<MusicPlayer>;
    return { modeId: v.modeId ?? null, open: !!v.open, min: v.min ?? true, list: !!v.list, engine: v.engine === 'remote' ? 'remote' : 'embed', activeMode: v.activeMode ?? null };
  } catch {
    return {};
  }
};

export const useMusic = create<MusicPlayer>(() => ({
  modeId: null,
  open: false,
  min: false,
  list: false,
  engine: 'embed',
  nonce: 0,
  autoplay: false,
  status: 'idle',
  paused: true,
  position: 0,
  duration: 0,
  at: 0,
  activeMode: null,
  ...(typeof localStorage === 'undefined' ? {} : saved()),
}));

if (typeof window !== 'undefined')
  useMusic.subscribe((s, p) => {
    if (s.modeId === p.modeId && s.open === p.open && s.min === p.min && s.list === p.list && s.engine === p.engine && s.activeMode === p.activeMode) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ modeId: s.modeId, open: s.open, min: s.min, list: s.list, engine: s.engine, activeMode: s.activeMode }));
    } catch {
      /* private mode */
    }
  });

/** What the engine in charge does (registered by the player while it's on screen). */
export interface EngineControls {
  toggle(): void;
  next?(): void;
  prev?(): void;
  seek?(ms: number): void;
  volume?(pct: number): void;
}
let controls: EngineControls | null = null;
export const setControls = (c: EngineControls | null) => void (controls = c);

/** Plays a mode: opens the player and loads its playlist. `from: 'cue'` = KROOPY started it by itself. */
export function playMode(id: string, opts: { from?: 'user' | 'cue'; expand?: boolean } = {}): boolean {
  const mode = findMode(id);
  if (!ready(mode)) return false;
  const st = useMusic.getState();
  const same = st.modeId === id && st.open && st.status !== 'idle' && st.status !== 'error';
  if (same) {
    if (st.paused) controls?.toggle();
    if (opts.expand) useMusic.setState({ min: false });
    return true;
  }
  useMusic.setState((s) => ({
    modeId: id,
    open: true,
    min: opts.expand ? false : s.open ? s.min : opts.from === 'cue',
    autoplay: true,
    nonce: s.nonce + 1,
    status: 'loading',
    paused: true,
    position: 0,
    duration: 0,
    now: undefined,
    hint: undefined,
  }));
  return true;
}

/** Play/pause. If nothing is loaded yet (after a reload), loads the last mode and plays it. */
export function togglePlay() {
  const st = useMusic.getState();
  if (st.status === 'idle' || st.status === 'error' || !controls) {
    if (st.modeId) playMode(st.modeId);
    return;
  }
  controls.toggle();
}
export const nextTrack = () => controls?.next?.();
export const prevTrack = () => controls?.prev?.();
export const seekTo = (ms: number) => controls?.seek?.(ms);
export const setVolume = (pct: number) => controls?.volume?.(pct);
export const canDo = (what: keyof EngineControls) => !!controls?.[what];

export function closePlayer() {
  useMusic.setState((s) => ({ open: false, status: 'idle', autoplay: false, paused: true, now: undefined, hint: undefined, nonce: s.nonce + 1 }));
}

/** A workout or the focus timer just started: start its music (if you set one up). Quietly does nothing otherwise. */
export function musicCue(cue: 'workout' | 'focus') {
  try {
    const mode = cueMode(cue);
    if (!mode || !ready(mode)) return;
    const st = useMusic.getState();
    if (st.open && st.modeId === mode.id && !st.paused) return;
    playMode(mode.id, { from: 'cue' });
  } catch (e) {
    console.warn('[music] cue failed', e);
  }
}

/** Seconds → «3:07». */
export const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
