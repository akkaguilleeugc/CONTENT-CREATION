// El resumen del día que KROO te dice (por la mañana o cuando lo pides): tareas, gym, contenido y agenda.
// Se escribe aquí, sin IA, para que sea inmediato y gratis.
import { gcalBetween } from './gcal';
import { getKroopy } from './kroopy';
import { dayKey, getData, streak } from './store';

function greeting(h: number) {
  if (h < 6) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

const list = (xs: string[], max = 2) => {
  const shown = xs.slice(0, max).map((x) => `«${x}»`);
  const tail = xs.length > max ? `, y ${xs.length - max} más` : '';
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} y ${shown[shown.length - 1]}${tail}` : `${shown[0] ?? ''}${tail}`;
};

/** Lo de hoy en tu Google Calendar (los de todo el día primero), en el mismo formato que los eventos de KROOPY. */
const calToday = (today: string) =>
  gcalBetween(today, today)
    .slice()
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''))
    .map((e) => ({ title: e.title || 'Sin título', startTime: e.startTime }));

export function briefingText(now = new Date()): string {
  const d = getData();
  const who = d.settings.address || d.settings.name;
  const parts: string[] = [`${greeting(now.getHours())}${who ? `, ${who}` : ''}.`];
  const snap = getKroopy().snap;

  if (snap) {
    const today = snap.today;
    const open = snap.tasks.filter((t) => t.status !== 'done');
    const forToday = open.filter((t) => t.dueDate === today || t.myDay === today);
    const overdue = open.filter((t) => t.dueDate && t.dueDate < today);
    if (forToday.length) parts.push(`Hoy tienes ${forToday.length === 1 ? 'una tarea' : `${forToday.length} tareas`}: ${list(forToday.map((t) => t.title))}.`);
    else parts.push('No tienes tareas con fecha de hoy.');
    if (overdue.length) parts.push(`Ojo: ${overdue.length === 1 ? 'hay una vencida' : `hay ${overdue.length} vencidas`}.`);

    const gym = snap.habits.find((h) => h.gym);
    if (gym) {
      const s = gym.stats;
      if (s.scheduledToday && !s.todayDone) parts.push(`Hoy toca ${gym.name.toLowerCase() === 'gym' ? 'gym' : gym.name}${gym.reminderTime ? ` a las ${gym.reminderTime}` : ''}: llevas ${s.thisWeek} de ${s.plannedThisWeek} esta semana${s.streak > 1 ? ` y una racha de ${s.streak}` : ''}.`);
      else if (s.todayDone) parts.push(`El gym de hoy ya está hecho. ${s.streak > 1 ? `Racha de ${s.streak}.` : ''}`.trim());
      else parts.push(`Hoy no toca gym: ${s.thisWeek} de ${s.plannedThisWeek} esta semana.`);
    }
    const otherHabits = snap.habits.filter((h) => !h.gym && h.stats.scheduledToday && !h.stats.todayDone);
    if (otherHabits.length) parts.push(`${otherHabits.length === 1 ? 'Te queda un hábito' : `Te quedan ${otherHabits.length} hábitos`}: ${list(otherHabits.map((h) => h.name), 3)}.`);

    const live = snap.projects.filter((p) => p.stage !== 'published');
    const rec = live.filter((p) => p.recordDate === today).map((p) => p.title);
    const edit = live.filter((p) => p.editDate === today).map((p) => p.title);
    const pub = live.filter((p) => p.publishDate === today);
    const content: string[] = [];
    if (rec.length) content.push(`grabas ${list(rec)}`);
    if (edit.length) content.push(`editas ${list(edit)}`);
    if (pub.length) content.push(`publicas ${list(pub.map((p) => p.title + (p.publishTime ? ` a las ${p.publishTime}` : '')))}`);
    if (content.length) parts.push(`En contenido, hoy ${content.join(', ')}.`);
    else {
      const nextPub = live.filter((p) => p.publishDate && p.publishDate > today).sort((a, b) => a.publishDate!.localeCompare(b.publishDate!))[0];
      if (nextPub) parts.push(`Tu próxima publicación es «${nextPub.title}», el ${new Date(nextPub.publishDate! + 'T12:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric' })}.`);
    }
    const ev = [...snap.events.filter((e) => e.date === today), ...calToday(today)].sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));
    if (ev.length) parts.push(`En tu calendario: ${ev.slice(0, 3).map((e) => `${e.startTime ? `a las ${e.startTime}, ` : ''}${e.title}`).join('; ')}${ev.length > 3 ? `, y ${ev.length - 3} más` : ''}.`);
    const inbox = snap.ideas.filter((i) => i.status === 'inbox').length;
    if (inbox >= 5) parts.push(`Y tienes ${inbox} ideas sin revisar.`);
  } else {
    const today = dayKey(now);
    const open = d.tasks.filter((t) => !t.done);
    const forToday = open.filter((t) => t.due && t.due <= today);
    if (forToday.length) parts.push(`Para hoy tienes ${forToday.length === 1 ? 'una tarea' : `${forToday.length} tareas`}: ${list(forToday.map((t) => t.title))}.`);
    else if (open.length) parts.push(`Tienes ${open.length} ${open.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}, ninguna para hoy.`);
    const pending = d.habits.filter((h) => !h.days.includes(today));
    if (pending.length) parts.push(`Te quedan ${pending.length === 1 ? 'un hábito' : `${pending.length} hábitos`}: ${list(pending.map((h) => h.name), 3)}.`);
    const best = d.habits.reduce((m, h) => Math.max(m, streak(h.days)), 0);
    if (best > 2) parts.push(`Tu mejor racha va por ${best} días.`);
    const ev = calToday(today);
    if (ev.length) parts.push(`En tu calendario: ${ev.slice(0, 3).map((e) => `${e.startTime ? `a las ${e.startTime}, ` : ''}${e.title}`).join('; ')}${ev.length > 3 ? `, y ${ev.length - 3} más` : ''}.`);
  }
  if (parts.length === 1) parts.push('Agenda despejada. ¿Qué quieres conseguir hoy?');
  return parts.join(' ');
}
