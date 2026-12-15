// Revisión semanal: cómo ha ido la semana (tareas, gym, entrenos, contenido, tiempo creando y objetivos)
// y qué viene la siguiente. Semanas de lunes a domingo. Usa KROOPY si está conectado y, si no, tus datos locales.
import { gcalBetween } from './gcal';
import { getKroopy, kroopyOn } from './kroopy';
import { addDays, dayKey, getData } from './store';
import { doneSets, volumeOf } from './gym';
import { allWorkouts, fmtBigKg, fmtSet, mondayOf, parseDay, records } from './workouts';

export type Which = 'this' | 'last';

/** El lunes y el martes se repasa la semana que acaba de terminar; el resto de días, la que está en curso. */
export const defaultWeek = (now = new Date()): Which => (now.getDay() === 1 || now.getDay() === 2 ? 'last' : 'this');

export function weekBounds(which: Which, now = new Date()) {
  const mon = addDays(mondayOf(now), which === 'last' ? -7 : 0);
  const sun = addDays(mon, 6);
  return { start: dayKey(mon), end: dayKey(sun), mon, sun };
}

const MONTH = (d: Date) => d.toLocaleDateString('es', { month: 'short' }).replace('.', '');
export function rangeLabel(mon: Date, sun: Date) {
  return mon.getMonth() === sun.getMonth() ? `${mon.getDate()}–${sun.getDate()} ${MONTH(sun)}` : `${mon.getDate()} ${MONTH(mon)} – ${sun.getDate()} ${MONTH(sun)}`;
}

const isoDay = (iso?: string) => (iso ? dayKey(new Date(iso)) : undefined);
const within = (d: string | undefined, a: string, b: string) => !!d && d >= a && d <= b;
/** Lo que tienes en Google Calendar esa semana (un evento de varios días cuenta el primer día que cae dentro). */
const calNext = (a: string, b: string): NextItem[] =>
  gcalBetween(a, b).map((e) => ({ date: e.date < a ? a : e.date, kind: 'google', title: e.title || 'Sin título', time: e.startTime }));
const GYM = /\b(gym|gim|gimnasio|entren\w*|pesas|workout|crossfit|fitness)\b/i;

function planned(h: KroopyHabit): number {
  if (h.frequency === 'daily') return 7;
  if (h.frequency === 'weekdays') return 5;
  if (h.frequency === 'custom') return h.days.length || 7;
  return Math.max(1, h.target || 1);
}

export type NextItem = { date: string; kind: 'grabar' | 'editar' | 'publicar' | 'evento' | 'google' | 'tarea'; title: string; time?: string };

export interface Review {
  which: Which;
  start: string;
  end: string;
  label: string;
  /** ¿La semana aún no ha terminado? */
  live: boolean;
  source: 'kroopy' | 'local';
  tasks: { done: string[]; open: number; overdue: { title: string; due: string }[] };
  gym: { name: string; done: number; planned: number; streak: number } | null;
  habits: { name: string; done: number; planned: number }[];
  workouts: { days: number; kg: number; sets: number; records: { exercise: string; text: string }[] };
  content: { published: { title: string; date: string }[]; moved: string[]; ideas: number };
  minutes: number;
  goals: { title: string; pct: number }[];
  next: { start: string; end: string; items: NextItem[]; gymPlanned: number };
}

export function buildReview(which: Which, now = new Date()): Review {
  const { start, end, mon, sun } = weekBounds(which, now);
  const today = dayKey(now);
  const nStart = dayKey(addDays(sun, 1));
  const nEnd = dayKey(addDays(sun, 7));
  /** Atrasadas: tenían fecha antes de hoy (o antes de que acabara la semana repasada). */
  const cutoff = today < nStart ? today : nStart;
  const d = getData();
  const snap = kroopyOn() ? getKroopy().snap : null;

  // Entrenos (en KROOPY si está conectado; si no, en este PC).
  const ws = allWorkouts().filter((w) => within(w.date, start, end) && w.entries.some((e) => doneSets(e.sets).length));
  const workouts = {
    days: new Set(ws.map((w) => w.date)).size,
    kg: Math.round(ws.reduce((a, w) => a + w.entries.reduce((b, e) => b + volumeOf(e.sets), 0), 0)),
    sets: ws.reduce((a, w) => a + w.entries.reduce((b, e) => b + doneSets(e.sets).length, 0), 0),
    records: records(start)
      .filter((r) => r.date <= end)
      .map((r) => ({ exercise: r.name, text: fmtSet(r.set) })),
  };

  if (snap) {
    const gymH = snap.habits.find((h) => h.gym);
    const daysIn = (h: KroopyHabit) => h.recent.filter((x) => within(x, start, end)).length;
    const nextItems: NextItem[] = [];
    for (const p of snap.projects) {
      if (p.stage === 'published') continue;
      if (within(p.recordDate, nStart, nEnd)) nextItems.push({ date: p.recordDate!, kind: 'grabar', title: p.title });
      if (within(p.editDate, nStart, nEnd)) nextItems.push({ date: p.editDate!, kind: 'editar', title: p.title });
      if (within(p.publishDate, nStart, nEnd)) nextItems.push({ date: p.publishDate!, kind: 'publicar', title: p.title, time: p.publishTime });
    }
    for (const e of snap.events) if (within(e.date, nStart, nEnd)) nextItems.push({ date: e.date, kind: 'evento', title: e.title, time: e.startTime });
    nextItems.push(...calNext(nStart, nEnd));
    for (const t of snap.tasks) if (t.status !== 'done' && within(t.dueDate, nStart, nEnd)) nextItems.push({ date: t.dueDate!, kind: 'tarea', title: t.title, time: t.dueTime });
    nextItems.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
    return {
      which,
      start,
      end,
      label: rangeLabel(mon, sun),
      live: today <= end,
      source: 'kroopy',
      tasks: {
        done: snap.tasks.filter((t) => t.status === 'done' && within(isoDay(t.completedAt), start, end)).map((t) => t.title),
        open: snap.tasks.filter((t) => t.status !== 'done').length,
        overdue: snap.tasks
          .filter((t) => t.status !== 'done' && !!t.dueDate && t.dueDate < cutoff)
          .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
          .map((t) => ({ title: t.title, due: t.dueDate! })),
      },
      gym: gymH ? { name: gymH.name, done: daysIn(gymH), planned: planned(gymH), streak: gymH.stats.streak } : null,
      habits: snap.habits.filter((h) => !h.gym).map((h) => ({ name: h.name, done: daysIn(h), planned: planned(h) })),
      workouts,
      content: {
        published: snap.projects
          .filter((p) => p.stage === 'published' && within(isoDay(p.publishedAt) ?? p.publishDate, start, end))
          .map((p) => ({ title: p.title, date: isoDay(p.publishedAt) ?? p.publishDate ?? start })),
        moved: snap.projects.filter((p) => p.stage !== 'published' && within(isoDay(p.updatedAt), start, end)).map((p) => p.title),
        ideas: snap.ideas.filter((i) => within(isoDay(i.createdAt), start, end)).length,
      },
      minutes: Object.entries(snap.minutesByDay ?? {})
        .filter(([k]) => within(k, start, end))
        .reduce((a, [, v]) => a + v, 0),
      goals: snap.goals.map((g) => ({ title: g.title, pct: Math.round(g.pct) })),
      next: { start: nStart, end: nEnd, items: nextItems.slice(0, 12), gymPlanned: gymH ? planned(gymH) : 0 },
    };
  }

  // Sin KROOPY: tareas, hábitos y enfoque de este PC.
  const gymL = d.habits.find((h) => GYM.test(h.name));
  const countIn = (days: string[]) => days.filter((x) => within(x, start, end)).length;
  return {
    which,
    start,
    end,
    label: rangeLabel(mon, sun),
    live: today <= end,
    source: 'local',
    tasks: {
      done: d.tasks.filter((t) => t.done && t.doneAt && within(dayKey(new Date(t.doneAt)), start, end)).map((t) => t.title),
      open: d.tasks.filter((t) => !t.done).length,
      overdue: d.tasks.filter((t) => !t.done && !!t.due && t.due < cutoff).map((t) => ({ title: t.title, due: t.due! })),
    },
    gym: gymL ? { name: gymL.name, done: countIn(gymL.days), planned: 0, streak: 0 } : null,
    habits: d.habits.filter((h) => h !== gymL).map((h) => ({ name: `${h.emoji} ${h.name}`, done: countIn(h.days), planned: 7 })),
    workouts,
    content: { published: [], moved: [], ideas: 0 },
    minutes: d.sessions.filter((s) => within(s.day, start, end)).reduce((a, s) => a + s.minutes, 0),
    goals: [],
    next: {
      start: nStart,
      end: nEnd,
      items: d.tasks
        .filter((t) => !t.done && within(t.due, nStart, nEnd))
        .map((t): NextItem => ({ date: t.due!, kind: 'tarea', title: t.title }))
        .concat(calNext(nStart, nEnd))
        .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
        .slice(0, 12),
      gymPlanned: 0,
    },
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dow = (k: string) => parseDay(k).toLocaleDateString('es', { weekday: 'long' });
export const listEs = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** La revisión en dos o tres frases (para la isla, la voz y la notificación). */
export function reviewText(r: Review): string {
  const parts: string[] = [];
  parts.push(plural(r.tasks.done.length, 'tarea hecha', 'tareas hechas'));
  if (r.gym) parts.push(r.gym.planned ? `gym ${r.gym.done} de ${r.gym.planned} días` : `gym ${plural(r.gym.done, 'día', 'días')}`);
  else if (r.workouts.days) parts.push(`${plural(r.workouts.days, 'día', 'días')} de entreno`);
  if (r.content.published.length) parts.push(plural(r.content.published.length, 'vídeo publicado', 'vídeos publicados'));
  if (r.minutes) parts.push(`${r.minutes} minutos creando`);
  let s = `${r.live ? 'Esta semana llevas' : 'La semana pasada:'} ${listEs(parts)}.`;
  if (r.workouts.records.length) s += ` Récord en ${listEs([...new Set(r.workouts.records.map((x) => x.exercise.toLowerCase()))].slice(0, 2))}.`;
  if (r.workouts.kg) s += ` Has movido ${fmtBigKg(r.workouts.kg)}.`;
  const key = r.next.items.filter((i) => i.kind === 'grabar' || i.kind === 'publicar').slice(0, 2);
  if (key.length) s += ` La que viene: ${listEs(key.map((i) => `${i.kind} «${i.title}» el ${dow(i.date)}`))}.`;
  if (r.tasks.overdue.length) s += ` Te ${r.tasks.overdue.length === 1 ? 'queda 1 tarea atrasada' : `quedan ${r.tasks.overdue.length} tareas atrasadas`}.`;
  return s;
}

/** Datos compactos para el cerebro (herramienta weekly_review). */
export function reviewForAI(which: Which) {
  const r = buildReview(which);
  const note = getData().reviews[r.start];
  return {
    week: r.label,
    finished: !r.live,
    source: r.source,
    tasksDone: r.tasks.done.length,
    tasksDoneSample: r.tasks.done.slice(0, 8),
    overdue: r.tasks.overdue.slice(0, 6),
    gym: r.gym,
    otherHabits: r.habits,
    workouts: r.workouts,
    content: { published: r.content.published.map((p) => p.title), inProgress: r.content.moved.slice(0, 8), newIdeas: r.content.ideas },
    minutesCreating: r.minutes,
    goals: r.goals,
    nextWeek: r.next.items.map((i) => ({ ...i, day: dow(i.date) })),
    myReflection: note && (note.good || note.improve || note.focus) ? { good: note.good, improve: note.improve, focus: note.focus } : null,
    summary: reviewText(r),
  };
}
