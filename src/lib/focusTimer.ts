/* The focus timer, shared: Trackers shows it, and KROO (routines, the island) can start and stop it.
   It survives reloads (localStorage), and a finished session is logged as «minutes creating». */
import { create } from 'zustand';
import { newTimeLog } from './factories';
import { musicCue } from './music';
import { useStore } from './store';
import type { WorkActivity } from './types';
import { toDateStr } from './utils';

const KEY = 'creator-os:timer';
export interface RunningTimer {
  start: number;
  activity: WorkActivity;
  projectId?: string;
  /** Planned length (minutes) when KROO started it; the session can still run longer. */
  planned?: number;
  /** The music mode that started it («KROO, study mode»). */
  mode?: string;
}

const read = (): RunningTimer | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as RunningTimer | null;
  } catch {
    return null;
  }
};
const write = (t: RunningTimer | null) => {
  try {
    if (t) localStorage.setItem(KEY, JSON.stringify(t));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
};

export const useFocusTimer = create<{ timer: RunningTimer | null }>(() => ({ timer: typeof localStorage === 'undefined' ? null : read() }));

// Another tab started or stopped it.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) useFocusTimer.setState({ timer: read() });
  });

/** `opts.cue: false` = don't start the focus music by itself (a mode brings its own). */
export function startFocus(activity: WorkActivity = 'editing', projectId?: string, planned?: number, opts: { mode?: string; cue?: boolean } = {}) {
  const cur = useFocusTimer.getState().timer;
  if (cur) return cur;
  const t: RunningTimer = { start: Date.now(), activity, projectId: projectId || undefined, planned, mode: opts.mode };
  write(t);
  useFocusTimer.setState({ timer: t });
  // Music while recording would end up in the video.
  if (activity !== 'recording' && opts.cue !== false) musicCue('focus');
  return t;
}

/** Stops the session and logs it (sessions under a minute aren't logged). Returns the minutes logged. */
export function stopFocus(): number | null {
  const t = useFocusTimer.getState().timer;
  if (!t) return null;
  write(null);
  useFocusTimer.setState({ timer: null });
  const minutes = Math.round((Date.now() - t.start) / 60_000);
  if (minutes < 1) return 0;
  useStore.getState().insert('timeLogs', newTimeLog({ minutes, activity: t.activity, projectId: t.projectId, date: toDateStr(new Date(t.start)), note: 'Focus session' }));
  return minutes;
}
