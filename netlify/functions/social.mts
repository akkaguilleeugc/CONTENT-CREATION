/* ──────────────────────────────────────────────────────────────
   Connected accounts (read-only): Instagram, YouTube, TikTok.

   GET    /api/social/status              which networks are set up + your connected accounts
   POST   /api/social/:network/start      → { url } to sign in with the network
   GET    /api/social/:network/callback   the network sends the person back here (302 → Settings)
   POST   /api/social/sync                import the latest numbers now (at most every 10 minutes)
   DELETE /api/social/:network/:id        disconnect (the saved tokens are deleted)
   ────────────────────────────────────────────────────────────── */
import type { Config, Context } from '@netlify/functions';
import { authenticate, limitIp } from '../server/auth';
import { entitlement, socialLimits } from '../server/entitlements';
import { HttpError, fail, json } from '../server/http';
import { authorizeUrl, configuredNetworks, disconnect, exchangeCode, isNetwork, listAccounts, makeState, readState, saveConnection, syncAccount, toPublic, type Network } from '../server/social';
import { scopeStores } from '../server/store';

const SYNC_EVERY = 10 * 60_000;

async function session(req: Request) {
  const s = await authenticate(req);
  return { uid: s.uid, renewed: s.renewed };
}
const withToken = (res: Response, renewed?: string) => {
  if (renewed) res.headers.set('x-kroopy-token', renewed);
  return res;
};

async function status(uid: string) {
  const ent = await entitlement(uid);
  const accounts = (await listAccounts(uid)).map(toPublic).sort((a, b) => a.connectedAt - b.connectedAt);
  return { configured: configuredNetworks(), accounts, limits: socialLimits(ent.plan), plan: ent.plan };
}

const back = (origin: string, q: Record<string, string>) =>
  new Response(null, { status: 302, headers: { location: `${origin}/settings?${new URLSearchParams(q)}#integrations`, 'cache-control': 'no-store' } });

async function callback(req: Request, ctx: Context, network: Network) {
  const url = new URL(req.url);
  const origin = url.origin;
  // The person said no, or the network reported a problem.
  if (url.searchParams.get('error') || url.searchParams.get('error_code')) return back(origin, { social_error: 'denied', network });
  const code = url.searchParams.get('code');
  if (!code) return back(origin, { social_error: 'failed', network });
  try {
    limitIp(ctx.ip, 30, 10 * 60_000);
    const uid = await readState(url.searchParams.get('state') || '', network);
    const ent = await entitlement(uid);
    const lim = socialLimits(ent.plan);
    const { tokens, profile } = await exchangeCode(network, origin, code);
    const acc = await saveConnection(uid, network, tokens, profile, lim.accountsPerNetwork);
    // First import right away (the page shows the numbers as soon as it opens).
    ctx.waitUntil(syncAccount(uid, acc, lim.historyDays).catch((e) => console.error('[kroopy-social] first sync', network, (e as Error).message)));
    return back(origin, { connected: network });
  } catch (e) {
    const limit = e instanceof HttpError && e.message === 'limit';
    if (!limit) console.error('[kroopy-social] callback', network, (e as Error).message);
    return back(origin, { social_error: limit ? 'limit' : e instanceof HttpError && e.status === 400 ? 'expired' : 'failed', network });
  }
}

async function syncAll(uid: string) {
  const ent = await entitlement(uid);
  const lim = socialLimits(ent.plan);
  const accounts = await listAccounts(uid);
  let imported = 0;
  let errors = 0;
  let waited = 0;
  for (const acc of accounts) {
    if (acc.lastSync && Date.now() - acc.lastSync < SYNC_EVERY && !acc.lastError) {
      waited++;
      continue;
    }
    try {
      imported += (await syncAccount(uid, acc, lim.historyDays)).imported;
    } catch {
      errors++;
    }
  }
  return { imported, errors, waited };
}

export default async (req: Request, ctx: Context) => {
  scopeStores(ctx.deploy?.context);
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  const m = req.method;
  const parts = path.split('/').slice(3); // after /api/social
  try {
    if (parts[0] && parts[1] === 'callback' && m === 'GET') {
      if (!isNetwork(parts[0])) return json({ error: 'Not found', code: 'not_found' }, { status: 404 });
      return await callback(req, ctx, parts[0]);
    }
    const s = await session(req);
    if (path === '/api/social/status' && m === 'GET') return withToken(json(await status(s.uid)), s.renewed);
    if (path === '/api/social/sync' && m === 'POST') {
      limitIp(ctx.ip, 20, 10 * 60_000);
      const r = await syncAll(s.uid);
      return withToken(json({ ...r, ...(await status(s.uid)) }), s.renewed);
    }
    if (parts.length === 2 && parts[1] === 'start' && m === 'POST') {
      const network = parts[0]!;
      if (!isNetwork(network)) throw new HttpError(404, 'not_found', 'Not found');
      if (!configuredNetworks()[network]) throw new HttpError(503, 'bad_request', 'This network isn’t set up on this KROOPY yet.');
      limitIp(ctx.ip, 20, 10 * 60_000);
      const origin = new URL(req.url).origin;
      return withToken(json({ url: authorizeUrl(network, origin, await makeState(s.uid, network)) }), s.renewed);
    }
    if (parts.length === 2 && m === 'DELETE') {
      const [network, id] = parts as [string, string];
      if (!isNetwork(network) || !/^[\w.-]{1,120}$/.test(id)) throw new HttpError(400, 'bad_request', 'Invalid account.');
      await disconnect(s.uid, network, decodeURIComponent(id));
      return withToken(json(await status(s.uid)), s.renewed);
    }
    return json({ error: 'Not found', code: 'not_found' }, { status: 404 });
  } catch (e) {
    return fail(e);
  }
};

export const config: Config = { path: '/api/social/*' };
