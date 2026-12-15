// Entrenos y cuerpo en KROO. Con KROOPY conectado viven en tu cuenta (los mismos que la página Gym del móvil);
// sin KROOPY, en este PC. Al conectar KROOPY por primera vez, lo que había en el PC se sube a la cuenta.
// Al apuntar un entreno, KROO marca también el gym (en KROOPY si está conectado; si no, en tus hábitos locales).
import { useMemo } from 'react';
import { celebrateAt } from './celebrate';
import {
  bestSet,
  bodyId,
  CATALOG,
  doneSets,
  entryText,
  exerciseHistory,
  exerciseSummaries,
  findCatalog,
  fmtKg,
  fmtSet,
  GYM_DEFAULTS,
  keyOf,
  nameOf,
  nextTarget,
  norm,
  records as gymRecords,
  stalled,
  weekly as gymWeekly,
  weekStreak,
  weightSummary,
  type BodyLog,
  type BodyMetric,
  type GymSettings,
  type Target,
  type Workout,
  type WorkoutEntry,
  type WorkoutSet,
} from './gym';
import { getKroopy, kroopyOn, useKroopy } from './kroopy';
import { addDays, dayKey, getData, uid, update, useData } from './store';

export { bodyId, entryText, fmtKg, fmtSet, keyOf, norm };
export { fmtBigKg, fmtL, fmtNum, fmtSecs } from './gym';

/* ---------- de dónde salen los datos ---------- */

/** ¿Se guarda en tu cuenta de KROOPY? (si no, en este PC). */
export const gymInCloud = () => kroopyOn() && !!getKroopy().snap;

export const allWorkouts = (): Workout[] => (gymInCloud() ? (getKroopy().snap!.workouts as Workout[]) : getData().workouts);
export const allBody = (): BodyLog[] => (gymInCloud() ? (getKroopy().snap!.bodyLogs as BodyLog[]) : getData().bodyLogs);
export const gymSettings = (): GymSettings => ({
  ...GYM_DEFAULTS,
  ...((gymInCloud() ? getKroopy().snap!.gym : null) ?? {}),
  ...(getData().settings.restSec ? { restSec: getData().settings.restSec } : {}),
});
export const weekStartsOn = (): 0 | 1 => (gymInCloud() ? getKroopy().snap!.weekStartsOn : 1);

/** Para las páginas: se repinta cuando cambian los datos locales o los de KROOPY. */
export function useGym() {
  const data = useData();
  const k = useKroopy();
  return useMemo(() => ({ workouts: allWorkouts(), body: allBody(), cloud: gymInCloud(), settings: gymSettings() }), [data, k]);
}

const stamp = () => new Date().toISOString();

async function saveWorkout(w: Workout): Promise<boolean> {
  if (gymInCloud()) {
    const r = await window.kroo?.kroopy.op('workout.put', { workout: w });
    return !!r?.ok;
  }
  const rec = { ...w, updatedAt: stamp(), createdAt: w.createdAt ?? stamp() };
  update((d) => ({ ...d, workouts: d.workouts.some((x) => x.id === w.id) ? d.workouts.map((x) => (x.id === w.id ? rec : x)) : [...d.workouts, rec] }));
  return true;
}

export async function removeWorkout(id: string): Promise<boolean> {
  if (gymInCloud()) return !!(await window.kroo?.kroopy.op('workout.remove', { id }))?.ok;
  update((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
  return true;
}

/** Quita un ejercicio de una sesión (y la sesión si se queda vacía). */
export async function removeEntry(workoutId: string, index: number): Promise<boolean> {
  const w = allWorkouts().find((x) => x.id === workoutId);
  if (!w) return false;
  const entries = w.entries.filter((_, i) => i !== index);
  return entries.length ? saveWorkout({ ...w, entries }) : removeWorkout(w.id);
}

/* ---------- ejercicios ---------- */

/** Nombre del catálogo (con su id) si lo es; si no, tal como lo dijiste, bien escrito. */
export function resolveExercise(name: string): Pick<WorkoutEntry, 'exercise' | 'exerciseId'> {
  const c = findCatalog(name);
  if (c) return { exercise: nameOf(c), exerciseId: c.id };
  const n = norm(name);
  for (const w of allWorkouts()) for (const e of w.entries) if (!e.exerciseId && norm(e.exercise) === n) return { exercise: e.exercise };
  const t = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  return { exercise: t.charAt(0).toUpperCase() + t.slice(1) };
}

/** Los que has hecho primero (el más reciente arriba) y luego el catálogo de RUMBO. */
export function exerciseNames(): string[] {
  const mine = exerciseSummaries(allWorkouts()).map((s) => s.name);
  return [...mine, ...CATALOG.map(nameOf).filter((n) => !mine.some((m) => norm(m) === norm(n)))];
}

export const exercises = () => exerciseSummaries(allWorkouts());
export const history = (key: string) => exerciseHistory(allWorkouts(), key);
export const records = (since?: string) => gymRecords(allWorkouts(), since);
export const weekly = (weeks: number) => gymWeekly(allWorkouts(), weeks, weekStartsOn());

/** Lo que toca hoy en un ejercicio (doble progresión, como en KROOPY). */
export function targetFor(name: string): { name: string; key: string; target: Target; text: string } {
  const r = resolveExercise(name);
  const key = keyOf(r);
  const target = nextTarget(allWorkouts(), key);
  return { name: r.exercise, key, target, text: targetText(target) };
}

export function targetText(t: Target): string {
  if (t.secs) return `${t.sets} × ${t.secs >= 60 ? `${Math.floor(t.secs / 60)}:${String(t.secs % 60).padStart(2, '0')}` : `${t.secs} s`}`;
  if (t.kg) return `${t.sets} × ${t.reps} · ${fmtKg(t.kg)}`;
  return `${t.sets} × ${t.reps} reps`;
}

/** Series con el objetivo de hoy, para rellenar el formulario. */
export const targetSets = (t: Target): WorkoutSet[] => Array.from({ length: t.sets }, () => ({ reps: t.reps ?? (t.secs ? 0 : 8), kg: t.kg ?? 0, ...(t.secs ? { secs: t.secs } : {}) }));

/* ---------- apuntar ---------- */

/** Series limpias: repeticiones 0–100 (o segundos), kilos 0–600 redondeados a 0,25, como mucho 20 series. */
export function cleanSets(raw: unknown): WorkoutSet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => {
      const x = s as WorkoutSet;
      const secs = Math.round(Number(x?.secs ?? 0));
      return { reps: Math.round(Number(x?.reps ?? 0)), kg: Math.round(Number(x?.kg ?? 0) * 4) / 4, ...(secs > 0 ? { secs } : {}) };
    })
    .filter((s) => Number.isFinite(s.reps) && s.reps >= 0 && s.reps <= 100 && (s.reps > 0 || (s.secs ?? 0) > 0) && Number.isFinite(s.kg) && s.kg >= 0 && s.kg <= 600)
    .slice(0, 20);
}

export interface LogResult {
  ok: boolean;
  error?: string;
  day: string;
  saved: { exercise: string; text: string }[];
  records: { exercise: string; text: string }[];
  /** Lo que toca la próxima vez en cada ejercicio apuntado. */
  next: { exercise: string; text: string; why: string }[];
  /** Dónde se ha marcado el gym: en KROOPY, en tus hábitos locales, ya estaba, o no hay hábito de gym. */
  gym: 'kroopy' | 'local' | 'already' | 'none' | 'off';
  /** Dónde quedó guardado el entreno. */
  where: 'kroopy' | 'pc';
}

const GYM = /\b(gym|gim|gimnasio|entren\w*|pesas|workout|crossfit|fitness)\b/i;
const HOUR = 3_600_000;

async function markGym(day: string): Promise<LogResult['gym']> {
  const snap = getKroopy().snap;
  if (kroopyOn() && snap) {
    const h = snap.habits.find((x) => x.gym);
    if (!h) return 'none';
    const already = day === snap.today ? h.stats.todayDone : h.stats.week.some((d) => d.date === day && d.done);
    if (already) return 'already';
    const r = await window.kroo?.kroopy.op('habit.set', { id: h.id, date: day, done: true });
    return r?.ok ? 'kroopy' : 'none';
  }
  const h = getData().habits.find((x) => GYM.test(x.name));
  if (!h) return 'none';
  if (h.days.includes(day)) return 'already';
  update((d) => ({ ...d, habits: d.habits.map((x) => (x.id === h.id ? { ...x, days: [...x.days, day] } : x)) }));
  return 'local';
}

/** Apunta uno o varios ejercicios en un día (hoy por defecto). Se suman a la sesión de ese día si es reciente
 *  (o está en curso en el móvil); si no, es una sesión nueva. */
export async function logWorkout(entries: { exercise: string; sets: WorkoutSet[] }[], opts: { day?: string; markGym?: boolean } = {}): Promise<LogResult> {
  const today = dayKey();
  const day = opts.day && /^\d{4}-\d{2}-\d{2}$/.test(opts.day) && opts.day <= today ? opts.day : today;
  const where = gymInCloud() ? 'kroopy' : 'pc';
  const clean = entries.map((e) => ({ ...resolveExercise(String(e.exercise ?? '')), sets: cleanSets(e.sets) })).filter((e) => e.exercise && e.sets.length);
  if (!clean.length) return { ok: false, error: 'Dime el ejercicio y al menos una serie (repeticiones y kilos).', day, saved: [], records: [], next: [], gym: 'off', where };

  const before = allWorkouts();
  const now = Date.now();
  const recent = before
    .filter((w) => w.date === day && (!w.endedAt || now - w.endedAt < 3 * HOUR || now - new Date(w.updatedAt ?? 0).getTime() < 3 * HOUR))
    .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))[0];
  let w: Workout;
  if (recent) {
    const merged = recent.entries.map((x) => ({ ...x, sets: [...x.sets] }));
    for (const e of clean) {
      const i = merged.findIndex((m) => keyOf(m) === keyOf(e));
      if (i >= 0) merged[i] = { ...merged[i], sets: [...merged[i].sets, ...e.sets] };
      else merged.push(e);
    }
    w = { ...recent, entries: merged };
  } else {
    const at = day === today ? now : new Date(`${day}T19:00:00`).getTime();
    w = { id: uid(), date: day, startedAt: at, endedAt: at, entries: clean, note: '', createdAt: stamp(), updatedAt: stamp() };
  }
  const ok = await saveWorkout(w);
  if (!ok) return { ok: false, error: 'No se pudo guardar en KROOPY. Prueba otra vez en un momento.', day, saved: [], records: [], next: [], gym: 'off', where };

  // Récords: lo que este entreno supera de todo lo anterior.
  const after = [...before.filter((x) => x.id !== w.id), w];
  const old = gymRecords(before);
  const fresh = gymRecords(after).filter((r) => clean.some((e) => keyOf(e) === r.key) && !old.some((o) => o.key === r.key && o.date === r.date && fmtSet(o.set) === fmtSet(r.set)));
  const recs = fresh.filter((r) => r.date === day).map((r) => ({ exercise: r.name, text: fmtSet(r.set) }));
  const next = clean.map((e) => {
    const t = nextTarget(after, keyOf(e));
    return { exercise: e.exercise, text: targetText(t), why: t.reason };
  });

  const gym = opts.markGym === false ? 'off' : await markGym(day).catch(() => 'none' as const);
  if (recs.length) celebrateAt();
  return { ok: true, day, saved: clean.map((e) => ({ exercise: e.exercise, text: entryText(e) })), records: recs, next, gym, where };
}

/* ---------- cuerpo: peso, agua y sueño ---------- */

export async function setBody(metric: BodyMetric, value: number, date = dayKey()): Promise<boolean> {
  if (gymInCloud()) return !!(await window.kroo?.kroopy.op('body.set', { metric, value, date }))?.ok;
  const id = bodyId(metric, date);
  const v = metric === 'water' ? Math.round(value) : Math.round(value * 10) / 10;
  update((d) => {
    const rest = d.bodyLogs.filter((l) => l.id !== id);
    if (!(value > 0)) return { ...d, bodyLogs: rest };
    const prev = d.bodyLogs.find((l) => l.id === id);
    return { ...d, bodyLogs: [...rest, { id, date, metric, value: v, createdAt: prev?.createdAt ?? stamp(), updatedAt: stamp() }] };
  });
  return true;
}

export const bodyToday = (metric: BodyMetric, date = dayKey()) => allBody().find((l) => l.metric === metric && l.date === date)?.value ?? 0;

export const addWater = (ml: number, date = dayKey()) => setBody('water', Math.max(0, bodyToday('water', date) + ml), date);

/* ---------- subir lo del PC a KROOPY (una vez por cuenta) ---------- */

let uploading = false;
export async function uploadLocalGym(): Promise<void> {
  const k = getKroopy();
  const user = k.status?.userId;
  const d = getData();
  if (uploading || !kroopyOn() || !user || d.gymUploadedTo === user || (!d.workouts.length && !d.bodyLogs.length)) return;
  uploading = true;
  try {
    const r = await window.kroo?.kroopy.op('gym.import', { workouts: d.workouts, bodyLogs: d.bodyLogs });
    if (r?.ok) update((x) => ({ ...x, gymUploadedTo: user }));
  } finally {
    uploading = false;
  }
}

/* ---------- textos ---------- */

export const parseDay = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const mondayOf = (d: Date) => {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  c.setDate(c.getDate() - ((c.getDay() + 6) % 7));
  return c;
};

/** «hoy», «ayer», «el lunes» o «el 3 de marzo». */
export function dayLabel(day: string, today = dayKey()): string {
  if (day === today) return 'hoy';
  if (day === dayKey(addDays(parseDay(today), -1))) return 'ayer';
  const d = parseDay(day);
  const diff = Math.round((parseDay(today).getTime() - d.getTime()) / 86400000);
  if (diff > 0 && diff < 7) return `el ${d.toLocaleDateString('es', { weekday: 'long' })}`;
  return `el ${d.toLocaleDateString('es', { day: 'numeric', month: 'long' })}`;
}

/* ---------- para la voz de KROO ---------- */

/** Cómo va un ejercicio (con lo que toca hoy), o la semana entera con el cuerpo. */
export function stats(exercise?: string) {
  const today = dayKey();
  const ws = allWorkouts();
  if (exercise) {
    const r = resolveExercise(exercise);
    let key = keyOf(r);
    let h = exerciseHistory(ws, key);
    if (!h.length) {
      // «banca» → el ejercicio que ya has hecho que lo contiene
      const n = norm(exercise);
      const s = exerciseSummaries(ws).find((x) => norm(x.name).includes(n));
      if (s) {
        key = s.key;
        h = s.points;
      }
    }
    const t = nextTarget(ws, key);
    if (!h.length) return { ok: true, exercise: r.exercise, sessions: 0, today: { target: targetText(t), why: t.reason } };
    const first = h[0];
    const last = h[h.length - 1];
    const body = h.every((p) => p.maxKg <= 0);
    return {
      ok: true,
      exercise: exerciseSummaries(ws).find((s) => s.key === key)?.name ?? r.exercise,
      today: { target: targetText(t), why: t.reason, ...(last.date === today ? { note: 'Ya lo ha hecho hoy: esto es para la próxima vez' } : {}) },
      sessions: h.length,
      first: { day: first.date, best: fmtSet(first.best) },
      last: { day: last.date, when: dayLabel(last.date, today), best: fmtSet(last.best), sets: last.sets.map(fmtSet) },
      bestEver: fmtSet(bestSet(h.map((p) => p.best))!),
      change:
        h.length > 1
          ? body
            ? `${last.best.reps - first.best.reps >= 0 ? '+' : ''}${last.best.reps - first.best.reps} reps`
            : `${last.e1rm - first.e1rm >= 0 ? '+' : ''}${fmtKg(Math.round((last.e1rm - first.e1rm) * 10) / 10)} de 1RM estimado`
          : null,
      recent: h.slice(-5).map((p) => ({ day: p.date, sets: p.sets.map(fmtSet).join(', ') })),
    };
  }
  const wk = weekly(2);
  const sorted = [...ws].sort((a, b) => a.date.localeCompare(b.date) || (a.startedAt ?? 0) - (b.startedAt ?? 0));
  const last = sorted[sorted.length - 1];
  const weight = weightSummary(allBody());
  const g = gymSettings();
  return {
    ok: true,
    savedIn: gymInCloud() ? 'tu cuenta de KROOPY (también en el móvil)' : 'este PC',
    totalSessions: ws.length,
    lastWorkout: last ? { day: last.date, when: dayLabel(last.date, today), exercises: last.entries.filter((e) => doneSets(e.sets).length).map((e) => `${e.exercise}: ${entryText(e)}`) } : null,
    thisWeek: { sessions: wk[1].sessions, kg: Math.round(wk[1].kg), sets: wk[1].sets },
    lastWeek: { sessions: wk[0].sessions, kg: Math.round(wk[0].kg), sets: wk[0].sets },
    weeksInARow: weekStreak(ws, weekStartsOn()),
    recordsLast30Days: records(dayKey(addDays(new Date(), -30)))
      .slice(0, 8)
      .map((r) => `${r.name}: ${fmtSet(r.set)} (${dayLabel(r.date, today)})`),
    stalled: stalled(ws, today)
      .slice(0, 4)
      .map((s) => `${s.name}: ${s.weeks} semanas sin récord`),
    body: {
      weightKg: weight ? { last: weight.last, on: weight.date, change7d: weight.change7 ?? null, change30d: weight.change30 ?? null, goal: g.weightGoal ?? null } : null,
      waterTodayMl: bodyToday('water'),
      waterGoalMl: g.waterGoal,
      sleepLastNightH: bodyToday('sleep') || null,
      sleepGoalH: g.sleepGoal,
    },
    exercises: exercises()
      .slice(0, 12)
      .map((x) => x.name),
  };
}

/** Lo que pide la voz: «press banca, 3 series de 8 con 80» o series distintas una a una. */
export function entriesFromArgs(a: Record<string, unknown>): { exercise: string; sets: WorkoutSet[] }[] {
  const list = Array.isArray(a.exercises) ? (a.exercises as Record<string, unknown>[]) : [a];
  return list.map((e) => {
    let sets: WorkoutSet[] = cleanSets(e.detail);
    if (!sets.length) {
      const n = Math.max(1, Math.min(20, Math.round(Number(e.sets) || 1)));
      sets = cleanSets(Array.from({ length: n }, () => ({ reps: e.reps ?? 0, kg: e.kg ?? 0, secs: e.secs ?? 0 })));
    }
    return { exercise: String(e.exercise ?? ''), sets };
  });
}
