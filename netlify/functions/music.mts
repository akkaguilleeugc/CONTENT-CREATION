/* ──────────────────────────────────────────────────────────────
   Music in KROOPY — your Spotify playlists for each moment (study, workout, recording…).

   GET /api/music/meta?url=<Spotify link>   → { kind, id, uri, url, title?, cover? }
       Reads the link (short links like spotify.link/… are followed here) and asks Spotify's public
       oEmbed for the name and cover. Only Spotify's own addresses are ever fetched.
   GET /api/music/config                    → { remote, clientId? }
       Full control (next, previous, volume… of your Spotify app) needs a Spotify developer app, and
       Spotify only lets 5 people use one (Development Mode). So it's offered only to the accounts in
       KROOPY_ADMIN_EMAILS or SPOTIFY_USERS (Netlify env), when SPOTIFY_CLIENT_ID is set.
       The Client ID is public by design (it travels in every Spotify sign-in address); there's no secret.

   Nothing here plays music: the official Spotify player does, in the browser.
   ────────────────────────────────────────────────────────────── */
import type { Config, Context } from '@netlify/functions';
import { authenticate, limitIp, normEmail } from '../server/auth';
import { isAdmin, loadAccount } from '../server/entitlements';
import { HttpError, fail, json } from '../server/http';
import { parseSpotify, SHORT_HOSTS, shortLink, type SpotifyRef } from '../../src/lib/spotifyLink';

const mock = () => Netlify.env.get('KROOPY_MUSIC_MOCK') === '1';
const TIMEOUT = 6000;

/** Follows spotify.link / spoti.fi to the open.spotify.com address (at most 4 hops). */
async function resolveShort(start: string): Promise<SpotifyRef | null> {
  if (mock()) return start.includes('broken') ? null : parseSpotify('https://open.spotify.com/playlist/37i9dQZF1DX8NTLI2TtZa6');
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT), headers: { 'user-agent': 'Mozilla/5.0 (compatible; KROOPY)' } });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      const next = new URL(loc, url).href;
      const ref = parseSpotify(next);
      if (ref) return ref;
      const short = shortLink(next);
      if (!short) return null;
      url = short;
      continue;
    }
    if (!res.ok) return null;
    // Some short links answer with a page that sends you on with a script: find the address in it.
    const text = (await res.text()).slice(0, 300_000);
    const found = text.match(/https:\/\/open\.spotify\.com\/[A-Za-z0-9/_-]+/g) ?? [];
    for (const f of found) {
      const ref = parseSpotify(f);
      if (ref) return ref;
    }
    return null;
  }
  return null;
}

const COVER_HOST = /(?:^|\.)(?:scdn\.co|spotifycdn\.com)$/i;

/** Name and cover from Spotify's public oEmbed (no account, no key). */
async function oembed(ref: SpotifyRef): Promise<{ title?: string; cover?: string }> {
  if (mock()) return { title: `Test ${ref.kind} ${ref.id.slice(0, 4)}`, cover: 'https://i.scdn.co/image/ab67706f00000002test' };
  try {
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(ref.url)}`, { signal: AbortSignal.timeout(TIMEOUT), headers: { accept: 'application/json' } });
    if (!res.ok) return {};
    const d = (await res.json()) as { title?: unknown; thumbnail_url?: unknown };
    const title = typeof d.title === 'string' ? d.title.trim().slice(0, 120) : undefined;
    let cover: string | undefined;
    if (typeof d.thumbnail_url === 'string') {
      try {
        const u = new URL(d.thumbnail_url);
        if (u.protocol === 'https:' && COVER_HOST.test(u.hostname)) cover = u.href.slice(0, 400);
      } catch {
        /* not an address */
      }
    }
    return { title: title || undefined, cover };
  } catch {
    return {};
  }
}

async function meta(url: URL) {
  const input = (url.searchParams.get('url') ?? '').slice(0, 2000);
  let ref = parseSpotify(input);
  if (!ref) {
    const short = shortLink(input);
    if (!short) throw new HttpError(400, 'bad_request', 'That isn’t a Spotify link.');
    try {
      ref = await resolveShort(short);
    } catch {
      ref = null;
    }
    if (!ref) throw new HttpError(400, 'bad_request', `Couldn’t open that ${SHORT_HOSTS[0]} link. Open it, then copy the open.spotify.com address.`);
  }
  return json({ ...ref, ...(await oembed(ref)) }, { headers: { 'cache-control': 'public, max-age=3600' } });
}

const CLIENT_ID = /^[A-Za-z0-9]{32}$/;
const allowed = () =>
  new Set(
    (Netlify.env.get('SPOTIFY_USERS') || '')
      .split(',')
      .map(normEmail)
      .filter(Boolean),
  );

async function remoteConfig(req: Request) {
  const clientId = (Netlify.env.get('SPOTIFY_CLIENT_ID') || '').trim();
  if (!CLIENT_ID.test(clientId)) return json({ remote: false });
  let email = '';
  let admin = false;
  try {
    const s = await authenticate(req);
    const a = await loadAccount(s.uid);
    email = a ? normEmail(a.email) : '';
    admin = isAdmin(a);
  } catch {
    return json({ remote: false });
  }
  if (!admin && !allowed().has(email)) return json({ remote: false });
  return json({ remote: true, clientId });
}

export default async (req: Request, ctx: Context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/music/, '').replace(/\/+$/, '') || '/';
  try {
    if (req.method !== 'GET') throw new HttpError(405, 'bad_request', 'Use GET.');
    if (path === '/meta') {
      limitIp(ctx.ip, 60, 10 * 60_000);
      return await meta(url);
    }
    if (path === '/config') return await remoteConfig(req);
    return json({ error: 'Not found', code: 'not_found' }, { status: 404 });
  } catch (e) {
    return fail(e);
  }
};

export const config: Config = { path: ['/api/music', '/api/music/*'] };
