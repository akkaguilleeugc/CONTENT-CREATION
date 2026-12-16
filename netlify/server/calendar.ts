/* Google Calendar (or Outlook / iCloud) for KROO, read-only, through the calendar's secret iCal address.
   • The address is a password: it's kept encrypted (AES-256-GCM, key in the config store), only for the
     account that saved it, never returned to the browser, never logged, never sent to the AI.
   • Only the calendar services' own hosts are fetched (no other address can be reached through this).
   • Events are expanded (repeats and exceptions) into the person's time zone and cached for a few minutes. */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import ICAL from 'ical.js';
import { HttpError } from './http';
import { configStore, getOrCreate, krooStore } from './store';

export interface CalEvent {
  id: string;
  title: string;
  date: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  allDay: boolean;
  location?: string;
}
interface Stored {
  enc: string;
  iv: string;
  tag: string;
  provider: string;
  name: string;
  savedAt: number;
}
interface Cache {
  at: number;
  tz: string;
  from: string;
  to: string;
  events: CalEvent[];
}

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_EVENTS = 1500;
const CACHE_MS = 10 * 60_000;
const key = (uid: string) => `${uid}/calendar`;
const cacheKey = (uid: string) => `${uid}/calendar-cache`;

/* ── which addresses are allowed ── */
function providerOf(host: string): string | null {
  if (host === 'calendar.google.com') return 'Google';
  if (host === 'outlook.office365.com' || host === 'outlook.live.com' || host === 'outlook.office.com') return 'Outlook';
  if (/^p\d{1,3}-caldav\.icloud\.com$/.test(host) || host === 'caldav.icloud.com') return 'iCloud';
  return null;
}
export function cleanUrl(raw: unknown): { url: string; provider: string } {
  let u = String(raw ?? '').trim();
  if (u.startsWith('webcal://')) u = `https://${u.slice('webcal://'.length)}`;
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    throw new HttpError(400, 'bad_request', 'That isn’t a web address. Copy the «secret address in iCal format».');
  }
  if (u.length > 2000 || url.protocol !== 'https:' || url.username || url.password || url.port) throw new HttpError(400, 'bad_request', 'Use the calendar’s https iCal address (it ends in .ics).');
  const provider = providerOf(url.hostname.toLowerCase());
  if (!provider) throw new HttpError(400, 'bad_request', 'Only Google Calendar, Outlook and iCloud calendar addresses are supported.');
  return { url: url.toString(), provider };
}

/* ── encryption at rest ── */
async function secretKey() {
  const k = await getOrCreate(configStore(), 'kroo-calendar-key', () => ({ k: randomBytes(32).toString('base64') }));
  return Buffer.from(k.k, 'base64');
}
async function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', await secretKey(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return { enc: enc.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64') };
}
async function unseal(s: Stored) {
  const d = createDecipheriv('aes-256-gcm', await secretKey(), Buffer.from(s.iv, 'base64'));
  d.setAuthTag(Buffer.from(s.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(s.enc, 'base64')), d.final()]).toString('utf8');
}

/* ── download (following at most 3 redirects, each to an allowed host) ── */
async function download(start: string): Promise<string> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { accept: 'text/calendar, */*' } }).catch((e: Error) => {
      throw new HttpError(502, 'calendar_unreachable', e.name === 'TimeoutError' ? 'The calendar takes too long to answer.' : 'The calendar can’t be reached right now.');
    });
    if (r.status >= 300 && r.status < 400) {
      const next = r.headers.get('location');
      if (!next) break;
      url = cleanUrl(new URL(next, url).toString()).url;
      continue;
    }
    if (r.status === 401 || r.status === 403 || r.status === 404) throw new HttpError(400, 'calendar_rejected', 'The calendar doesn’t recognise that address (was it reset?). Copy the secret iCal address again.');
    if (!r.ok) throw new HttpError(502, 'calendar_error', `The calendar answered with an error (${r.status}).`);
    if (Number(r.headers.get('content-length') ?? 0) > MAX_BYTES) throw new HttpError(413, 'too_large', 'That calendar is too big.');
    const text = await r.text();
    if (text.length > MAX_BYTES) throw new HttpError(413, 'too_large', 'That calendar is too big.');
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 4000))) throw new HttpError(400, 'not_calendar', 'That address doesn’t return an iCal calendar. Use the secret address in iCal format (it ends in .ics).');
    return text;
  }
  throw new HttpError(502, 'calendar_error', 'The calendar sent too many redirects.');
}

/* ── parsing, in the person's time zone ── */
export const validTz = (tz: unknown) => {
  const t = String(tz ?? '');
  try {
    if (t && t.length < 64) {
      new Intl.DateTimeFormat('en', { timeZone: t });
      return t;
    }
  } catch {
    /* unknown zone */
  }
  return 'Europe/Madrid';
};
const pad = (n: number) => String(n).padStart(2, '0');
function localParts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
/** A floating time (no zone) is already the person's local time; anything else is converted. */
function partsOf(t: ICAL.Time, tz: string) {
  if (t.isDate) return { date: `${t.year}-${pad(t.month)}-${pad(t.day)}`, time: undefined };
  if (t.zone && t.zone.tzid === 'floating') return { date: `${t.year}-${pad(t.month)}-${pad(t.day)}`, time: `${pad(t.hour)}:${pad(t.minute)}` };
  const p = localParts(t.toJSDate(), tz);
  return { date: p.date, time: p.time };
}

export function parseIcs(text: string, from: string, to: string, tz: string): { name: string; events: CalEvent[] } {
  const comp = new ICAL.Component(ICAL.parse(text));
  for (const z of comp.getAllSubcomponents('vtimezone')) {
    try {
      ICAL.TimezoneService.register(z);
    } catch {
      /* repeated or odd zone */
    }
  }
  const name = String(comp.getFirstPropertyValue('x-wr-calname') ?? '').slice(0, 120);
  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  for (const v of comp.getAllSubcomponents('vevent')) {
    const ev = new ICAL.Event(v);
    const status = String(v.getFirstPropertyValue('status') ?? '').toUpperCase();
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else if (status !== 'CANCELLED' && ev.uid) masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) masters.get(ex.uid)?.relateException(ex);

  // Search a day either side (time zones), then keep what falls in [from, to] locally.
  const rangeStart = ICAL.Time.fromDateString(from);
  rangeStart.adjust(-1, 0, 0, 0);
  const rangeEnd = ICAL.Time.fromDateString(to);
  rangeEnd.adjust(2, 0, 0, 0);
  const out: CalEvent[] = [];
  const push = (uid: string, title: string, s: ICAL.Time, e: ICAL.Time | null, location: string) => {
    const a = partsOf(s, tz);
    let endDate: string | undefined;
    let endTime: string | undefined;
    if (e) {
      if (s.isDate) {
        const last = e.clone();
        last.adjust(-1, 0, 0, 0); // all-day events end «the next day» in iCal
        const l = partsOf(last, tz).date;
        if (l > a.date) endDate = l;
      } else {
        const b = partsOf(e, tz);
        endTime = b.time;
        if (b.date > a.date) endDate = b.date;
      }
    }
    if (a.date > to || (endDate ?? a.date) < from) return;
    out.push({ id: `${uid.slice(0, 80)}@${a.date}${a.time ?? ''}`, title: title.trim().slice(0, 200) || '—', date: a.date, endDate, startTime: a.time, endTime, allDay: s.isDate, location: location ? location.slice(0, 160) : undefined });
  };
  for (const ev of masters.values()) {
    if (out.length >= MAX_EVENTS) break;
    if (!ev.startDate) continue;
    if (!ev.isRecurring()) {
      if (ev.startDate.compare(rangeEnd) > 0 || (ev.endDate ?? ev.startDate).compare(rangeStart) < 0) continue;
      push(ev.uid, ev.summary ?? '', ev.startDate, ev.endDate, ev.location ?? '');
      continue;
    }
    const it = ev.iterator();
    let next: ICAL.Time | null;
    let guard = 0;
    while ((next = it.next()) && guard++ < 5000) {
      if (next.compare(rangeEnd) > 0) break;
      const occ = ev.getOccurrenceDetails(next);
      if (occ.endDate.compare(rangeStart) < 0) continue;
      if (String(occ.item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') continue;
      push(ev.uid, occ.item.summary ?? '', occ.startDate, occ.endDate, occ.item.location ?? '');
      if (out.length >= MAX_EVENTS) break;
    }
  }
  out.sort((a, b) => (a.date + (a.startTime ?? '')).localeCompare(b.date + (b.startTime ?? '')));
  return { name, events: out };
}

const dayStr = (d: Date) => d.toISOString().slice(0, 10);
export const calWindow = () => ({ from: dayStr(new Date(Date.now() - 14 * 86_400_000)), to: dayStr(new Date(Date.now() + 60 * 86_400_000)) });

/* ── account operations ── */
export async function connectCalendar(uid: string, raw: unknown, tzRaw: unknown) {
  const { url, provider } = cleanUrl(raw);
  const tz = validTz(tzRaw);
  const text = await download(url);
  const w = calWindow();
  let parsed: { name: string; events: CalEvent[] };
  try {
    parsed = parseIcs(text, w.from, w.to, tz);
  } catch {
    throw new HttpError(400, 'not_calendar', 'That calendar couldn’t be read.');
  }
  const stored: Stored = { ...(await seal(url)), provider, name: parsed.name, savedAt: Date.now() };
  await krooStore().setJSON(key(uid), stored);
  await krooStore().setJSON(cacheKey(uid), { at: Date.now(), tz, ...w, events: parsed.events } satisfies Cache);
  return { ok: true, provider, count: parsed.events.filter((e) => e.date >= dayStr(new Date())).length };
}

export async function disconnectCalendar(uid: string) {
  await Promise.all([krooStore().delete(key(uid)), krooStore().delete(cacheKey(uid))]);
}

/** Events between from and to (at most the cached window), refreshed when the cache is old. */
export async function calendarEvents(uid: string, from: string, to: string, tzRaw: unknown) {
  const tz = validTz(tzRaw);
  const stored = (await krooStore().get(key(uid), { type: 'json' })) as Stored | null;
  if (!stored) return { connected: false as const };
  let cache = (await krooStore().get(cacheKey(uid), { type: 'json' })) as Cache | null;
  if (!cache || Date.now() - cache.at > CACHE_MS || cache.tz !== tz || from < cache.from || to > cache.to) {
    try {
      const w = calWindow();
      const text = await download(await unseal(stored));
      cache = { at: Date.now(), tz, from: from < w.from ? from : w.from, to: to > w.to ? to : w.to, events: parseIcs(text, from < w.from ? from : w.from, to > w.to ? to : w.to, tz).events };
      await krooStore().setJSON(cacheKey(uid), cache);
    } catch (e) {
      if (!cache) throw e;
      // Keep showing the last copy if the calendar can't be reached now.
    }
  }
  return { connected: true as const, provider: stored.provider, events: cache.events.filter((e) => e.date <= to && (e.endDate ?? e.date) >= from) };
}

/** For KROO's answers: the cached copy only (never waits for the calendar). */
export async function cachedCalendar(uid: string): Promise<CalEvent[] | null> {
  const cache = (await krooStore()
    .get(cacheKey(uid), { type: 'json' })
    .catch(() => null)) as Cache | null;
  return cache?.events ?? null;
}
