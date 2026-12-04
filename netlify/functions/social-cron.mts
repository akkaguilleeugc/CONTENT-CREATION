/* Imports the latest numbers of every connected account once a day.
   Runs hourly and only syncs accounts last synced more than 20 hours ago, oldest first, for ~20 seconds
   per run (scheduled functions have a short time limit) — so the work spreads over the day. */
import type { Config, Context } from '@netlify/functions';
import { entitlement, socialLimits } from '../server/entitlements';
import { type SocialAccount, syncAccount } from '../server/social';
import { scopeStores, socialStore } from '../server/store';

const DUE = 20 * 60 * 60_000;
const BUDGET = 20_000;

export default async (_req: Request, ctx: Context) => {
  scopeStores(ctx.deploy?.context);
  const started = Date.now();
  const store = socialStore();
  const { blobs } = await store.list();
  const due: { key: string; s: number }[] = [];
  for (let i = 0; i < blobs.length; i += 25) {
    const metas = await Promise.all(blobs.slice(i, i + 25).map(async (b) => ({ key: b.key, s: Number((await store.getMetadata(b.key))?.metadata.s || 0) })));
    due.push(...metas.filter((m) => started - m.s > DUE));
  }
  due.sort((a, b) => a.s - b.s);
  let synced = 0;
  let failed = 0;
  for (const { key } of due) {
    if (Date.now() - started > BUDGET) break;
    const [uid, network, id] = key.split('/');
    if (!uid || !network || !id) continue;
    try {
      const acc = (await store.get(key, { type: 'json' })) as SocialAccount | null;
      if (!acc) continue;
      await syncAccount(uid, acc, socialLimits((await entitlement(uid)).plan).historyDays);
      synced++;
    } catch (e) {
      failed++;
      console.error('[kroopy-social] daily sync', network, (e as Error).message);
    }
  }
  if (synced || failed) console.log(`[kroopy-social] synced ${synced}, failed ${failed}, still due ${Math.max(0, due.length - synced - failed)}`);
};

export const config: Config = { schedule: '17 * * * *' };
