/* ──────────────────────────────────────────────────────────────
   Anonymous usage totals. Nothing here identifies a person: the app
   sends «active today/this week» + the week it was first used
   (cohort) + how many times a few events happened; the server only
   adds them to totals. Writes are spread over a few shards per day so
   many devices can write at once without conflicts.

   d/<day>/<shard>   { actives, events{name:n}, signups, referrals }
   w/<week>/<shard>  { actives, cohorts{week:n} }
   fb/<time>-<rand>  feedback (rating, text, context, lang)
   ────────────────────────────────────────────────────────────── */
import { randomBytes } from 'node:crypto';
import { HttpError } from './http';
import { metricsStore, updateJSON } from './store';

const SHARDS = 6;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const EVENT_RE = /^[a-z_]{2,32}$/;

interface DayTotals {
  actives: number;
  events: Record<string, number>;
  signups: number;
  referrals: number;
}
interface WeekTotals {
  actives: number;
  cohorts: Record<string, number>;
}

const shard = () => Math.floor(Math.random() * SHARDS);
const near = (day: string, maxDays: number) => DAY_RE.test(day) && Math.abs(Date.parse(`${day}T12:00:00Z`) - Date.now()) < maxDays * 86_400_000;

export interface UsageIn {
  day?: string;
  week?: string;
  cohort?: string;
  active?: boolean;
  weekly?: boolean;
  events?: Record<string, unknown>;
}

export async function recordUsageTotals(input: UsageIn) {
  const day = String(input.day ?? '');
  if (!near(day, 3)) throw new HttpError(400, 'bad_request', 'Invalid day.');
  const events: Record<string, number> = {};
  for (const [k, v] of Object.entries(input.events ?? {}).slice(0, 30)) {
    const n = Math.floor(Number(v));
    if (EVENT_RE.test(k) && n > 0) events[k] = Math.min(n, 500);
  }
  const cohort = String(input.cohort ?? '');
  const week = String(input.week ?? '');
  const writes: Promise<unknown>[] = [];
  if (input.active || Object.keys(events).length)
    writes.push(
      updateJSON<DayTotals, void>(metricsStore(), `d/${day}/${shard()}`, () => ({ actives: 0, events: {}, signups: 0, referrals: 0 }), (t) => {
        if (input.active) t.actives += 1;
        for (const [k, n] of Object.entries(events)) t.events[k] = (t.events[k] ?? 0) + n;
      }),
    );
  if (input.weekly && near(week, 10) && DAY_RE.test(cohort) && cohort <= week && cohort >= '2026-01-01')
    writes.push(
      updateJSON<WeekTotals, void>(metricsStore(), `w/${week}/${shard()}`, () => ({ actives: 0, cohorts: {} }), (t) => {
        t.actives += 1;
        t.cohorts[cohort] = (t.cohorts[cohort] ?? 0) + 1;
      }),
    );
  await Promise.all(writes);
}

/** Server-side counts (sign-ups, referrals) — by UTC day. */
export async function countServer(fields: ('signups' | 'referrals')[]) {
  const day = new Date().toISOString().slice(0, 10);
  await updateJSON<DayTotals, void>(metricsStore(), `d/${day}/${shard()}`, () => ({ actives: 0, events: {}, signups: 0, referrals: 0 }), (t) => {
    for (const f of fields) t[f] = (t[f] ?? 0) + 1;
  });
}

export async function saveFeedback(fb: { rating: number | null; text: string; context: string; lang: string; signedIn: boolean }) {
  const at = Date.now();
  await metricsStore().setJSON(`fb/${new Date(at).toISOString()}-${randomBytes(3).toString('hex')}`, { ...fb, at });
}

/* ── owner's view ── */
async function sumPrefix<T>(prefix: string, add: (acc: T, v: T) => void, empty: () => T): Promise<T> {
  const store = metricsStore();
  const { blobs } = await store.list({ prefix });
  const acc = empty();
  const values = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' }) as Promise<T | null>));
  for (const v of values) if (v) add(acc, v);
  return acc;
}

export async function readTotals(days = 30) {
  const out: { day: string; actives: number; events: Record<string, number>; signups: number; referrals: number }[] = [];
  const now = Date.now();
  const dayList = Array.from({ length: days }, (_, i) => new Date(now - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10));
  const dayTotals = await Promise.all(
    dayList.map((day) =>
      sumPrefix<DayTotals>(
        `d/${day}/`,
        (a, v) => {
          a.actives += v.actives ?? 0;
          a.signups += v.signups ?? 0;
          a.referrals += v.referrals ?? 0;
          for (const [k, n] of Object.entries(v.events ?? {})) a.events[k] = (a.events[k] ?? 0) + n;
        },
        () => ({ actives: 0, events: {}, signups: 0, referrals: 0 }),
      ),
    ),
  );
  dayList.forEach((day, i) => out.push({ day, ...dayTotals[i]! }));

  const { blobs } = await metricsStore().list({ prefix: 'w/' });
  const weekKeys = Array.from(new Set(blobs.map((b) => b.key.split('/')[1]!))).sort().slice(-12);
  const weeks = await Promise.all(
    weekKeys.map(async (week) => ({
      week,
      ...(await sumPrefix<WeekTotals>(
        `w/${week}/`,
        (a, v) => {
          a.actives += v.actives ?? 0;
          for (const [k, n] of Object.entries(v.cohorts ?? {})) a.cohorts[k] = (a.cohorts[k] ?? 0) + n;
        },
        () => ({ actives: 0, cohorts: {} }),
      )),
    })),
  );

  const fbList = (await metricsStore().list({ prefix: 'fb/' })).blobs.map((b) => b.key).sort().slice(-100).reverse();
  const feedback = (await Promise.all(fbList.map((k) => metricsStore().get(k, { type: 'json' })))).filter(Boolean);
  return { days: out, weeks, feedback };
}
