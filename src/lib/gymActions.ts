/* Gym changes go through the store like any other edit, so they save on the device and sync to the
   account (and to KROO on the computer). */
import { bestSet, bodyId, doneSets, e1rm, findCatalog, gymHabit, keyOf, nameOf, records, volumeOf } from './gym';
import { useStore } from './store';
import type { BodyLog, BodyMetric, DateStr, Workout, WorkoutEntry, WorkoutSet } from './types';
import { nowISO, todayStr, uid } from './utils';
import { musicCue } from './music';

const HOUR = 3600_000;

/** An exercise as typed or said: catalog id + its name in the current language when we know it. */
export function resolveExercise(name: string): Pick<WorkoutEntry, 'exercise' | 'exerciseId'> {
  const c = findCatalog(name);
  if (c) return { exercise: nameOf(c), exerciseId: c.id };
  const t = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  return { exercise: t.charAt(0).toUpperCase() + t.slice(1) };
}

export function newWorkout(p: Partial<Workout> = {}): Workout {
  const t = nowISO();
  return { id: uid(), createdAt: t, updatedAt: t, date: todayStr(), entries: [], note: '', ...p };
}

/** Today's live session (started, not finished, less than 6 h ago). */
export function openSession(ws = useStore.getState().workouts): Workout | undefined {
  const today = todayStr();
  return ws.find((w) => w.date === today && w.startedAt && !w.endedAt && Date.now() - w.startedAt < 6 * HOUR);
}

/** `opts.cue: false` = don't start the workout music by itself (a music mode brings its own). */
export function startSession(opts: { cue?: boolean } = {}): Workout {
  const open = openSession();
  if (open) return open;
  const w = useStore.getState().insert('workouts', newWorkout({ startedAt: Date.now() }));
  if (opts.cue !== false) musicCue('workout');
  return w;
}

const patchWorkout = (id: string, fn: (w: Workout) => Partial<Workout>) => {
  const st = useStore.getState();
  const w = st.workouts.find((x) => x.id === id);
  if (w) st.update('workouts', id, fn(w));
};

export function addExercise(workoutId: string, ex: Pick<WorkoutEntry, 'exercise' | 'exerciseId'>, planned: WorkoutSet[]) {
  patchWorkout(workoutId, (w) => ({ entries: [...w.entries, { ...ex, sets: planned.map((s) => ({ ...s, done: false })) }] }));
}
export function setEntrySets(workoutId: string, index: number, sets: WorkoutSet[]) {
  patchWorkout(workoutId, (w) => ({ entries: w.entries.map((e, i) => (i === index ? { ...e, sets } : e)) }));
}
export function removeEntry(workoutId: string, index: number) {
  patchWorkout(workoutId, (w) => ({ entries: w.entries.filter((_, i) => i !== index) }));
}
export function moveEntry(workoutId: string, index: number, dir: -1 | 1) {
  patchWorkout(workoutId, (w) => {
    const e = [...w.entries];
    const j = index + dir;
    if (j < 0 || j >= e.length) return {};
    [e[index], e[j]] = [e[j]!, e[index]!];
    return { entries: e };
  });
}

/** Tick the gym habit for that day (never unticks). Returns its name when it was ticked now. */
export function markGym(date: DateStr): string | null {
  const st = useStore.getState();
  const h = gymHabit(st.habits, st.settings);
  if (!h) return null;
  if (st.habitLogs.some((l) => l.habitId === h.id && l.date === date)) return null;
  st.toggleHabit(h.id, date);
  return h.name;
}

export interface FinishSummary {
  minutes: number;
  sets: number;
  volume: number;
  exercises: number;
  records: { name: string; set: WorkoutSet }[];
  habit: string | null;
}

/** Ends the live session: planned sets that were never done are dropped, the gym habit is ticked. */
export function finishSession(id: string): FinishSummary | null {
  const st = useStore.getState();
  const w = st.workouts.find((x) => x.id === id);
  if (!w) return null;
  const entries = w.entries.map((e) => ({ ...e, sets: doneSets(e.sets).map(({ done: _d, ...s }) => s) })).filter((e) => e.sets.length);
  if (!entries.length) {
    st.remove('workouts', id);
    return null;
  }
  const endedAt = Date.now();
  st.update('workouts', id, { entries, endedAt });
  const after = useStore.getState().workouts;
  const recs = records(after).filter((r) => entries.some((e) => keyOf(e) === r.key) && r.date === w.date);
  return {
    minutes: Math.max(1, Math.round((endedAt - (w.startedAt ?? endedAt)) / 60000)),
    sets: entries.reduce((a, e) => a + e.sets.length, 0),
    volume: entries.reduce((a, e) => a + volumeOf(e.sets), 0),
    exercises: entries.length,
    records: recs.map((r) => ({ name: r.name, set: r.set })),
    habit: markGym(w.date),
  };
}

export interface LogResult {
  workout: Workout;
  records: { name: string; set: WorkoutSet }[];
  habit: string | null;
}

/** Log finished sets in one go (KROO by voice, quick log): joins today's session if there is one. */
export function logEntries(entries: { exercise: string; exerciseId?: string; sets: WorkoutSet[] }[], opts: { date?: DateStr; markGym?: boolean } = {}): LogResult | null {
  const clean = entries
    .map((e) => ({
      ...(e.exerciseId ? { exercise: e.exercise, exerciseId: e.exerciseId } : resolveExercise(e.exercise)),
      sets: e.sets
        .filter((s) => s.reps > 0 || (s.secs ?? 0) > 0)
        .map((s) => ({ reps: Math.round(s.reps), kg: Math.max(0, Math.round(s.kg * 4) / 4), ...(s.secs ? { secs: Math.round(s.secs) } : {}) })),
    }))
    .filter((e) => e.sets.length);
  if (!clean.length) return null;
  const st = useStore.getState();
  const date = opts.date ?? todayStr();
  const before = records(st.workouts);
  const recent = st.workouts
    .filter((w) => w.date === date && (!w.endedAt || Date.now() - w.endedAt < 3 * HOUR || Date.now() - new Date(w.updatedAt).getTime() < 3 * HOUR))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  let workout: Workout;
  if (recent) {
    const merged = [...recent.entries];
    for (const e of clean) {
      const i = merged.findIndex((m) => keyOf(m) === keyOf(e));
      if (i >= 0) merged[i] = { ...merged[i]!, sets: [...merged[i]!.sets, ...e.sets] };
      else merged.push(e);
    }
    st.update('workouts', recent.id, { entries: merged });
    workout = useStore.getState().workouts.find((w) => w.id === recent.id)!;
  } else {
    workout = st.insert('workouts', newWorkout({ date, entries: clean, startedAt: Date.now(), endedAt: Date.now() }));
  }
  const after = records(useStore.getState().workouts);
  const fresh = after.filter((r) => !before.some((b) => b.key === r.key && b.date === r.date && e1rm(b.set) === e1rm(r.set) && b.set.reps === r.set.reps));
  return {
    workout,
    records: fresh.filter((r) => clean.some((e) => keyOf(e) === r.key)).map((r) => ({ name: r.name, set: r.set })),
    habit: opts.markGym === false ? null : markGym(date),
  };
}

export function removeWorkout(id: string) {
  useStore.getState().remove('workouts', id);
}

/* ── body ── */
export function setBody(metric: BodyMetric, value: number, date: DateStr = todayStr()): BodyLog | null {
  const st = useStore.getState();
  const id = bodyId(metric, date);
  const prev = st.bodyLogs.find((l) => l.id === id);
  if (!(value > 0)) {
    if (prev) st.remove('bodyLogs', id);
    return null;
  }
  const v = metric === 'water' ? Math.round(value) : Math.round(value * 10) / 10;
  if (prev) {
    st.update('bodyLogs', id, { value: v });
    return { ...prev, value: v };
  }
  const t = nowISO();
  return st.insert('bodyLogs', { id, createdAt: t, updatedAt: t, date, metric, value: v });
}

export function addWater(ml: number, date: DateStr = todayStr()) {
  const st = useStore.getState();
  const cur = st.bodyLogs.find((l) => l.id === bodyId('water', date))?.value ?? 0;
  return setBody('water', Math.max(0, cur + ml), date);
}

/** Best set of an entry, for the record chips. */
export const bestOf = (e: WorkoutEntry) => bestSet(e.sets);
