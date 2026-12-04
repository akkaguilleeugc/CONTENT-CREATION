/* Plans (Free / Pro), invites and feedback — client side of netlify/functions/growth.mts. */
import { aiToken } from '@/lib/ai';

const REF_KEY = 'kroopy:ref';
const REF_DAYS = 30;

export const normRef = (c: unknown) =>
  String(c ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);

/** Keeps an invite code from a link (/?ref=CODE) until an account is created on this device. */
export function captureReferral(code: string | null) {
  const c = normRef(code);
  if (c.length < 6) return;
  try {
    localStorage.setItem(REF_KEY, JSON.stringify({ c, at: Date.now() }));
  } catch {
    /* ignore */
  }
}
export function pendingRef(): string | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(REF_KEY) || 'null') as { c: string; at: number } | null;
    if (v && Date.now() - v.at < REF_DAYS * 86_400_000) return v.c;
  } catch {
    /* ignore */
  }
  return undefined;
}
export function clearRef() {
  try {
    localStorage.removeItem(REF_KEY);
  } catch {
    /* ignore */
  }
}

export interface GrowthMe {
  plan: 'free' | 'pro';
  proUntil: number | null;
  admin: boolean;
  ref: string;
  referrals: number;
  maxReferrals: number;
  friendDays: number;
  inviterDays: number;
  limits: { daily: number; monthly: number };
  social: { accountsPerNetwork: number; historyDays: number };
}

async function call<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const token = auth ? aiToken() : null;
  const res = await fetch(path, {
    ...init,
    cache: 'no-store',
    headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}

export const growthMe = () => call<GrowthMe>('/api/growth/me');
export const inviteLink = (code: string) => `${location.origin}/?ref=${encodeURIComponent(code)}`;

export function sendFeedback(rating: 1 | 2 | 3 | null, text: string, context: string) {
  return call<{ ok: boolean }>('/api/growth/feedback', { method: 'POST', body: JSON.stringify({ rating, text, context, lang: document.documentElement.lang, path: location.pathname }) });
}

/* ── owner-only statistics ── */
export interface AdminStats {
  days: { day: string; actives: number; events: Record<string, number>; signups: number; referrals: number }[];
  weeks: { week: string; actives: number; cohorts: Record<string, number> }[];
  accounts: { total: number; pro: number; referred: number };
  feedback: { at: number; rating: number | null; text: string; context: string; lang: string; signedIn: boolean }[];
}
export const adminStats = () => call<AdminStats>('/api/admin/stats');
