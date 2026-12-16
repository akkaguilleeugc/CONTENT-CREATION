/* ──────────────────────────────────────────────────────────────
   KROO in KROOPY — the calendar connection (read-only, through the secret iCal address).

   GET    /api/kroo/latest                           newest KROO for Windows installer (public, CDN-cached)
   GET    /api/kroo/calendar/events?from=&to=&tz=   { connected, provider?, events? }
   PUT    /api/kroo/calendar     { url, tz }          saves the address (encrypted) → { ok, provider, count }
   DELETE /api/kroo/calendar                         forgets it

   The address never comes back to the browser and is never logged (netlify/server/calendar.ts).
   ────────────────────────────────────────────────────────────── */
import type { Config, Context } from '@netlify/functions';
import { authenticate, limitIp } from '../server/auth';
import { calendarEvents, connectCalendar, disconnectCalendar } from '../server/calendar';
import { HttpError, body, fail, json } from '../server/http';
import { latestRelease } from '../server/krooRelease';
import { scopeStores } from '../server/store';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async (req: Request, ctx: Context) => {
  scopeStores(ctx.deploy?.context);
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/kroo/, '').replace(/\/+$/, '') || '/';
  const m = req.method;
  if (path === '/latest' && m === 'GET') return latestRelease();
  try {
    const s = await authenticate(req);
    if (path === '/calendar/events' && m === 'GET') {
      limitIp(ctx.ip, 120, 10 * 60_000);
      const from = url.searchParams.get('from') ?? '';
      const to = url.searchParams.get('to') ?? '';
      if (!DAY.test(from) || !DAY.test(to) || from > to) throw new HttpError(400, 'bad_request', 'Invalid dates.');
      if (Date.parse(to) - Date.parse(from) > 120 * 86_400_000) throw new HttpError(400, 'bad_request', 'At most 120 days.');
      return json(await calendarEvents(s.uid, from, to, url.searchParams.get('tz')));
    }
    if (path === '/calendar' && m === 'PUT') {
      limitIp(ctx.ip, 20, 10 * 60_000);
      const input = await body<{ url?: string; tz?: string }>(req, 10_000);
      return json(await connectCalendar(s.uid, input.url, input.tz));
    }
    if (path === '/calendar' && m === 'DELETE') {
      await disconnectCalendar(s.uid);
      return json({ ok: true });
    }
    return json({ error: 'Not found', code: 'not_found' }, { status: 404 });
  } catch (e) {
    return fail(e);
  }
};

export const config: Config = { path: ['/api/kroo', '/api/kroo/*'] };
