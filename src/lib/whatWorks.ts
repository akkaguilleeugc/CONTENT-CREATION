/* «What works for you»: the person's own posts compared with each other — by format, topic, platform, weekday
   and time of day — using the median of views, so one viral video doesn't decide everything. Then the next
   publish slots that fit those findings. Pure on purpose (no imports): the app, KROOPY AI on the server and
   KROO on the computer use this same file. Nothing is invented: below MIN_POSTS it only says it needs more. */

export interface WWPost {
  title: string;
  platformId: string;
  format: string;
  category: string;
  /** YYYY-MM-DD */
  publishedDate: string;
  /** HH:MM, when known (imported posts, or the time planned in Content Studio). */
  time?: string;
  views: number;
}
export type WWKind = 'format' | 'category' | 'platform' | 'day' | 'slot';
export interface WWGroup {
  kind: WWKind;
  /** format id, category, platform id, weekday 0–6 (Monday = 0) or slot id */
  key: string;
  n: number;
  median: number;
  /** median of the group ÷ median of all posts */
  ratio: number;
}
export interface WWTop {
  title: string;
  views: number;
  ratio: number;
  date: string;
  platformId: string;
  format: string;
  category: string;
}
export interface WhatWorks {
  posts: number;
  median: number;
  enough: boolean;
  /** Clear wins, strongest first (at most 4). */
  good: WWGroup[];
  /** The clearest thing that performs below normal, if any. */
  weak: WWGroup | null;
  /** Weekdays and slots with at least 2 posts, best first. */
  days: WWGroup[];
  slots: WWGroup[];
  timed: number;
  top: WWTop[];
}

export const MIN_POSTS = 6;
/** Time-of-day slots; `at` is the time suggested when that slot wins. */
export const WW_SLOTS = [
  { id: 'morning', from: 6, to: 12, at: '09:00' },
  { id: 'midday', from: 12, to: 16, at: '13:30' },
  { id: 'afternoon', from: 16, to: 20, at: '18:30' },
  { id: 'evening', from: 20, to: 24, at: '21:00' },
  { id: 'night', from: 0, to: 6, at: '' },
] as const;

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
};
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => new Date(`${s}T12:00:00`);
/** Monday = 0 … Sunday = 6 */
export const weekdayOf = (date: string) => (parse(date).getDay() + 6) % 7;
export const slotOf = (time: string | undefined) => {
  if (!time || !/^\d{1,2}:\d{2}/.test(time)) return null;
  const h = Number(time.split(':')[0]);
  return WW_SLOTS.find((s) => h >= s.from && h < s.to)?.id ?? null;
};

function groups(posts: WWPost[], kind: WWKind, keyOf: (p: WWPost) => string | null, overall: number, min = 2): WWGroup[] {
  const by = new Map<string, number[]>();
  for (const p of posts) {
    const k = keyOf(p);
    if (k === null || k === '') continue;
    by.set(k, [...(by.get(k) ?? []), p.views]);
  }
  return [...by.entries()]
    .filter(([, vs]) => vs.length >= min)
    .map(([key, vs]) => ({ kind, key, n: vs.length, median: median(vs), ratio: overall > 0 ? median(vs) / overall : 0 }))
    .sort((a, b) => b.ratio - a.ratio || b.n - a.n);
}

const score = (g: WWGroup) => Math.abs(Math.log(Math.max(g.ratio, 0.01))) * Math.sqrt(g.n);

/** `posts` already filtered to the period wanted (e.g. the last 90 days). */
export function whatWorks(posts: WWPost[]): WhatWorks {
  const ps = posts.filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.publishedDate) && Number.isFinite(p.views) && p.views >= 0);
  const overall = median(ps.map((p) => p.views));
  const enough = ps.length >= MIN_POSTS && overall > 0;
  const timedPosts = ps.filter((p) => slotOf(p.time));
  const days = enough ? groups(ps, 'day', (p) => String(weekdayOf(p.publishedDate)), overall) : [];
  const slots = enough && timedPosts.length >= MIN_POSTS ? groups(timedPosts, 'slot', (p) => slotOf(p.time), median(timedPosts.map((p) => p.views))) : [];
  const all = enough
    ? [
        // Platforms are only compared when there is more than one; formats and topics need a third of a group to mean something.
        ...groups(ps, 'format', (p) => p.format || null, overall),
        ...groups(ps, 'category', (p) => p.category || null, overall),
        ...(new Set(ps.map((p) => p.platformId)).size > 1 ? groups(ps, 'platform', (p) => p.platformId || null, overall) : []),
        ...days,
        ...slots,
      ]
    : [];
  const good = all
    .filter((g) => g.ratio >= 1.25)
    .sort((a, b) => score(b) - score(a))
    // One finding per kind first, so the list says different things.
    .filter((g, i, arr) => arr.findIndex((x) => x.kind === g.kind) === i)
    .slice(0, 4);
  const weak = all.filter((g) => g.ratio <= 0.7 && g.n >= 3 && g.kind !== 'slot').sort((a, b) => score(b) - score(a))[0] ?? null;
  const top = enough
    ? [...ps]
        .sort((a, b) => b.views - a.views)
        .slice(0, 3)
        .filter((p) => p.views >= overall * 1.5)
        .map((p) => ({ title: p.title, views: p.views, ratio: p.views / overall, date: p.publishedDate, platformId: p.platformId, format: p.format, category: p.category }))
    : [];
  return { posts: ps.length, median: overall, enough, good, weak, days, slots, timed: timedPosts.length, top };
}

export interface Slot {
  date: string;
  /** HH:MM, or '' when there isn't a time that clearly works better. */
  time: string;
  /** true when the day was chosen because it performs better for this person. */
  best: boolean;
}

/**
 * `count` publish slots in the next `horizon` days (from today until 2 pm, else from tomorrow): the weekdays
 * that work best for this person first, spread out, skipping days that already have a publication.
 * Without enough data it spreads them evenly, as before.
 */
export function suggestSlots(ww: WhatWorks | null, count: number, busy: Iterable<string> = [], now = new Date(), horizon = 7): Slot[] {
  const n = Math.max(1, Math.min(16, Math.round(count)));
  const start = new Date(now);
  if (now.getHours() >= 14) start.setDate(start.getDate() + 1);
  const taken = new Set(busy);
  const cands = Array.from({ length: Math.max(horizon, n) }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return day(d);
  });
  const ratioOf = new Map((ww?.days ?? []).map((g) => [Number(g.key), g.ratio]));
  const goodSlot = ww?.slots.find((s) => s.ratio >= 1.15 && WW_SLOTS.find((x) => x.id === s.key)?.at);
  const time = goodSlot ? WW_SLOTS.find((x) => x.id === goodSlot.key)!.at : '';
  const useDays = !!ww?.enough && [...ratioOf.values()].some((r) => r >= 1.15);
  if (!useDays) {
    // Even spread (same as the old plan dates), still skipping busy days when there is room.
    const free = cands.filter((d) => !taken.has(d));
    const pool = free.length >= n ? free : cands;
    return Array.from({ length: n }, (_, i) => ({ date: pool[Math.floor((i * pool.length) / n)]!, time, best: false }));
  }
  const rank = (d: string) => ratioOf.get(weekdayOf(d)) ?? 1;
  const order = [...cands].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
  const picked: string[] = [];
  const near = (d: string) => picked.some((p) => Math.abs(parse(p).getTime() - parse(d).getTime()) < 1.5 * 86400000);
  // 1st pass: free, best days, not next to each other (when there is room for that); then relax.
  for (const relax of [0, 1, 2]) {
    for (const d of order) {
      if (picked.length >= n) break;
      if (picked.includes(d)) continue;
      if (relax < 2 && taken.has(d)) continue;
      if (relax < 1 && n <= Math.ceil(cands.length / 2) && near(d)) continue;
      picked.push(d);
    }
  }
  return picked
    .slice(0, n)
    .sort()
    .map((d) => ({ date: d, time, best: rank(d) >= 1.15 }));
}

/* ── Google Calendar / .ics (no account needed: a prefilled link, or a file any calendar imports) ── */
const pad = (x: number) => String(x).padStart(2, '0');
const stamp = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
const addMinutes = (date: string, time: string, min: number) => {
  const d = new Date(`${date}T${time}:00`);
  d.setMinutes(d.getMinutes() + min);
  return { date: day(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};
const nextDay = (date: string) => {
  const d = parse(date);
  d.setDate(d.getDate() + 1);
  return day(d).replace(/-/g, '');
};

export interface CalEvent {
  title: string;
  date: string;
  time?: string;
  minutes?: number;
  details?: string;
}

/** A link that opens Google Calendar with the event filled in (the person still taps Save). */
export function googleCalendarLink(e: CalEvent) {
  const dates = e.time ? `${stamp(e.date, e.time)}/${(({ date, time }) => stamp(date, time))(addMinutes(e.date, e.time, e.minutes ?? 30))}` : `${e.date.replace(/-/g, '')}/${nextDay(e.date)}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title.slice(0, 200), dates, details: (e.details ?? '').slice(0, 1500) });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const icsText = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/[,;]/g, (m) => `\\${m}`);
/** Lines longer than 75 octets are folded, as the format asks. */
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join('\r\n');
};

/** An .ics file with these events, in local time (no time zone: the calendar app uses its own). */
export function icsFile(events: CalEvent[], uidSeed = 'kroopy') {
  const now = new Date();
  const dtstamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KROOPY//Plan//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  events.forEach((e, i) => {
    lines.push('BEGIN:VEVENT', `UID:${uidSeed}-${e.date}-${i}@kroopy`, `DTSTAMP:${dtstamp}`);
    if (e.time) {
      const end = addMinutes(e.date, e.time, e.minutes ?? 30);
      lines.push(`DTSTART:${stamp(e.date, e.time)}`, `DTEND:${stamp(end.date, end.time)}`);
    } else lines.push(`DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${nextDay(e.date)}`);
    lines.push(fold(`SUMMARY:${icsText(e.title)}`));
    if (e.details) lines.push(fold(`DESCRIPTION:${icsText(e.details)}`));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
