/* ──────────────────────────────────────────────────────────────
   Growth: plans, invites, feedback and anonymous usage totals.

   GET  /api/growth/me          (signed in) plan, Pro until, invite code
   POST /api/growth/m           anonymous usage totals (no auth, no ids)
   POST /api/growth/feedback    { rating, text, context } (account optional)
   GET  /api/admin/stats        owner only (KROOPY_ADMIN_EMAILS)
   POST /api/admin/grant        owner only: { email, days } → Pro days
   ────────────────────────────────────────────────────────────── */
import type { Config, Context } from '@netlify/functions';
import { type Account, accountKey, authenticate, emailKey, limitIp, normEmail } from '../server/auth';
import { ensureRefCode, entitlementOf, limitsFor, loadAccount, REF, socialLimits } from '../server/entitlements';
import { HttpError, body, fail, json } from '../server/http';
import { readTotals, recordUsageTotals, saveFeedback, type UsageIn } from '../server/metrics';
import { scopeStores, usersStore } from '../server/store';

async function me(req: Request) {
  const s = await authenticate(req);
  const a = await loadAccount(s.uid);
  if (!a) throw new HttpError(401, 'account_gone', 'This account no longer exists.');
  const ent = entitlementOf(a);
  const ref = await ensureRefCode(a);
  const res = json({
    ...ent,
    ref,
    referrals: a.referrals ?? 0,
    maxReferrals: REF.maxCredits,
    friendDays: REF.friendDays,
    inviterDays: REF.inviterDays,
    limits: limitsFor(ent.plan),
    social: socialLimits(ent.plan),
  });
  if (s.renewed) res.headers.set('x-kroopy-token', s.renewed);
  return res;
}

async function feedback(req: Request, ctx: Context) {
  limitIp(ctx.ip, 10, 60 * 60_000);
  const signedIn = !!(await authenticate(req).catch(() => null));
  const fb = await body<{ rating?: unknown; text?: unknown; context?: unknown; lang?: unknown }>(req, 20_000);
  const rating = [1, 2, 3].includes(Number(fb.rating)) ? Number(fb.rating) : null;
  const text = String(fb.text ?? '').trim().slice(0, 2000);
  if (!text && rating === null) throw new HttpError(400, 'bad_request', 'Write something first.');
  await saveFeedback({ rating, text, context: String(fb.context ?? '').slice(0, 40), lang: String(fb.lang ?? '').slice(0, 8), signedIn });
  return json({ ok: true });
}

async function admin(req: Request) {
  const s = await authenticate(req);
  const a = await loadAccount(s.uid);
  if (!a || !entitlementOf(a).admin) throw new HttpError(404, 'not_found', 'Not found');
  return a;
}

async function stats(req: Request) {
  await admin(req);
  const [totals, accounts] = await Promise.all([readTotals(30), accountTotals()]);
  return json({ ...totals, accounts });
}

async function accountTotals() {
  const users = usersStore();
  const { blobs } = await users.list({ prefix: 'u/' });
  const keys = blobs.map((b) => b.key).slice(0, 3000);
  let pro = 0;
  let referred = 0;
  for (let i = 0; i < keys.length; i += 25) {
    const batch = (await Promise.all(keys.slice(i, i + 25).map((k) => users.get(k, { type: 'json' })))) as (Account | null)[];
    for (const a of batch) {
      if (!a) continue;
      if (entitlementOf(a).plan === 'pro') pro++;
      if (a.referredBy) referred++;
    }
  }
  return { total: blobs.length, pro, referred };
}

async function grant(req: Request) {
  await admin(req);
  const { email, days } = await body<{ email?: string; days?: number }>(req, 5_000);
  const d = Math.round(Number(days));
  if (!Number.isFinite(d) || d < -3650 || d > 3650) throw new HttpError(400, 'bad_request', 'Days must be between -3650 and 3650.');
  const idx = (await usersStore().get(emailKey(normEmail(email)), { type: 'json' })) as { uid: string } | null;
  const target = idx ? await loadAccount(idx.uid) : null;
  if (!target) throw new HttpError(404, 'not_found', 'No account with that email.');
  target.proUntil = Math.max(target.proUntil ?? 0, Date.now()) + d * 86_400_000;
  if (target.proUntil <= Date.now()) delete target.proUntil;
  await usersStore().setJSON(accountKey(target.uid), target);
  return json({ ok: true, proUntil: target.proUntil ?? null });
}

export default async (req: Request, ctx: Context) => {
  scopeStores(ctx.deploy?.context);
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  const m = req.method;
  try {
    if (path === '/api/growth/m' && m === 'POST') {
      limitIp(ctx.ip, 120, 10 * 60_000);
      await recordUsageTotals(await body<UsageIn>(req, 10_000));
      return json({ ok: true });
    }
    if (path === '/api/growth/me' && m === 'GET') return await me(req);
    if (path === '/api/growth/feedback' && m === 'POST') return await feedback(req, ctx);
    if (path === '/api/admin/stats' && m === 'GET') return await stats(req);
    if (path === '/api/admin/grant' && m === 'POST') return await grant(req);
    return json({ error: 'Not found', code: 'not_found' }, { status: 404 });
  } catch (e) {
    return fail(e);
  }
};

export const config: Config = { path: ['/api/growth/*', '/api/admin/*'] };
