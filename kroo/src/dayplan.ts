// «Organízame el día»: KROO mira tu agenda de hoy (Google Calendar y KROOPY), tus tareas, lo que toca grabar o
// editar y el gym, y te propone bloques desde ahora hasta la noche, con huecos para respirar y la comida.
// Se calcula aquí, sin IA (gratis y al instante); la IA solo lo cuenta. Si te gusta, KROO pone un aviso al
// empezar cada bloque y, si quieres, lo apunta en el calendario de KROOPY.
import { useSyncExternalStore } from 'react';
import { gcalBetween } from './gcal';
import { getKroopy, kroopyOn, kroopyOp } from './kroopy';
import { dayKey, getData } from './store';

export type BlockKind = 'event' | 'task' | 'gym' | 'meal';
export interface Block {
  /** minutos desde las 00:00 */
  start: number;
  end: number;
  title: string;
  kind: BlockKind;
  /** Ya estaba en tu agenda (no se mueve ni se avisa). */
  fixed: boolean;
  source?: 'google' | 'kroopy';
  /** Por qué va ahí: «vence hoy», «atrasada», «prioridad alta»… */
  why?: string;
  type?: 'recording' | 'editing' | 'meeting' | 'personal' | 'other';
}
export interface DayPlan {
  date: string;
  /** cuándo se hizo (ms) */
  at: number;
  from: number;
  to: number;
  blocks: Block[];
  /** Lo que no cabe hoy. */
  left: { title: string; why: string }[];
  note: string;
}
export interface Applied {
  reminders: number;
  events: number;
  errors: string[];
  /** Para quitar los avisos si rehaces el plan. */
  reminderIds?: string[];
}

export const DAY_START = 9 * 60;
export const DAY_END = 21 * 60 + 30;
const GAP = 15;
const MAX_BLOCKS = 5;
const LUNCH: [number, number] = [14 * 60, 15 * 60];

const pad = (n: number) => String(n).padStart(2, '0');
export const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(Math.round(m % 60))}`;
const toMin = (s?: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const GYM_RE = /\b(gym|gimnasio|entreno|entrenar|entrenamiento|pesas|crossfit)\b/;

interface Cand {
  title: string;
  rank: number;
  minutes: number;
  why: string;
  kind: 'task' | 'gym';
  type: Block['type'];
}

const typeFor = (title: string): Block['type'] => {
  const n = norm(title);
  if (/\bgrab/.test(n)) return 'recording';
  if (/\b(edit|mont)/.test(n)) return 'editing';
  return 'other';
};

/** Lo que conviene hacer hoy, de más a menos importante. */
function candidates(today: string): Cand[] {
  const out: Cand[] = [];
  const snap = kroopyOn() ? getKroopy().snap : null;
  if (snap) {
    for (const t of snap.tasks) {
      if (t.status === 'done') continue;
      const due = t.dueDate ?? '';
      const overdue = !!due && due < today;
      const dueToday = due === today;
      const myDay = t.myDay === today;
      const urgent = t.priority === 'urgent';
      const high = t.priority === 'high';
      if (!overdue && !dueToday && !myDay && !urgent && !high) continue;
      let rank = 0;
      if (overdue) rank += 40;
      if (dueToday) rank += 30;
      if (myDay) rank += 25;
      if (urgent) rank += 30;
      if (high) rank += 20;
      if (t.status === 'in_progress') rank += 10;
      const why = overdue ? 'atrasada' : dueToday ? 'vence hoy' : urgent ? 'urgente' : myDay ? 'para hoy' : 'prioridad alta';
      out.push({ title: t.title, rank, minutes: urgent || high ? 90 : 50, why, kind: 'task', type: typeFor(t.title) });
    }
    for (const p of snap.projects) {
      if (p.recordDate === today) out.push({ title: `Grabar: ${p.title}`, rank: 55, minutes: 90, why: 'toca grabar hoy', kind: 'task', type: 'recording' });
      else if (p.editDate === today) out.push({ title: `Editar: ${p.title}`, rank: 50, minutes: 90, why: 'toca editar hoy', kind: 'task', type: 'editing' });
    }
  } else {
    for (const t of getData().tasks) {
      if (t.done) continue;
      const overdue = !!t.due && t.due < today;
      const dueToday = t.due === today;
      if (!overdue && !dueToday && t.priority !== 'alta') continue;
      const rank = (overdue ? 40 : 0) + (dueToday ? 30 : 0) + (t.priority === 'alta' ? 20 : t.priority === 'media' ? 8 : 0);
      out.push({ title: t.title, rank, minutes: t.priority === 'alta' ? 90 : 50, why: overdue ? 'atrasada' : dueToday ? 'vence hoy' : 'prioridad alta', kind: 'task', type: typeFor(t.title) });
    }
  }
  return out.sort((a, b) => b.rank - a.rank);
}

/** El gym de hoy, si toca y no está hecho: a su hora (la del recordatorio del hábito) o a las 19:00. */
function gymToday(today: string): { at: number; name: string } | null {
  const snap = kroopyOn() ? getKroopy().snap : null;
  if (snap) {
    const g = snap.habits.find((h) => h.gym);
    if (!g || !g.stats.scheduledToday || g.stats.todayDone) return null;
    const at = toMin(g.reminderTime);
    return { at: Number.isFinite(at) ? at : 19 * 60, name: g.name };
  }
  const h = getData().habits.find((x) => GYM_RE.test(norm(x.name)));
  if (!h || h.days.includes(today)) return null;
  return { at: 19 * 60, name: h.name };
}

/** Lo que ya está en la agenda de hoy (con hora). */
function fixedToday(today: string): Block[] {
  const out: Block[] = [];
  for (const e of gcalBetween(today, today)) {
    if (e.allDay || e.date !== today) continue;
    const s = toMin(e.startTime);
    if (!Number.isFinite(s)) continue;
    const en = toMin(e.endTime);
    out.push({ start: s, end: Number.isFinite(en) && en > s ? en : s + 60, title: e.title || 'Evento', kind: 'event', fixed: true, source: 'google' });
  }
  const snap = kroopyOn() ? getKroopy().snap : null;
  for (const e of snap?.events ?? []) {
    if (e.date !== today) continue;
    const s = toMin(e.startTime);
    if (!Number.isFinite(s)) continue;
    // El mismo evento en Google y en KROOPY: una vez.
    if (out.some((x) => x.start === s && norm(x.title) === norm(e.title))) continue;
    const en = toMin(e.endTime);
    out.push({ start: s, end: Number.isFinite(en) && en > s ? en : s + 60, title: e.title || 'Evento', kind: GYM_RE.test(norm(e.title)) ? 'gym' : 'event', fixed: true, source: 'kroopy' });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Huecos libres en [from, to] sin pisar nada (deja 10 min tras cada evento). */
function freeSlots(busy: Block[], from: number, to: number): [number, number][] {
  const slots: [number, number][] = [];
  let cur = from;
  for (const b of [...busy].sort((x, y) => x.start - y.start)) {
    if (b.start > cur) slots.push([cur, Math.min(b.start, to)]);
    cur = Math.max(cur, b.end + (b.kind === 'event' ? 10 : 0));
    if (cur >= to) break;
  }
  if (cur < to) slots.push([cur, to]);
  return slots.filter(([a, b]) => b - a >= 25);
}

/** Calcula el plan del día desde ahora. */
export function planDay(now = new Date()): DayPlan {
  const date = dayKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Desde ahora (redondeado a 5 min, con 5 de margen); de madrugada, desde las 9.
  const from = nowMin < 7 * 60 ? DAY_START : Math.ceil((nowMin + 5) / 5) * 5;
  const to = DAY_END;
  const fixed = fixedToday(date);
  const blocks: Block[] = fixed.filter((b) => b.end > from);
  const left: DayPlan['left'] = [];
  // Lo que ya tiene su hueco en la agenda (p. ej. un plan anterior apuntado en KROOPY) no se vuelve a colocar.
  const cands = candidates(date).filter((c) => !fixed.some((f) => norm(f.title) === norm(c.title)));
  const gym = gymToday(date);
  const hasGymEvent = fixed.some((b) => b.kind === 'gym' || GYM_RE.test(norm(b.title)));

  if (to - from < 45) {
    for (const c of cands.slice(0, 5)) left.push({ title: c.title, why: 'mañana a primera hora' });
    return { date, at: now.getTime(), from, to, blocks, left, note: 'Queda poco día: mejor empezar mañana a primera hora con lo más importante.' };
  }

  // La comida, si cae dentro y no hay nada a esa hora.
  if (from < LUNCH[0] + 30 && !blocks.some((b) => b.start < LUNCH[1] && b.end > LUNCH[0])) blocks.push({ start: Math.max(from, LUNCH[0]), end: LUNCH[1], title: 'Comer', kind: 'meal', fixed: false });
  // El gym a su hora. Si a esa hora no cabe, lo más tarde que quepa; si ya pasó, justo después del primer bloque.
  const queue = [...cands];
  if (gym && !hasGymEvent) {
    const title = /^gym$/i.test(gym.name) ? 'Gym' : `Gym · ${gym.name}`;
    const g: Cand = { title, rank: 100, minutes: 75, why: 'hoy toca entrenar', kind: 'gym', type: 'personal' };
    const end = gym.at + 75;
    const clash = blocks.some((b) => b.start < end && b.end > gym.at);
    const late = freeSlots(blocks, from, to)
      .filter(([a, b]) => b - a >= 75)
      .pop();
    if (gym.at >= from && end <= to + 30 && !clash) blocks.push({ start: gym.at, end, title, kind: 'gym', fixed: false, why: g.why, type: 'personal' });
    else if (gym.at >= from && late) blocks.push({ start: late[1] - 75, end: late[1], title, kind: 'gym', fixed: false, why: `${g.why} (a las ${hm(gym.at)} no cabe)`, type: 'personal' });
    else queue.splice(Math.min(1, queue.length), 0, g);
  }

  let placed = 0;
  for (const c of queue) {
    if (placed >= MAX_BLOCKS) {
      left.push({ title: c.title, why: 'para otro día' });
      continue;
    }
    const slot = freeSlots(blocks, from, to).find(([a, b]) => b - a >= Math.min(c.minutes, 45));
    if (!slot) {
      left.push({ title: c.title, why: 'no cabe hoy' });
      continue;
    }
    const len = Math.min(c.minutes, slot[1] - slot[0]);
    blocks.push({ start: slot[0], end: slot[0] + len, title: c.title, kind: c.kind, fixed: false, why: c.why, type: c.type });
    // Un respiro antes del siguiente bloque.
    blocks.push({ start: slot[0] + len, end: slot[0] + len + GAP, title: '', kind: 'meal', fixed: true });
    placed++;
  }
  const out = blocks.filter((b) => b.title).sort((a, b) => a.start - b.start);
  const work = out.filter((b) => b.kind === 'task');
  const gymB = out.find((b) => b.kind === 'gym');
  const parts: string[] = [];
  if (work.length) parts.push(`Empieza con «${work[0].title}» a las ${hm(work[0].start)}`);
  if (work.length > 1) parts.push(`${work.length} bloques de trabajo en total`);
  if (gymB) parts.push(`gym a las ${hm(gymB.start)}`);
  if (left.length) parts.push(`${left.length} cosa${left.length > 1 ? 's' : ''} para otro día`);
  const note = parts.length
    ? `${parts.join(', ')}.`
    : out.length
      ? 'Hoy solo tienes lo de tu agenda: aprovecha el hueco para adelantar algo.'
      : 'No hay nada urgente ni nada en tu agenda: buen día para adelantar contenido.';
  return { date, at: now.getTime(), from, to, blocks: out, left, note };
}

// ---------- estado compartido (Inicio, la isla y la IA ven el mismo plan) ----------

interface State {
  plan: DayPlan | null;
  applied: Applied | null;
}
const KEY = 'kroo.dayplan.v1';
function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null;
    if (s?.plan?.date === dayKey()) return s;
  } catch {
    /* nada guardado */
  }
  return { plan: null, applied: null };
}
let st: State = typeof localStorage === 'undefined' ? { plan: null, applied: null } : load();
const subs = new Set<() => void>();
function set(next: State) {
  st = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    /* sin espacio */
  }
  subs.forEach((f) => f());
}
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    st = load();
    subs.forEach((f) => f());
  });

export const getDayPlan = () => st;
export function useDayPlan(): State {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => st,
  );
}

/** Quita los avisos que puso el plan anterior (los bloques ya apuntados en KROOPY se quedan). */
function dropReminders() {
  for (const id of st.applied?.reminderIds ?? []) void window.kroo?.cancelReminder(id);
}
/** Hace (o rehace) el plan de hoy. */
export function makePlan(now = new Date()): DayPlan {
  dropReminders();
  const plan = planDay(now);
  set({ plan, applied: null });
  return plan;
}
export function clearPlan() {
  dropReminders();
  set({ plan: null, applied: null });
}

/** Pone un aviso al empezar cada bloque (tareas y gym) y, si quieres, los apunta en el calendario de KROOPY. */
export async function applyPlan(o: { reminders?: boolean; kroopy?: boolean } = {}): Promise<Applied> {
  const plan = st.plan;
  if (!plan || plan.date !== dayKey()) return { reminders: 0, events: 0, errors: ['No hay plan de hoy: pídeme primero que te organice el día.'] };
  if (st.applied) return st.applied;
  const res: Applied = { reminders: 0, events: 0, errors: [], reminderIds: [] };
  const mine = plan.blocks.filter((b) => !b.fixed && (b.kind === 'task' || b.kind === 'gym'));
  const [y, mo, d] = plan.date.split('-').map(Number);
  for (const b of mine) {
    const at = new Date(y, mo - 1, d, Math.floor(b.start / 60), b.start % 60).getTime();
    if (o.reminders !== false && at > Date.now() + 30_000 && window.kroo?.addReminder) {
      const r = await window.kroo.addReminder(b.kind === 'gym' ? `Hora del gym (${hm(b.start)}–${hm(b.end)})` : `Toca: ${b.title} (hasta las ${hm(b.end)})`, at);
      if (r.ok) {
        res.reminders++;
        if (r.id) res.reminderIds!.push(r.id);
      } else res.errors.push(r.error ?? 'No se pudo poner un aviso.');
    }
    if (o.kroopy && kroopyOn()) {
      const r = await kroopyOp('event.add', {
        title: b.title,
        type: b.type ?? 'other',
        date: plan.date,
        startTime: hm(b.start),
        endTime: hm(b.end),
        notes: b.why ? `Plan de KROO · ${b.why}` : 'Plan de KROO',
      });
      if (r.ok) res.events++;
      else res.errors.push(r.error ?? 'No se pudo apuntar en KROOPY.');
    }
  }
  set({ plan, applied: res });
  return res;
}

/** Para la IA: el plan en pocas palabras. */
export function planForAI(plan: DayPlan) {
  return {
    date: plan.date,
    from: hm(plan.from),
    blocks: plan.blocks.map((b) => ({ time: `${hm(b.start)}–${hm(b.end)}`, title: b.title, kind: b.kind, fixed: b.fixed, why: b.why })),
    left: plan.left,
    summary: plan.note,
    canAddToKroopy: kroopyOn(),
    howToApply: 'Si le parece bien, vuelve a llamar a plan_day con apply: true (y kroopy: true si quiere los bloques en su calendario de KROOPY).',
  };
}
