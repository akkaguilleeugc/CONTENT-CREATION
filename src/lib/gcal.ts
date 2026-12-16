/* Google Calendar (or Outlook / iCloud) in KROOPY, read-only, through the calendar's secret iCal address.
   The address is a password: it is sent once to the KROOPY cloud, kept there for your account only, and
   never shown again. The cloud reads the calendar and returns the events; they're cached here. */
import { create } from 'zustand';
import { aiToken } from './ai';

export interface GEvent {
  id: string;
  title: string;
  /** yyyy-MM-dd (first day) */
  date: string;
  /** last day, for events of several days */
  endDate?: string;
  startTime?: string;
  endTime?: string;
  allDay: boolean;
  location?: string;
}
interface GcalState {
  /** null = not checked yet */
  connected: boolean | null;
  /** «Google», «Outlook», «iCloud» */
  provider?: string;
  events: GEvent[];
  from?: string;
  to?: string;
  fetchedAt: number;
  error: string;
  loading: boolean;
  /** the account these events belong to */
  uid?: string;
}
const CACHE = 'kroopy:gcal';
/** The signed-in account, read from the stored session (no import of the sync engine). */
const sessionUid = (): string | undefined => {
  try {
    return (JSON.parse(localStorage.getItem('kroopy-cloud-session') || 'null') as { user?: { id?: string } } | null)?.user?.id;
  } catch {
    return undefined;
  }
};
const cached = (): Partial<GcalState> => {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || '{}') as Partial<GcalState>;
    // Another account's calendar is never shown.
    return c.uid && c.uid === sessionUid() ? c : {};
  } catch {
    return {};
  }
};
export const useGcal = create<GcalState>(() => ({ connected: null, events: [], fetchedAt: 0, error: '', loading: false, ...cached() }));

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = aiToken();
  if (!t) throw new Error('signin');
  const res = await fetch(`/api/kroo${path}`, { ...init, headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const j = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(j.error || `${res.status}`);
  return j;
}

const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return '';
  }
};
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Fetches 2 weeks back and 6 weeks ahead. Cached for 10 minutes unless `force`. */
export async function refreshGcal(force = false) {
  let st = useGcal.getState();
  if (st.loading || !aiToken()) return;
  if (st.uid && st.uid !== sessionUid()) {
    forgetGcalCache();
    st = useGcal.getState();
  }
  if (!force && st.connected === false) return;
  if (!force && Date.now() - st.fetchedAt < 10 * 60_000 && st.connected !== null) return;
  useGcal.setState({ loading: true });
  try {
    const now = new Date();
    const from = day(new Date(now.getTime() - 14 * 86_400_000));
    const to = day(new Date(now.getTime() + 42 * 86_400_000));
    const r = await call<{ connected: boolean; provider?: string; events?: GEvent[] }>(`/calendar/events?from=${from}&to=${to}&tz=${encodeURIComponent(tz())}`);
    const next = { connected: r.connected, provider: r.provider, events: r.events ?? [], from, to, fetchedAt: Date.now(), error: '', uid: sessionUid() };
    useGcal.setState(next);
    try {
      localStorage.setItem(CACHE, JSON.stringify(next));
    } catch {
      /* full */
    }
  } catch (e) {
    useGcal.setState({ error: (e as Error).message, fetchedAt: Date.now() });
  } finally {
    useGcal.setState({ loading: false });
  }
}

export async function connectGcal(url: string) {
  const r = await call<{ ok: boolean; provider: string; count: number }>('/calendar', { method: 'PUT', body: JSON.stringify({ url, tz: tz() }) });
  await refreshGcal(true);
  return r;
}
export async function disconnectGcal() {
  await call('/calendar', { method: 'DELETE' });
  const next = { connected: false, events: [], fetchedAt: Date.now(), error: '', provider: undefined };
  useGcal.setState(next);
  try {
    localStorage.removeItem(CACHE);
  } catch {
    /* ignore */
  }
}
export function forgetGcalCache() {
  useGcal.setState({ connected: null, events: [], fetchedAt: 0, error: '', provider: undefined, uid: undefined });
  try {
    localStorage.removeItem(CACHE);
  } catch {
    /* ignore */
  }
}

/** Events that touch [a, b] (yyyy-MM-dd). */
export function gcalBetween(a: string, b: string, list = useGcal.getState().events): GEvent[] {
  return list.filter((e) => e.date <= b && (e.endDate ?? e.date) >= a);
}
