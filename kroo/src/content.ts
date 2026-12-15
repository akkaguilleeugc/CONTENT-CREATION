// Contenido: «qué te funciona» con tus propios números, los próximos huecos para publicar (los días y franjas que
// mejor te van) y los enlaces de Google Calendar. Usa src/whatWorks.ts, el mismo archivo que KROOPY.
import { addDays, dayKey } from './store';
import { getKroopy, kroopyOn, STAGES } from './kroopy';
import { allPosts, DOW, platformName } from './metrics';
import { googleCalendarLink, suggestSlots, whatWorks, WW_SLOTS, type WhatWorks, type WWGroup } from './whatWorks';

export const FORMAT_ES: Record<string, string> = { vertical: 'Vídeo vertical', horizontal: 'Vídeo horizontal', carousel: 'Carrusel', photo: 'Foto', story: 'Historia', live: 'Directo' };
export const SLOT_ES: Record<string, { label: string; range: string }> = {
  morning: { label: 'Mañana', range: '6–12 h' },
  midday: { label: 'Mediodía', range: '12–16 h' },
  afternoon: { label: 'Tarde', range: '16–20 h' },
  evening: { label: 'Noche', range: '20–24 h' },
  night: { label: 'Madrugada', range: '0–6 h' },
};

/** Publicaciones de los últimos `days` días (por defecto 90) con su hora, si se sabe (importada o la planificada en KROOPY). */
export function currentWhatWorks(days = 90, platform: string | null = null): WhatWorks {
  const from = dayKey(addDays(new Date(), -(days - 1)));
  const snap = getKroopy().snap;
  const timeOf = new Map((snap?.projects ?? []).filter((p) => p.publishTime).map((p) => [p.id, p.publishTime!]));
  return whatWorks(
    allPosts()
      .filter((p) => p.publishedDate >= from && (!platform || p.platformId === platform))
      .map((p) => ({
        title: p.title,
        platformId: p.platformId,
        format: p.format,
        category: p.category,
        publishedDate: p.publishedDate,
        time: p.publishedTime ?? (p.projectId ? timeOf.get(p.projectId) : undefined),
        views: p.views,
      })),
  );
}

export function groupText(g: WWGroup): { kind: string; name: string } {
  switch (g.kind) {
    case 'day':
      return { kind: 'Día', name: DOW[Number(g.key)] };
    case 'slot':
      return { kind: 'Hora', name: `${SLOT_ES[g.key]?.label ?? g.key} (${SLOT_ES[g.key]?.range ?? ''})` };
    case 'format':
      return { kind: 'Formato', name: FORMAT_ES[g.key] ?? g.key };
    case 'category':
      return { kind: 'Tema', name: g.key };
    default:
      return { kind: 'Red', name: platformName(g.key) };
  }
}
const x1 = (r: number) => (Math.round(r * 10) / 10).toString().replace('.', ',');

/** Frases para el cerebro (y para la tarjeta): lo que destaca y lo que va peor. */
export function whatWorksForAI(ww: WhatWorks) {
  if (!ww.enough) return { enough: false, posts: ww.posts, note: `Hay ${ww.posts} publicaciones con números; hacen falta al menos 6 para comparar.` };
  const line = (g: WWGroup) => {
    const t = groupText(g);
    return `${t.kind} ${t.name}: ${x1(g.ratio)} veces su mediana de visualizaciones (${g.n} publicaciones)`;
  };
  return {
    enough: true,
    posts: ww.posts,
    medianViews: Math.round(ww.median),
    works: ww.good.map(line),
    worse: ww.weak ? line(ww.weak) : null,
    best: ww.top.map((t) => ({ title: t.title, views: t.views, timesMedian: Math.round(t.ratio * 10) / 10 })),
  };
}

const ORDER = STAGES.map((s) => s.id);
const weekday = (d: string) => DOW[(new Date(`${d}T12:00`).getDay() + 6) % 7].toLowerCase();

export interface PlannedSlot {
  date: string;
  time: string;
  label: string;
  best: boolean;
  project?: { id: string; title: string };
  calendarUrl: string;
}

/**
 * Los próximos `count` huecos para publicar según lo que te funciona (sin días ya ocupados por otra publicación).
 * Con `assign` y KROOPY conectado, pone esas fechas a los vídeos en marcha que aún no tienen día de publicación
 * (primero los más avanzados).
 */
export async function planPublications(a: { count?: number; assign?: boolean }) {
  const snap = getKroopy().snap;
  const ww = currentWhatWorks();
  const pending = (snap?.projects ?? []).filter((p) => p.stage !== 'published');
  const busy = pending.filter((p) => p.publishDate).map((p) => p.publishDate!);
  const todo = pending.filter((p) => !p.publishDate).sort((x, y) => ORDER.indexOf(y.stage) - ORDER.indexOf(x.stage) || String(y.updatedAt).localeCompare(String(x.updatedAt)));
  const count = Math.max(1, Math.min(14, Math.round(a.count ?? (a.assign && todo.length ? Math.min(todo.length, 7) : 3))));
  const slots = suggestSlots(ww, count, busy);
  const out: PlannedSlot[] = [];
  const assigned: string[] = [];
  for (const [i, s] of slots.entries()) {
    const p = a.assign ? todo[i] : undefined;
    if (p && kroopyOn()) {
      // Sin window.alert: esto también lo llama el cerebro por voz.
      const r = await window.kroo?.kroopy.op('project.update', { id: p.id, patch: { publishDate: s.date, ...(s.time ? { publishTime: s.time } : {}) } });
      if (r?.ok) assigned.push(p.title);
    }
    const title = p ? `Publicar: ${p.title}` : 'Publicar vídeo';
    out.push({
      date: s.date,
      time: s.time,
      label: `${weekday(s.date)} ${Number(s.date.slice(8))}${s.time ? ` a las ${s.time}` : ''}`,
      best: s.best,
      ...(p ? { project: { id: p.id, title: p.title } } : {}),
      calendarUrl: googleCalendarLink({ title, date: s.date, time: s.time || undefined, minutes: 30, details: p?.script?.hook ? `Gancho: «${p.script.hook}»` : '' }),
    });
  }
  const bestDay = ww.days[0] && ww.days[0].ratio >= 1.15 ? DOW[Number(ww.days[0].key)].toLowerCase() : '';
  const slot = slots.find((s) => s.time) ? ww.slots.find((s) => s.ratio >= 1.15 && WW_SLOTS.find((w) => w.id === s.key)?.at) : undefined;
  const why = !ww.enough
    ? 'Aún no hay bastantes publicaciones con números para saber qué días te funcionan: los he repartido por la semana.'
    : bestDay || slot
      ? `Según tus números${bestDay ? `, el ${bestDay} es tu mejor día` : ''}${slot ? `${bestDay ? ' y' : ','} la franja de ${SLOT_ES[slot.key]?.label.toLowerCase()} (${SLOT_ES[slot.key]?.range}) la que más rinde` : ''}.`
      : 'Ningún día ni hora destaca en tus números: los he repartido por la semana.';
  return {
    ok: true,
    why,
    slots: out.map(({ calendarUrl: _u, ...s }) => s),
    assigned,
    withoutDate: Math.max(0, todo.length - assigned.length),
    next: assigned.length
      ? 'Fechas puestas en KROOPY. Si quiere verlas en Google Calendar, ofrécete a añadirlas con google_calendar_add (una por una; él pulsa «Guardar»).'
      : 'Son sugerencias: puedo ponérselas a sus vídeos sin fecha (assign) o añadirlas a Google Calendar con google_calendar_add.',
    /** Para la pantalla (con el enlace de Google Calendar de cada hueco); el cerebro no lo necesita. */
    full: out,
  };
}
