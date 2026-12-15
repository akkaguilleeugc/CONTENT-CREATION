// Google Calendar (o cualquier calendario con dirección iCal: Outlook, iCloud…), solo lectura.
// Usas la «dirección secreta en formato iCal» de tu calendario: se guarda cifrada (DPAPI) y solo se usa
// para descargar tus eventos desde este PC. Nunca se envía a OpenAI ni a KROOPY.
// Para añadir eventos, KROO abre Google Calendar con el evento ya relleno y tú pulsas «Guardar».
import ICAL from 'ical.js';
import { getSecret, setSecret } from './key';

export interface CalEvent {
  id: string;
  title: string;
  /** Día (AAAA-MM-DD) en tu hora local. */
  date: string;
  /** Hora de inicio y fin (HH:mm) si no es de todo el día. */
  startTime?: string;
  endTime?: string;
  /** Último día (AAAA-MM-DD) en los eventos de varios días. */
  endDate?: string;
  allDay: boolean;
  location?: string;
  /** Inicio en ms (para avisos y orden). */
  at: number;
}

export interface CalStatus {
  configured: boolean;
  name: string;
  count: number;
  lastSync: number | null;
  error: string;
  syncing: boolean;
}

const PAST_DAYS = 14;
const FUTURE_DAYS = 60;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_EVENTS = 3000;

let events: CalEvent[] = [];
let name = '';
let lastSync: number | null = null;
let error = '';
let syncing: Promise<CalStatus> | null = null;
let onChange: () => void = () => {};

export const setOnChange = (cb: () => void) => (onChange = cb);

const pad = (n: number) => String(n).padStart(2, '0');
const dayStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Normaliza la dirección: webcal:// → https://. Solo https (http solo en pruebas). */
export function cleanUrl(raw: string): string | null {
  let u = String(raw ?? '').trim();
  if (!u || u.length > 2000 || /\s/.test(u)) return null;
  if (u.startsWith('webcal://')) u = 'https://' + u.slice('webcal://'.length);
  try {
    const url = new URL(u);
    const testHttp = process.env.KROO_MOCK === '1' && url.protocol === 'http:' && url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !testHttp) return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Lee un .ics y despliega los eventos (con repeticiones y excepciones) entre `from` y `to`. */
export function parseIcs(text: string, from: Date, to: Date): { name: string; events: CalEvent[] } {
  const comp = new ICAL.Component(ICAL.parse(text));
  for (const tz of comp.getAllSubcomponents('vtimezone')) {
    try {
      ICAL.TimezoneService.register(tz);
    } catch {
      /* zona repetida o rara: se ignora */
    }
  }
  const calName = String(comp.getFirstPropertyValue('x-wr-calname') ?? '').slice(0, 120);
  const vevents = comp.getAllSubcomponents('vevent');
  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  for (const v of vevents) {
    const status = String(v.getFirstPropertyValue('status') ?? '').toUpperCase();
    const ev = new ICAL.Event(v);
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else if (status !== 'CANCELLED') masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) masters.get(ex.uid)?.relateException(ex);

  const out: CalEvent[] = [];
  const push = (uid: string, title: string, s: ICAL.Time, e: ICAL.Time | null, location: string, cancelled: boolean) => {
    if (cancelled) return;
    const allDay = s.isDate;
    const start = s.toJSDate();
    let end = e ? e.toJSDate() : new Date(start.getTime() + (allDay ? 86400000 : 3600000));
    if (end <= start) end = new Date(start.getTime() + (allDay ? 86400000 : 0));
    if (end < from || start > to) return;
    // Los de todo el día terminan «al día siguiente» en iCal: el último día real es el anterior.
    const lastDay = allDay ? new Date(end.getTime() - 86400000) : end;
    out.push({
      id: `${uid}@${start.getTime()}`,
      title: title.trim().slice(0, 300) || '(Sin título)',
      date: dayStr(start),
      startTime: allDay ? undefined : hm(start),
      endTime: allDay ? undefined : hm(end),
      endDate: dayStr(lastDay) !== dayStr(start) ? dayStr(lastDay) : undefined,
      allDay,
      location: location ? location.slice(0, 200) : undefined,
      at: start.getTime(),
    });
  };

  const rangeStart = ICAL.Time.fromJSDate(from, false);
  const rangeEnd = ICAL.Time.fromJSDate(to, false);
  for (const ev of masters.values()) {
    if (out.length >= MAX_EVENTS) break;
    if (!ev.startDate) continue;
    if (!ev.isRecurring()) {
      push(ev.uid, ev.summary ?? '', ev.startDate, ev.endDate, ev.location ?? '', false);
      continue;
    }
    const it = ev.iterator();
    let next: ICAL.Time | null;
    let guard = 0;
    while ((next = it.next()) && guard++ < 20000) {
      if (next.compare(rangeEnd) > 0) break;
      const occ = ev.getOccurrenceDetails(next);
      if (occ.endDate.compare(rangeStart) < 0) continue;
      const item = occ.item;
      const cancelled = String(item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED';
      push(ev.uid, item.summary ?? '', occ.startDate, occ.endDate, item.location ?? '', cancelled);
      if (out.length >= MAX_EVENTS) break;
    }
  }
  out.sort((a, b) => a.at - b.at);
  return { name: calName, events: out };
}

async function download(url: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, redirect: 'follow', headers: { Accept: 'text/calendar, */*' } });
    if (r.status === 404 || r.status === 401 || r.status === 403) throw new Error('Google no reconoce esa dirección (¿la has restablecido?). Copia otra vez la «dirección secreta en formato iCal».');
    if (!r.ok) throw new Error(`El calendario respondió con un error (${r.status}).`);
    const len = Number(r.headers.get('content-length') ?? 0);
    if (len > MAX_BYTES) throw new Error('El calendario es demasiado grande.');
    const text = await r.text();
    if (text.length > MAX_BYTES) throw new Error('El calendario es demasiado grande.');
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error('Esa dirección no devuelve un calendario iCal. Usa la «dirección secreta en formato iCal» (termina en .ics).');
    return text;
  } catch (e) {
    const err = e as Error;
    if (err.name === 'AbortError') throw new Error('El calendario tarda demasiado en responder.');
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(err.message)) throw new Error('No hay conexión con el calendario. ¿Tienes internet?');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function status(): CalStatus {
  return { configured: !!getSecret('gcal'), name, count: events.length, lastSync, error, syncing: !!syncing };
}

/** Descarga y lee el calendario. Con `candidate`, prueba una dirección nueva y solo la guarda si funciona. */
export function sync(candidate?: string): Promise<CalStatus> {
  if (syncing && !candidate) return syncing;
  const run = async (): Promise<CalStatus> => {
    const url = candidate ?? getSecret('gcal');
    if (!url) return status();
    try {
      const text = await download(url);
      const now = new Date();
      const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - PAST_DAYS);
      const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + FUTURE_DAYS);
      const r = parseIcs(text, from, to);
      if (candidate) setSecret('gcal', candidate);
      events = r.events;
      name = r.name;
      lastSync = Date.now();
      error = '';
    } catch (e) {
      if (candidate) throw e;
      error = (e as Error).message || 'No se pudo leer el calendario.';
    } finally {
      syncing = null;
      onChange();
    }
    return status();
  };
  const p = run();
  if (!candidate) syncing = p;
  return p;
}

/** Guarda una dirección nueva (después de comprobar que funciona). */
export async function connect(raw: string): Promise<CalStatus & { ok: boolean }> {
  const url = cleanUrl(raw);
  if (!url) return { ...status(), ok: false, error: 'Pega la dirección completa (empieza por https:// y termina en .ics).' };
  try {
    const s = await sync(url);
    return { ...s, ok: true };
  } catch (e) {
    return { ...status(), ok: false, error: (e as Error).message };
  }
}

export function disconnect(): CalStatus {
  setSecret('gcal', '');
  events = [];
  name = '';
  lastSync = null;
  error = '';
  onChange();
  return status();
}

/** Eventos entre dos días (AAAA-MM-DD, ambos incluidos). Los de varios días cuentan en todos. */
export function between(from: string, to: string): CalEvent[] {
  return events.filter((e) => e.date <= to && (e.endDate ?? e.date) >= from);
}

/** Eventos con hora que empiezan dentro de `minutes` (para los avisos). */
export function startingWithin(minutes: number, now = Date.now()): CalEvent[] {
  return events.filter((e) => !e.allDay && e.at > now && e.at - now <= minutes * 60_000);
}

/** Enlace de Google Calendar con un evento ya relleno (lo abres y pulsas «Guardar»). */
export function templateUrl(p: { title: string; date: string; startTime?: string; endTime?: string; details?: string; location?: string }): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !p.title?.trim()) return null;
  const compact = (d: string) => d.replace(/-/g, '');
  let dates: string;
  if (p.startTime && /^\d{2}:\d{2}$/.test(p.startTime)) {
    const [y, m, d] = p.date.split('-').map(Number);
    const [h, mi] = p.startTime.split(':').map(Number);
    const start = new Date(y, m - 1, d, h, mi);
    let end = new Date(start.getTime() + 3600_000);
    if (p.endTime && /^\d{2}:\d{2}$/.test(p.endTime)) {
      const [eh, em] = p.endTime.split(':').map(Number);
      const e = new Date(y, m - 1, d, eh, em);
      if (e > start) end = e;
    }
    const fmt = (x: Date) => `${dayStr(x).replace(/-/g, '')}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
    dates = `${fmt(start)}/${fmt(end)}`;
  } else {
    const [y, m, d] = p.date.split('-').map(Number);
    dates = `${compact(p.date)}/${compact(dayStr(new Date(y, m - 1, d + 1)))}`;
  }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: p.title.trim().slice(0, 300), dates });
  if (p.details) q.set('details', p.details.slice(0, 2000));
  if (p.location) q.set('location', p.location.slice(0, 300));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
