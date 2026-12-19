/* A mode switched on as a whole: «KROO, study mode» (or Start on the Music page) starts the mode's timer
   — the focus timer, or a gym workout — and its playlist. «KROO, stop the mode» ends it.
   Switching straight to another mode logs the running focus session first. */
import { WORK_ACTIVITIES } from './constants';
import { startFocus, stopFocus, useFocusTimer, type RunningTimer } from './focusTimer';
import { openSession, startSession } from './gymActions';
import { $t } from './i18n';
import { findMode, modeTimer, playMode, ready, togglePlay, useMusic, type MusicPlayer } from './music';
import type { MusicMode, Workout } from './types';
import { fmtMinutes } from './utils';

export const activityLabel = (a: string) => WORK_ACTIVITIES.find((x) => x.id === a)?.label ?? a;

/** «Study mode», in the language of the app (what KROO answers to, shown on the card). */
export const modePhrase = (m: MusicMode) => $t('{m} mode', { m: m.name });

/** Is the mode on? Its timer still running (focus / workout) or, without a timer, its music still loaded. */
export function isModeActive(m: MusicMode, ctx: { timer: RunningTimer | null; workout?: Workout; player: Pick<MusicPlayer, 'activeMode' | 'open' | 'modeId' | 'status'> }): boolean {
  const t = modeTimer(m);
  if (t.kind === 'focus') return ctx.timer?.mode === m.id;
  if (ctx.player.activeMode !== m.id) return false;
  if (t.kind === 'workout') return !!ctx.workout;
  return ctx.player.open && ctx.player.modeId === m.id && ctx.player.status !== 'idle';
}

/** When the mode's timer started (ms), for the clock on the card and the player. */
export function modeSince(m: MusicMode, ctx: { timer: RunningTimer | null; workout?: Workout }): number | null {
  const t = modeTimer(m);
  if (t.kind === 'focus') return ctx.timer?.mode === m.id ? ctx.timer.start : null;
  if (t.kind === 'workout') return ctx.workout?.startedAt ?? null;
  return null;
}

export interface ModeResult {
  /** What KROO says: «Study mode: 50-minute timer (learning), «Lofi» playing.» */
  reply: string;
  /** The same in two parts, for a toast. */
  title: string;
  details: string;
  /** The page to open (a workout opens the Gym). */
  open?: string;
  ok: boolean;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fail = (text: string): ModeResult => ({ reply: text, title: text, details: '', ok: false });
const result = (m: MusicMode, done: string[], open?: string): ModeResult => {
  const title = cap(modePhrase(m));
  const details = done.join(', ');
  return { reply: `${title}: ${details}.`, title, details: `${cap(details)}.`, open, ok: true };
};

const playing = () => {
  const st = useMusic.getState();
  return st.open && !st.paused && st.status !== 'idle';
};

/** Switches the mode on: its timer, then its music. `via: 'kroo'` opens the Gym for a workout. */
export function activateMode(id: string, via: 'kroo' | 'tap' = 'tap', opts: { minutes?: number } = {}): ModeResult {
  const m = findMode(id);
  if (!m) return fail($t('That mode doesn’t exist any more.'));
  const t = modeTimer(opts.minutes ? { ...m, minutes: opts.minutes } : m);
  const done: string[] = [];
  let open: string | undefined;

  // Switching from another mode: its timer ends here (and is logged). A timer started by hand only
  // gives way to another timer; a workout or music-only mode leaves it running.
  const cur = useFocusTimer.getState().timer;
  if (cur && cur.mode !== m.id && (cur.mode || t.kind === 'focus')) {
    const mins = stopFocus();
    if (mins) done.push($t('{m} logged', { m: fmtMinutes(mins) }));
  }

  if (t.kind === 'focus') {
    if (cur?.mode === m.id) done.push($t('the timer was already running'));
    else {
      startFocus(t.activity, undefined, t.minutes, { mode: m.id, cue: false });
      done.push($t('{n}-minute timer ({a})', { n: t.minutes, a: activityLabel(t.activity).toLowerCase() }));
    }
  } else if (t.kind === 'workout') {
    const had = !!openSession();
    startSession({ cue: false });
    done.push(had ? $t('your workout was already on') : $t('workout started'));
    if (via === 'kroo') open = '/gym';
  }

  // Music: never while recording (it would end up in the video).
  if (t.kind === 'focus' && t.activity === 'recording') {
    if (playing()) {
      togglePlay();
      done.push($t('music paused while you record'));
    } else if (ready(m)) done.push($t('no music while you record'));
  } else if (ready(m)) {
    playMode(m.id, { from: 'cue' });
    done.push($t('«{p}» playing', { p: m.title || $t('your playlist') }));
  } else done.push($t('no playlist yet (add one in Music)'));

  useMusic.setState({ activeMode: m.id });
  return result(m, done, open);
}

/** Switches the mode off (the one on now, if none is named): logs the focus minutes, pauses the music.
    A workout isn't ended here — you finish it in the Gym, where it's saved with its sets. */
export function endMode(id?: string | null): ModeResult {
  const st = useMusic.getState();
  const timer = useFocusTimer.getState().timer;
  const m = findMode(id ?? st.activeMode ?? timer?.mode ?? null);
  if (!m) return fail($t('No mode is on right now.'));
  const t = modeTimer(m);
  const done: string[] = [];
  let open: string | undefined;
  if (t.kind === 'focus' && timer?.mode === m.id) {
    const mins = stopFocus();
    done.push(mins ? $t('{m} logged', { m: fmtMinutes(mins) }) : $t('timer stopped'));
  }
  if (playing() && st.modeId === m.id) {
    togglePlay();
    done.push($t('music paused'));
  }
  if (t.kind === 'workout' && openSession()) {
    done.push($t('finish the workout in the Gym to save it'));
    open = '/gym';
  }
  if (st.activeMode === m.id) useMusic.setState({ activeMode: null });
  if (!done.length) return { ...fail($t('{m} was already off.', { m: cap(modePhrase(m)) })), ok: true };
  return result(m, done, open);
}
