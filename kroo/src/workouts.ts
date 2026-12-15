// Registro de entrenos: ejercicios, series, repeticiones y kilos, y cómo progresas.
// Se guarda en este PC (KROOPY no tiene entrenos). Al apuntar uno, KROO marca también el gym
// (en KROOPY si está conectado; si no, en tus hábitos locales).
import { celebrateAt } from './celebrate';
import { getKroopy, kroopyOn } from './kroopy';
import { addDays, dayKey, getData, uid, update, type Workout, type WorkoutEntry, type WorkoutSet } from './store';

export const COMMON = [
  'Press banca',
  'Press inclinado',
  'Sentadilla',
  'Peso muerto',
  'Peso muerto rumano',
  'Press militar',
  'Dominadas',
  'Jalón al pecho',
  'Remo con barra',
  'Remo con mancuerna',
  'Hip thrust',
  'Prensa',
  'Zancadas',
  'Curl de bíceps',
  'Extensión de tríceps',
  'Fondos',
  'Elevaciones laterales',
];

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** 1RM estimado (fórmula de Epley). Con una repetición es el propio peso. */
export const e1rm = (s: WorkoutSet) => (s.kg <= 0 ? 0 : s.reps <= 1 ? s.kg : s.kg * (1 + s.reps / 30));
export const volumeOf = (sets: WorkoutSet[]) => sets.reduce((a, s) => a + s.reps * Math.max(0, s.kg), 0);

const nf1 = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('es', { maximumFractionDigits: 0 });
export const fmtNum = (n: number) => nf1.format(n);
export const fmtKg = (n: number) => `${nf1.format(n)} kg`;
/** Kilos totales: «12.400 kg» y, desde 100 000, en toneladas («124 t»). */
export const fmtBigKg = (n: number) => (n >= 100000 ? `${nf0.format(n / 1000)} t` : `${nf0.format(n)} kg`);
export const fmtSet = (s: WorkoutSet) => (s.kg > 0 ? `${s.reps} × ${nf1.format(s.kg)} kg` : `${s.reps} reps`);

/** «3 × 8 · 80 kg» si todas las series son iguales; si no, «8 × 80, 6 × 85 kg». */
export function entryText(e: WorkoutEntry): string {
  const s = e.sets;
  if (!s.length) return '';
  if (s.length === 1) return fmtSet(s[0]);
  const same = s.every((x) => x.reps === s[0].reps && x.kg === s[0].kg);
  if (same) return s[0].kg > 0 ? `${s.length} × ${s[0].reps} · ${fmtKg(s[0].kg)}` : `${s.length} × ${s[0].reps} reps`;
  const allBody = s.every((x) => x.kg <= 0);
  if (allBody) return `${s.map((x) => x.reps).join(', ')} reps`;
  return s.map((x) => (x.kg > 0 ? `${x.reps} × ${nf1.format(x.kg)}` : `${x.reps} × peso corporal`)).join(', ') + ' kg';
}

/** Mejor serie de una lista: la de más 1RM estimado (o más repeticiones si es con tu peso). */
export function bestSet(sets: WorkoutSet[]): WorkoutSet | null {
  let best: WorkoutSet | null = null;
  for (const s of sets) {
    if (!best) best = s;
    else if (s.kg > 0 || best.kg > 0) {
      if (e1rm(s) > e1rm(best)) best = s;
    } else if (s.reps > best.reps) best = s;
  }
  return best;
}

/** Nombre estable de un ejercicio: si ya lo has hecho, como lo escribiste la primera vez. */
export function canonical(name: string): string {
  const n = norm(name);
  for (const w of getData().workouts) for (const e of w.entries) if (norm(e.exercise) === n) return e.exercise;
  const c = COMMON.find((x) => norm(x) === n);
  if (c) return c;
  const t = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Busca un ejercicio que ya hayas hecho por parte del nombre («banca» → «Press banca»). */
export function findExercise(q: string): string | null {
  const n = norm(q);
  if (!n) return null;
  const all = exercises().map((x) => x.name);
  return all.find((x) => norm(x) === n) ?? all.find((x) => norm(x).includes(n) || n.includes(norm(x))) ?? null;
}

const sortedWorkouts = (): Workout[] => [...getData().workouts].sort((a, b) => (a.day === b.day ? a.at - b.at : a.day < b.day ? -1 : 1));

/** Los ejercicios que has hecho, el más reciente primero. */
export function exercises(): { name: string; sessions: number; last: string; bodyweight: boolean }[] {
  const map = new Map<string, { name: string; sessions: number; last: string; bodyweight: boolean }>();
  for (const w of sortedWorkouts())
    for (const e of w.entries) {
      const k = norm(e.exercise);
      const cur = map.get(k) ?? { name: e.exercise, sessions: 0, last: w.day, bodyweight: true };
      cur.sessions++;
      cur.last = w.day;
      if (e.sets.some((s) => s.kg > 0)) cur.bodyweight = false;
      map.set(k, cur);
    }
  return [...map.values()].sort((a, b) => (a.last === b.last ? b.sessions - a.sessions : a.last < b.last ? 1 : -1));
}

export interface ExercisePoint {
  day: string;
  best: WorkoutSet;
  e1rm: number;
  maxKg: number;
  maxReps: number;
  volume: number;
  sets: number;
}

/** El historial de un ejercicio, un punto por día, del más antiguo al más nuevo. */
export function history(exercise: string): ExercisePoint[] {
  const n = norm(exercise);
  const out: ExercisePoint[] = [];
  for (const w of sortedWorkouts()) {
    const sets = w.entries.filter((e) => norm(e.exercise) === n).flatMap((e) => e.sets);
    if (!sets.length) continue;
    const best = bestSet(sets)!;
    out.push({
      day: w.day,
      best,
      e1rm: Math.round(e1rm(best) * 10) / 10,
      maxKg: Math.max(...sets.map((s) => s.kg)),
      maxReps: Math.max(...sets.map((s) => s.reps)),
      volume: volumeOf(sets),
      sets: sets.length,
    });
  }
  return out;
}

export const mondayOf = (d: Date) => {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  c.setDate(c.getDate() - ((c.getDay() + 6) % 7));
  return c;
};

export const parseDay = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Kilos movidos (repeticiones × kilos) y días entrenados por semana, de lunes a domingo. */
export function weekly(weeks = 12, now = new Date()): { week: string; label: string; kg: number; sessions: number; sets: number }[] {
  const start = mondayOf(now);
  const rows = Array.from({ length: weeks }, (_, i) => {
    const mon = addDays(start, -7 * (weeks - 1 - i));
    return { week: dayKey(mon), label: mon.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', ''), kg: 0, sessions: 0, sets: 0 };
  });
  const idx = new Map(rows.map((r, i) => [r.week, i]));
  for (const w of getData().workouts) {
    const i = idx.get(dayKey(mondayOf(parseDay(w.day))));
    if (i === undefined) continue;
    rows[i].sessions++;
    for (const e of w.entries) {
      rows[i].kg += volumeOf(e.sets);
      rows[i].sets += e.sets.length;
    }
  }
  return rows;
}

/** Récords: días en los que superaste tu mejor marca anterior de un ejercicio. */
export function records(sinceDay?: string): { day: string; exercise: string; set: WorkoutSet }[] {
  const out: { day: string; exercise: string; set: WorkoutSet }[] = [];
  for (const ex of exercises()) {
    let prev = 0;
    for (const p of history(ex.name)) {
      const score = ex.bodyweight ? p.maxReps : p.e1rm;
      if (prev > 0 && score > prev && (!sinceDay || p.day >= sinceDay)) out.push({ day: p.day, exercise: ex.name, set: p.best });
      prev = Math.max(prev, score);
    }
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : -1));
}

/** Series limpias: repeticiones 1–100, kilos 0–600 redondeados a 0,25, como mucho 20 series. */
export function cleanSets(raw: unknown): WorkoutSet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => ({ reps: Math.round(Number((s as WorkoutSet)?.reps)), kg: Math.round(Number((s as WorkoutSet)?.kg ?? 0) * 4) / 4 }))
    .filter((s) => Number.isFinite(s.reps) && s.reps >= 1 && s.reps <= 100 && Number.isFinite(s.kg) && s.kg >= 0 && s.kg <= 600)
    .slice(0, 20);
}

export interface LogResult {
  ok: boolean;
  error?: string;
  day: string;
  saved: { exercise: string; text: string }[];
  records: { exercise: string; text: string }[];
  /** Dónde se ha marcado el gym: en KROOPY, en tus hábitos locales, ya estaba, o no hay hábito de gym. */
  gym: 'kroopy' | 'local' | 'already' | 'none' | 'off';
}

const GYM = /\b(gym|gim|gimnasio|entren\w*|pesas|workout|crossfit|fitness)\b/i;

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

/** Apunta uno o varios ejercicios en un día (hoy por defecto). Lo del mismo día se suma al entreno de ese día. */
export async function logWorkout(entries: { exercise: string; sets: WorkoutSet[] }[], opts: { day?: string; markGym?: boolean } = {}): Promise<LogResult> {
  const today = dayKey();
  const day = opts.day && /^\d{4}-\d{2}-\d{2}$/.test(opts.day) && opts.day <= today ? opts.day : today;
  const clean = entries
    .map((e) => ({ exercise: canonical(String(e.exercise ?? '')), sets: cleanSets(e.sets) }))
    .filter((e) => e.exercise && e.sets.length);
  if (!clean.length) return { ok: false, error: 'Dime el ejercicio y al menos una serie (repeticiones y kilos).', day, saved: [], records: [], gym: 'off' };

  // Récords: se comparan con lo que había antes de este entreno (de días anteriores o del mismo día).
  const recs: LogResult['records'] = [];
  for (const e of clean) {
    const past = history(e.exercise);
    if (!past.length) continue;
    const bodyweight = e.sets.every((s) => s.kg <= 0) && past.every((p) => p.maxKg <= 0);
    const prev = Math.max(...past.map((p) => (bodyweight ? p.maxReps : p.e1rm)));
    const best = bestSet(e.sets)!;
    const score = bodyweight ? best.reps : e1rm(best);
    if (prev > 0 && score > prev + 0.01) recs.push({ exercise: e.exercise, text: fmtSet(best) });
  }

  update((d) => {
    const existing = d.workouts.find((w) => w.day === day);
    if (!existing) return { ...d, workouts: [...d.workouts, { id: uid(), day, at: Date.now(), entries: clean }] };
    const merged = existing.entries.map((x) => ({ ...x, sets: [...x.sets] }));
    for (const e of clean) {
      const same = merged.find((x) => norm(x.exercise) === norm(e.exercise));
      if (same) same.sets.push(...e.sets);
      else merged.push(e);
    }
    return { ...d, workouts: d.workouts.map((w) => (w.id === existing.id ? { ...w, at: Date.now(), entries: merged } : w)) };
  });

  const gym = opts.markGym === false ? 'off' : await markGym(day).catch(() => 'none' as const);
  if (recs.length) celebrateAt();
  return { ok: true, day, saved: clean.map((e) => ({ exercise: e.exercise, text: entryText(e) })), records: recs, gym };
}

export function removeEntry(workoutId: string, index: number) {
  update((d) => ({
    ...d,
    workouts: d.workouts
      .map((w) => (w.id === workoutId ? { ...w, entries: w.entries.filter((_, i) => i !== index) } : w))
      .filter((w) => w.entries.length > 0),
  }));
}

export function removeWorkout(id: string) {
  update((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
}

/** «hoy», «ayer», «el lunes» o «el 3 de marzo». */
export function dayLabel(day: string, today = dayKey()): string {
  if (day === today) return 'hoy';
  if (day === dayKey(addDays(parseDay(today), -1))) return 'ayer';
  const d = parseDay(day);
  const diff = Math.round((parseDay(today).getTime() - d.getTime()) / 86400000);
  if (diff > 0 && diff < 7) return `el ${d.toLocaleDateString('es', { weekday: 'long' })}`;
  return `el ${d.toLocaleDateString('es', { day: 'numeric', month: 'long' })}`;
}

/** Resumen para la voz de KROO: cómo va un ejercicio, o la semana entera. */
export function stats(exercise?: string) {
  const today = dayKey();
  if (exercise) {
    const name = findExercise(exercise);
    if (!name) return { ok: false, error: `No tienes entrenos de «${exercise}».`, exercises: exercises().slice(0, 12).map((x) => x.name) };
    const h = history(name);
    const first = h[0];
    const last = h[h.length - 1];
    const body = h.every((p) => p.maxKg <= 0);
    const bestEver = body ? Math.max(...h.map((p) => p.maxReps)) : Math.max(...h.map((p) => p.e1rm));
    const top = h.reduce((a, p) => (p.maxKg > a.maxKg ? p : a), h[0]);
    return {
      ok: true,
      exercise: name,
      sessions: h.length,
      first: { day: first.day, best: fmtSet(first.best) },
      last: { day: last.day, when: dayLabel(last.day, today), best: fmtSet(last.best), sets: last.sets },
      heaviest: body ? null : { kg: top.maxKg, day: top.day },
      bestEver: body ? `${bestEver} repeticiones seguidas` : `1RM estimado ${fmtKg(bestEver)}`,
      change: h.length > 1 ? (body ? `${last.maxReps - first.maxReps >= 0 ? '+' : ''}${last.maxReps - first.maxReps} reps` : `${last.e1rm - first.e1rm >= 0 ? '+' : ''}${fmtKg(last.e1rm - first.e1rm)} de 1RM estimado`) : null,
      recent: h.slice(-5).map((p) => ({ day: p.day, best: fmtSet(p.best), sets: p.sets })),
    };
  }
  const wk = weekly(2);
  const all = sortedWorkouts();
  const last = all[all.length - 1];
  return {
    ok: true,
    totalWorkouts: all.length,
    lastWorkout: last ? { day: last.day, when: dayLabel(last.day, today), exercises: last.entries.map((e) => `${e.exercise}: ${entryText(e)}`) } : null,
    thisWeek: { days: wk[1].sessions, kg: Math.round(wk[1].kg), sets: wk[1].sets },
    lastWeek: { days: wk[0].sessions, kg: Math.round(wk[0].kg), sets: wk[0].sets },
    recordsLast30Days: records(dayKey(addDays(new Date(), -30))).slice(0, 8).map((r) => `${r.exercise}: ${fmtSet(r.set)} (${dayLabel(r.day, today)})`),
    exercises: exercises().slice(0, 12).map((x) => x.name),
  };
}

/** Lo que pide la voz: «press banca, 3 series de 8 con 80» o series distintas una a una. */
export function entriesFromArgs(a: Record<string, unknown>): { exercise: string; sets: WorkoutSet[] }[] {
  const list = Array.isArray(a.exercises) ? (a.exercises as Record<string, unknown>[]) : [a];
  return list.map((e) => {
    let sets: WorkoutSet[] = cleanSets(e.detail);
    if (!sets.length) {
      const n = Math.max(1, Math.min(20, Math.round(Number(e.sets) || 1)));
      sets = cleanSets(Array.from({ length: n }, () => ({ reps: e.reps, kg: e.kg ?? 0 })));
    }
    return { exercise: String(e.exercise ?? ''), sets };
  });
}
