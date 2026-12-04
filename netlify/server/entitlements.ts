/* ──────────────────────────────────────────────────────────────
   Plans: Free and Pro. There are no payments yet — Pro is earned by
   inviting creators (referrals) or granted by the owner. The owner's
   accounts are listed by email in KROOPY_ADMIN_EMAILS (Netlify env,
   comma-separated) and always have Pro plus the private stats page.

   Free  · KROOPY AI within KROOPY_AI_DAILY_USD / KROOPY_AI_MONTHLY_USD
         · one connected account per network, 90 days of imported stats
   Pro   · KROOPY AI within KROOPY_AI_PRO_DAILY_USD / _MONTHLY_USD
         · up to 3 accounts per network, full history of imported stats

   Referral: a friend who signs up with your code gets 14 days of Pro;
   you get 30 more days — at most 6 credits in total and 3 per day.
   ────────────────────────────────────────────────────────────── */
import { randomBytes } from 'node:crypto';
import { type Account, accountKey, normEmail } from './auth';
import { usersStore } from './store';

export type PlanId = 'free' | 'pro';
export interface Entitlement {
  plan: PlanId;
  proUntil: number | null;
  admin: boolean;
}

const DAY = 86_400_000;
export const REF = { friendDays: 14, inviterDays: 30, maxCredits: 6, perDay: 3 };

const admins = () =>
  new Set(
    (Netlify.env.get('KROOPY_ADMIN_EMAILS') || '')
      .split(',')
      .map(normEmail)
      .filter(Boolean),
  );
export const isAdmin = (a: Pick<Account, 'email'> | null) => !!a && admins().has(normEmail(a.email));

export function entitlementOf(a: Account | null, now = Date.now()): Entitlement {
  const admin = isAdmin(a);
  const until = a?.proUntil && a.proUntil > now ? a.proUntil : null;
  return { plan: admin || until ? 'pro' : 'free', proUntil: until, admin };
}

export async function loadAccount(uid: string) {
  return (await usersStore().get(accountKey(uid), { type: 'json' })) as Account | null;
}
export const entitlement = async (uid: string) => entitlementOf(await loadAccount(uid));

const num = (k: string, d: number) => {
  const v = Number(Netlify.env.get(k));
  return Number.isFinite(v) && v > 0 ? v : d;
};
/** Per-account KROOPY AI limits (USD, estimated). The provider's own hard limit is the final stop. */
export function limitsFor(plan: PlanId) {
  return plan === 'pro'
    ? { daily: num('KROOPY_AI_PRO_DAILY_USD', 1), monthly: num('KROOPY_AI_PRO_MONTHLY_USD', 12) }
    : { daily: num('KROOPY_AI_DAILY_USD', 0.5), monthly: num('KROOPY_AI_MONTHLY_USD', 6) };
}
export const socialLimits = (plan: PlanId) => (plan === 'pro' ? { accountsPerNetwork: 3, historyDays: 3650 } : { accountsPerNetwork: 1, historyDays: 90 });

/* ── invite codes: 7 characters, no look-alikes; r/<CODE> → { uid } ── */
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const normRef = (c: unknown) =>
  String(c ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
const refKey = (code: string) => `r/${code}`;

/** The account's invite code, created the first time it's asked for. */
export async function ensureRefCode(a: Account): Promise<string> {
  if (a.ref) return a.ref;
  const users = usersStore();
  for (let i = 0; i < 8; i++) {
    const b = randomBytes(7);
    const code = Array.from(b, (x) => ALPHA[x % ALPHA.length]).join('');
    const { modified } = await users.setJSON(refKey(code), { uid: a.uid }, { onlyIfNew: true });
    if (!modified) continue;
    a.ref = code;
    await users.setJSON(accountKey(a.uid), a);
    return code;
  }
  throw new Error('could not create an invite code');
}

/** Applies an invite code to a brand-new account (`a` is saved by the caller). Never throws. */
export async function applyReferral(a: Account, rawCode: unknown, now = Date.now()) {
  try {
    const code = normRef(rawCode);
    if (code.length < 6) return false;
    const hit = (await usersStore().get(refKey(code), { type: 'json' })) as { uid: string } | null;
    if (!hit || hit.uid === a.uid) return false;
    const inviter = await loadAccount(hit.uid);
    if (!inviter) return false;
    a.referredBy = inviter.uid;
    a.proUntil = Math.max(a.proUntil ?? 0, now) + REF.friendDays * DAY;
    const recent = (inviter.refCredits ?? []).filter((t) => now - t < DAY);
    if ((inviter.referrals ?? 0) < REF.maxCredits && recent.length < REF.perDay) {
      inviter.referrals = (inviter.referrals ?? 0) + 1;
      inviter.refCredits = [...recent, now];
      inviter.proUntil = Math.max(inviter.proUntil ?? 0, now) + REF.inviterDays * DAY;
      await usersStore().setJSON(accountKey(inviter.uid), inviter);
    }
    return true;
  } catch (e) {
    console.warn('[kroopy] referral', (e as Error).message);
    return false;
  }
}
