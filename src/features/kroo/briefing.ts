/* What KROO tells you without asking the AI (instant and free):
   • the morning summary — today's tasks, calendar, content, gym and habits;
   • the day summary — what you did today («end of the day»);
   • «Your week» — last week against the one before, and what's coming next week. */
import { addDays, differenceInCalendarDays, startOfDay } from 'date-fns';
import { doneSets, fmtBigKg, records, volumeOf } from '@/lib/gym';
import { gcalBetween } from '@/lib/gcal';
import { $t, LANG } from '@/lib/i18n';
import { goalValue, habitScheduledOn } from '@/lib/metrics';
import { snapshot, useStore } from '@/lib/store';
import type { Habit } from '@/lib/types';
import { fmtMinutes, parseDate, toDateStr } from '@/lib/utils';

type S = ReturnType<typeof useStore.getState>;
const GYM = /\b(gym|gim|gimnasio|gin[aá]sio|academia|entren\w*|treino|workout|pesas|crossfit|fitness)\b/i;
const who = (s: S) => s.settings.profile.name.split(' ')[0] || '';
const dayOf = (iso?: string) => (iso ? (iso.length === 10 ? iso : toDateStr(new Date(iso))) : undefined);
const within = (d: string | undefined, a: string, b: string) => !!d && d >= a && d <= b;
const quote = (t: string) => (LANG === 'en' ? `“${t}”` : `«${t}»`);
const and = () => (LANG === 'es' ? ' y ' : LANG === 'pt-BR' ? ' e ' : ' and ');
export const listOf = (xs: string[], max = 3) => {
  const shown = xs.slice(0, max);
  const more = xs.length - shown.length;
  if (more > 0) shown.push($t('{n} more', { n: more }));
  return shown.length <= 1 ? (shown[0] ?? '') : `${shown.slice(0, -1).join(', ')}${and()}${shown[shown.length - 1]}`;
};
/** «1 task» / «3 tasks» (each form is its own string, so every language gets it right). */
const tn = (n: number, one: string, many: string, vars: Record<string, string | number> = {}) => $t(n === 1 ? one : many, { n, ...vars });
const weekday = (ds: string) => parseDate(ds)?.toLocaleDateString(LANG, { weekday: 'long' }) ?? ds;

function greeting(h: number) {
  if (h < 6) return $t('Good night');
  if (h < 13) return $t('Good morning');
  if (h < 20) return $t('Good afternoon');
  return $t('Good evening');
}

/** The morning summary, two to six short sentences. */
export function briefingText(now = new Date()): string {
  const s = useStore.getState();
  const today = toDateStr(now);
  const name = who(s);
  const parts: string[] = [name ? `${greeting(now.getHours())}, ${name}.` : `${greeting(now.getHours())}.`];

  const open = s.tasks.filter((t) => t.status !== 'done');
  const forToday = open.filter((t) => t.dueDate === today || t.myDay === today);
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today);
  if (forToday.length) parts.push(tn(forToday.length, 'Today you have one task: {list}.', 'Today you have {n} tasks: {list}.', { list: listOf(forToday.map((t) => quote(t.title)), 2) }));
  else parts.push($t('No tasks dated today.'));
  if (overdue.length) parts.push($t('Heads up: {n} overdue.', { n: overdue.length }));

  const ev = [
    ...s.events.filter((e) => e.date === today).map((e) => ({ title: e.title, time: e.startTime })),
    ...gcalBetween(today, today).map((e) => ({ title: e.title, time: e.allDay ? undefined : e.startTime })),
  ].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  if (ev.length) parts.push($t('In your calendar: {list}.', { list: listOf(ev.map((e) => (e.time ? `${e.time} ${e.title}` : e.title)), 3) }));

  const live = s.projects.filter((p) => p.stage !== 'published');
  const rec = live.filter((p) => p.recordDate === today).map((p) => quote(p.title));
  const edit = live.filter((p) => p.editDate === today).map((p) => quote(p.title));
  const pub = live.filter((p) => p.publishDate === today).map((p) => quote(p.title) + (p.publishTime ? ` (${p.publishTime})` : ''));
  const content = [rec.length ? $t('you record {list}', { list: listOf(rec, 2) }) : '', edit.length ? $t('you edit {list}', { list: listOf(edit, 2) }) : '', pub.length ? $t('you publish {list}', { list: listOf(pub, 2) }) : ''].filter(Boolean);
  if (content.length) parts.push($t('Content today: {list}.', { list: content.join(', ') }));
  else {
    const next = live.filter((p) => p.publishDate && p.publishDate > today).sort((a, b) => a.publishDate!.localeCompare(b.publishDate!))[0];
    if (next) parts.push($t('Your next video is {t}, on {day}.', { t: quote(next.title), day: weekday(next.publishDate!) }));
  }

  const habits = s.habits.filter((h) => !h.archived && habitScheduledOn(h, now) && !s.habitLogs.some((l) => l.habitId === h.id && l.date === today));
  const gym = habits.find((h) => GYM.test(h.name));
  const trained = s.workouts.some((w) => w.date === today && w.entries.some((e) => doneSets(e.sets).length));
  if (gym && !trained) parts.push(gym.reminderTime ? $t('Gym is on today, at {time}.', { time: gym.reminderTime }) : $t('Gym is on today.'));
  const others = habits.filter((h) => h !== gym);
  if (others.length) parts.push($t('Habits left: {list}.', { list: listOf(others.map((h) => h.name), 3) }));
  const inbox = s.ideas.filter((i) => i.status === 'inbox').length;
  if (inbox >= 5) parts.push($t('And {n} ideas waiting in your inbox.', { n: inbox }));
  if (parts.length === 2 && !forToday.length) parts.push($t('Clear schedule. What do you want to get done today?'));
  return parts.join(' ');
}

/** What you did today, in one or two sentences. */
export function daySummary(now = new Date()): string {
  const s = useStore.getState();
  const today = toDateStr(now);
  const done = s.tasks.filter((t) => t.status === 'done' && dayOf(t.completedAt) === today).length;
  const minutes = s.timeLogs.filter((l) => l.date === today).reduce((a, l) => a + l.minutes, 0);
  const gym = s.workouts.some((w) => w.date === today && w.entries.some((e) => doneSets(e.sets).length));
  const habits = s.habitLogs.filter((l) => l.date === today).length;
  const parts = [done ? tn(done, '1 task done', '{n} tasks done') : '', minutes ? $t('{m} creating', { m: fmtMinutes(minutes) }) : '', gym ? $t('workout done') : '', habits ? tn(habits, '1 habit ticked', '{n} habits ticked') : ''].filter(Boolean);
  if (!parts.length) return $t('I didn’t see tasks done or time logged today. Tomorrow’s another day.');
  const name = who(s);
  return `${$t('Today: {list}.', { list: listOf(parts, 4) })} ${name ? $t('Good work, {name}.', { name }) : $t('Good work.')}`;
}

/* ═══════════ «Your week» ═══════════ */
export type NextKind = 'record' | 'edit' | 'publish' | 'event' | 'google' | 'task';
export interface NextItem {
  date: string;
  kind: NextKind;
  title: string;
  time?: string;
}
export interface WeekNumbers {
  tasks: number;
  gymDays: number;
  sets: number;
  kg: number;
  published: number;
  minutes: number;
  ideas: number;
  habits: number;
}
export interface Review {
  /** Monday (or the week's first day) of the week reviewed */
  start: string;
  end: string;
  label: string;
  live: boolean;
  now: WeekNumbers;
  before: WeekNumbers;
  doneTitles: string[];
  publishedTitles: string[];
  records: { exercise: string; text: string }[];
  overdue: { title: string; due: string }[];
  habits: { name: string; done: number; planned: number }[];
  goals: { title: string; pct: number }[];
  next: { start: string; end: string; items: NextItem[] };
}

/** The week to review: Sunday from the afternoon, and Monday, look at the week that's ending/just ended. */
export function reviewWeekStart(now = new Date()): Date {
  const ws = useStore.getState().settings.weekStartsOn;
  const d = startOfDay(now);
  const offset = (d.getDay() - ws + 7) % 7;
  const start = addDays(d, -offset);
  // On the first day of the week (and before 12:00 on the second), the week that just ended.
  if (offset === 0 || (offset === 1 && now.getHours() < 12)) return addDays(start, -7);
  return start;
}

function planned(h: Habit) {
  if (h.frequency === 'weekly') return Math.max(1, h.target || 1);
  if (h.frequency === 'custom') return h.days.length || 7;
  if (h.frequency === 'weekdays') return 5;
  return 7;
}

function numbers(s: S, a: string, b: string): WeekNumbers {
  const ws = s.workouts.filter((w) => within(w.date, a, b) && w.entries.some((e) => doneSets(e.sets).length));
  return {
    tasks: s.tasks.filter((t) => t.status === 'done' && within(dayOf(t.completedAt), a, b)).length,
    gymDays: new Set(ws.map((w) => w.date)).size,
    sets: ws.reduce((x, w) => x + w.entries.reduce((y, e) => y + doneSets(e.sets).length, 0), 0),
    kg: Math.round(ws.reduce((x, w) => x + w.entries.reduce((y, e) => y + volumeOf(e.sets), 0), 0)),
    published: s.projects.filter((p) => p.stage === 'published' && within(dayOf(p.publishedAt) ?? p.publishDate, a, b)).length,
    minutes: s.timeLogs.filter((l) => within(l.date, a, b)).reduce((x, l) => x + l.minutes, 0),
    ideas: s.ideas.filter((i) => within(dayOf(i.createdAt), a, b)).length,
    habits: s.habitLogs.filter((l) => within(l.date, a, b)).length,
  };
}

export function buildReview(startDate = reviewWeekStart(), now = new Date()): Review {
  const s = useStore.getState();
  const start = toDateStr(startDate);
  const endD = addDays(startDate, 6);
  const end = toDateStr(endD);
  const prevA = toDateStr(addDays(startDate, -7));
  const prevB = toDateStr(addDays(startDate, -1));
  const nStart = toDateStr(addDays(startDate, 7));
  const nEnd = toDateStr(addDays(startDate, 13));
  const today = toDateStr(now);
  const cutoff = today < nStart ? today : nStart;

  const next: NextItem[] = [];
  for (const p of s.projects) {
    if (p.stage === 'published') continue;
    if (within(p.recordDate, nStart, nEnd)) next.push({ date: p.recordDate!, kind: 'record', title: p.title });
    if (within(p.editDate, nStart, nEnd)) next.push({ date: p.editDate!, kind: 'edit', title: p.title });
    if (within(p.publishDate, nStart, nEnd)) next.push({ date: p.publishDate!, kind: 'publish', title: p.title, time: p.publishTime });
  }
  for (const e of s.events) if (within(e.date, nStart, nEnd)) next.push({ date: e.date, kind: 'event', title: e.title, time: e.startTime });
  for (const e of gcalBetween(nStart, nEnd)) next.push({ date: e.date < nStart ? nStart : e.date, kind: 'google', title: e.title, time: e.allDay ? undefined : e.startTime });
  for (const t of s.tasks) if (t.status !== 'done' && within(t.dueDate, nStart, nEnd)) next.push({ date: t.dueDate!, kind: 'task', title: t.title, time: t.dueTime });
  next.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));

  const db = snapshot();
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(LANG, o);
  const label = startDate.getMonth() === endD.getMonth() ? `${startDate.getDate()}–${endD.getDate()} ${fmt(endD, { month: 'short' })}` : `${fmt(startDate, { day: 'numeric', month: 'short' })} – ${fmt(endD, { day: 'numeric', month: 'short' })}`;

  return {
    start,
    end,
    label: label.replace('.', ''),
    live: today <= end,
    now: numbers(s, start, end),
    before: numbers(s, prevA, prevB),
    doneTitles: s.tasks.filter((t) => t.status === 'done' && within(dayOf(t.completedAt), start, end)).map((t) => t.title),
    publishedTitles: s.projects.filter((p) => p.stage === 'published' && within(dayOf(p.publishedAt) ?? p.publishDate, start, end)).map((p) => p.title),
    records: records(s.workouts, start)
      .filter((r) => r.date <= end)
      .map((r) => ({ exercise: r.name, text: `${r.set.reps} × ${r.set.kg} kg` })),
    overdue: s.tasks
      .filter((t) => t.status !== 'done' && !!t.dueDate && t.dueDate < cutoff)
      .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
      .map((t) => ({ title: t.title, due: t.dueDate! })),
    habits: s.habits
      .filter((h) => !h.archived && differenceInCalendarDays(endD, new Date(h.createdAt)) >= 0)
      .map((h) => ({ name: h.name, done: s.habitLogs.filter((l) => l.habitId === h.id && within(l.date, start, end)).length, planned: planned(h) })),
    goals: s.goals.filter((g) => g.dueDate >= start).map((g) => ({ title: g.title, pct: Math.round(goalValue(db, g).pct) })),
    next: { start: nStart, end: nEnd, items: next.slice(0, 14) },
  };
}

/** The review in two or three sentences (for the notification, the island and the voice). */
export function reviewText(r: Review): string {
  const n = r.now;
  const parts = [tn(n.tasks, '1 task done', '{n} tasks done')];
  if (n.gymDays) parts.push(tn(n.gymDays, '1 gym day', '{n} gym days'));
  if (n.published) parts.push(tn(n.published, '1 video published', '{n} videos published'));
  if (n.minutes) parts.push($t('{m} creating', { m: fmtMinutes(n.minutes) }));
  let out = r.live ? $t('This week so far: {list}.', { list: listOf(parts, 4) }) : $t('Your week: {list}.', { list: listOf(parts, 4) });
  if (r.records.length) out += ` ${$t('New record in {list}.', { list: listOf([...new Set(r.records.map((x) => x.exercise))], 2) })}`;
  if (n.kg) out += ` ${$t('You lifted {kg} in total.', { kg: fmtBigKg(n.kg) })}`;
  const key = r.next.items.filter((i) => i.kind === 'record' || i.kind === 'publish').slice(0, 2);
  if (key.length) out += ` ${$t('Next week: {list}.', { list: listOf(key.map((i) => `${i.kind === 'record' ? $t('record') : $t('publish')} ${quote(i.title)} (${weekday(i.date)})`), 2) })}`;
  if (r.overdue.length) out += ` ${tn(r.overdue.length, '1 task overdue.', '{n} tasks overdue.')}`;
  return out;
}

/** «+3» / «−1» / «=» against the week before. */
export const delta = (a: number, b: number) => (a === b ? '=' : a > b ? `+${a - b}` : `−${b - a}`);
