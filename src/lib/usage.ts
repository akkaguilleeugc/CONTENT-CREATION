/* Anonymous usage statistics — only when the person said yes (Settings → Privacy, or the first notice).
   No identifiers of any kind are sent: no account, no device id, no IP stored. What leaves the device:
   • once a day «someone was active today», with the week they started using KROOPY (for retention);
   • once a week the same for the week;
   • how many times a few product events happened today (e.g. idea_created: 3).
   The server only adds these to daily totals (netlify/server/metrics.ts). */
import { startOfWeek } from 'date-fns';
import { isExternalApply, useStore } from '@/lib/store';
import { toDateStr, todayStr } from '@/lib/utils';

export type UsageEvent =
  | 'app_open'
  | 'onboarding_done'
  | 'plan_generated'
  | 'plan_applied'
  | 'idea_created'
  | 'voice_idea'
  | 'video_created'
  | 'video_published'
  | 'ai_message'
  | 'teleprompter'
  | 'week_card_shared'
  | 'referral_shared'
  | 'social_connected'
  | 'feedback_sent'
  | 'coach_done'
  | 'coach_project'
  | 'net_plan';

const KEY = 'kroopy:usage';
interface Local {
  /** Week (Monday, yyyy-MM-dd) of the first day KROOPY was used on this device. */
  cohort: string;
  lastDay?: string;
  lastWeek?: string;
  day: string;
  events: Record<string, number>;
}

const week = (d = new Date()) => toDateStr(startOfWeek(d, { weekStartsOn: 1 }));
const read = (): Local => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as Local | null;
    if (v?.cohort) return v;
  } catch {
    /* ignore */
  }
  return { cohort: week(), day: todayStr(), events: {} };
};
const write = (v: Local) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
};

const allowed = () => useStore.getState().settings.usageStats === true;

/** Counts a product event (kept on the device until the next send). */
export function track(name: UsageEvent) {
  if (!allowed()) return;
  const v = read();
  if (v.day !== todayStr()) void flush();
  const cur = read();
  cur.events[name] = (cur.events[name] ?? 0) + 1;
  write(cur);
  schedule();
}

let timer: ReturnType<typeof setTimeout> | null = null;
const schedule = (ms = 30_000) => {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, ms);
};

let sending = false;
const merge = (a: Record<string, number>, b: Record<string, number>) => {
  for (const [k, n] of Object.entries(b)) a[k] = (a[k] ?? 0) + n;
  return a;
};

export async function flush(beacon = false) {
  if (!allowed() || sending || !navigator.onLine) return;
  const v = read();
  const today = todayStr();
  const thisWeek = week();
  const payloads: object[] = [];
  // Events counted on an earlier day are sent under that day.
  if (v.day !== today && Object.keys(v.events).length) payloads.push({ day: v.day, cohort: v.cohort, active: false, weekly: false, week: thisWeek, events: v.events });
  const todays = v.day === today ? v.events : {};
  const active = v.lastDay !== today;
  const weekly = v.lastWeek !== thisWeek;
  if (active || weekly || Object.keys(todays).length) payloads.push({ day: today, cohort: v.cohort, active, weekly, week: thisWeek, events: todays });
  if (!payloads.length) return;
  // Take the counts off the device first; put them back if sending fails.
  write({ ...v, lastDay: today, lastWeek: thisWeek, day: today, events: {} });
  const restore = () => {
    const cur = read();
    write({ ...cur, lastDay: v.lastDay, lastWeek: v.lastWeek, day: today, events: merge(merge({ ...cur.events }, v.day !== today ? v.events : {}), todays) });
  };
  if (beacon && navigator.sendBeacon) {
    for (const p of payloads) if (!navigator.sendBeacon('/api/growth/m', new Blob([JSON.stringify(p)], { type: 'application/json' }))) return restore();
    return;
  }
  sending = true;
  try {
    for (const p of payloads) {
      const res = await fetch('/api/growth/m', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p), keepalive: true });
      if (!res.ok) throw new Error(String(res.status));
    }
  } catch {
    restore();
  } finally {
    sending = false;
  }
}

let started = false;
/** Starts the daily «active» ping; call once after the app has loaded. */
export function startUsage() {
  if (started) return;
  started = true;
  const v = read();
  write(v); // fixes the cohort on first run
  if (allowed()) {
    track('app_open');
    void flush();
  }
  useStore.subscribe((s, prev) => {
    if (s.rev !== prev.rev && !isExternalApply()) {
      if (s.ideas.length > prev.ideas.length) track('idea_created');
      if (s.projects.length > prev.projects.length) track('video_created');
    }
    if (s.settings.usageStats && !prev.settings.usageStats) void flush();
    if (!s.settings.usageStats && prev.settings.usageStats) write({ ...read(), events: {} });
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush(true));
}
