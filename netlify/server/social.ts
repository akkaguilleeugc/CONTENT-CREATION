/* ──────────────────────────────────────────────────────────────
   Connected accounts: Instagram, YouTube and TikTok — read-only.

   Each network needs a developer app created by the site owner; its
   keys live only in Netlify's environment (never in the app or repo):
     Instagram  INSTAGRAM_APP_ID · INSTAGRAM_APP_SECRET   (Instagram API with Instagram Login)
                + INSTAGRAM_CONFIG_ID                     (Instagram API with Unified login: Meta app ID/secret
                                                           and the configuration ID; the only option for Meta
                                                           apps created since late October 2026)
     YouTube    GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET   (YouTube Data API v3 + YouTube Analytics API)
     TikTok     TIKTOK_CLIENT_KEY · TIKTOK_CLIENT_SECRET  (Login Kit + Display API)
   Redirect URI to register in each app: https://<site>/api/social/<network>/callback

   The person's tokens are encrypted (AES-256-GCM, key derived from the
   site secret) in kroopy-social. Once a day (and on «Sync now») the
   latest posts are imported into the person's own Analytics as records
   with source = network — the same rows every device syncs and Kroo
   reads. Follower counts are kept per day for growth charts.
   ────────────────────────────────────────────────────────────── */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { derivedKey } from './auth';
import { HttpError } from './http';
import { socialStore, updateState } from './store';

export const NETWORKS = ['instagram', 'youtube', 'tiktok'] as const;
export type Network = (typeof NETWORKS)[number];
export const isNetwork = (n: string): n is Network => (NETWORKS as readonly string[]).includes(n);

const env = (k: string) => Netlify.env.get(k) || '';
const IG_VERSION = () => env('INSTAGRAM_GRAPH_VERSION') || 'v24.0';
/** Unified login: Facebook Login for Business with a configuration; the Instagram calls go to graph.facebook.com. */
const IG_UNIFIED = () => !!env('INSTAGRAM_CONFIG_ID');
const FB = (path: string, q: Record<string, string>) => `https://graph.facebook.com/${IG_VERSION()}/${path}?${new URLSearchParams(q)}`;
export const configuredNetworks = (): Record<Network, boolean> => ({
  instagram: !!(env('INSTAGRAM_APP_ID') && env('INSTAGRAM_APP_SECRET')),
  youtube: !!(env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET')),
  tiktok: !!(env('TIKTOK_CLIENT_KEY') && env('TIKTOK_CLIENT_SECRET')),
});

/* ── stored account ── */
interface Tokens {
  access: string;
  refresh?: string;
  /** ms */
  expiresAt?: number;
  /** ms, when the access token was issued (Instagram refresh needs it ≥ 24 h old) */
  issuedAt: number;
  /** Instagram via Unified login: the Instagram professional account's id, read through graph.facebook.com */
  igId?: string;
}
export interface SocialAccount {
  network: Network;
  id: string;
  name: string;
  handle: string;
  avatar?: string;
  connectedAt: number;
  lastSync?: number;
  lastError?: string;
  /** yyyy-mm-dd → followers/subscribers */
  followers: Record<string, number>;
  posts?: number;
  /** encrypted Tokens */
  t: string;
}
export type PublicAccount = Omit<SocialAccount, 't'>;
export const accountKey = (uid: string, network: Network, id: string) => `${uid}/${network}/${id}`;

/* ── encryption of tokens ── */
async function seal(tokens: Tokens) {
  const key = await derivedKey('social-tokens-v1');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(tokens), 'utf8'), c.final()]);
  return `v1.${iv.toString('base64url')}.${c.getAuthTag().toString('base64url')}.${data.toString('base64url')}`;
}
async function open(sealed: string): Promise<Tokens> {
  const [v, iv, tag, data] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('bad token box');
  const d = createDecipheriv('aes-256-gcm', await derivedKey('social-tokens-v1'), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8')) as Tokens;
}

/* ── OAuth state: signed, 15 minutes, bound to the account ── */
export async function makeState(uid: string, network: Network) {
  const body = Buffer.from(JSON.stringify({ u: uid, n: network, e: Date.now() + 15 * 60_000, r: randomBytes(8).toString('hex') })).toString('base64url');
  const sig = createHmac('sha256', await derivedKey('social-state-v1')).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export async function readState(state: string, network: Network): Promise<string> {
  const [body, sig] = String(state || '').split('.');
  if (!body || !sig) throw new HttpError(400, 'bad_request', 'Invalid sign-in state.');
  const want = createHmac('sha256', await derivedKey('social-state-v1')).update(body).digest();
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(400, 'bad_request', 'Invalid sign-in state.');
  const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { u: string; n: string; e: number };
  if (s.n !== network || !(s.e > Date.now())) throw new HttpError(400, 'bad_request', 'The sign-in link expired. Try again.');
  return s.u;
}

/* ── HTTP helpers ── */
async function getJSON<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const e = data as { error?: { message?: string } | string; error_description?: string; message?: string } | null;
    const msg = (typeof e?.error === 'object' ? e.error?.message : e?.error_description || e?.error || e?.message) || `${res.status}`;
    throw new Error(`${new URL(url).hostname}: ${String(msg).slice(0, 200)}`);
  }
  return data as T;
}
const form = (o: Record<string, string>) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const redirectUri = (origin: string, network: Network) => `${origin}/api/social/${network}/callback`;

/* ── 1 · where to send the person to sign in ── */
export function authorizeUrl(network: Network, origin: string, state: string) {
  const redirect = redirectUri(origin, network);
  if (network === 'instagram' && IG_UNIFIED())
    return `https://www.facebook.com/${IG_VERSION()}/dialog/oauth?${new URLSearchParams({ client_id: env('INSTAGRAM_APP_ID'), redirect_uri: redirect, response_type: 'code', config_id: env('INSTAGRAM_CONFIG_ID'), override_default_response_type: 'true', state })}`;
  if (network === 'instagram')
    return `https://www.instagram.com/oauth/authorize?${new URLSearchParams({ client_id: env('INSTAGRAM_APP_ID'), redirect_uri: redirect, response_type: 'code', scope: 'instagram_business_basic,instagram_business_manage_insights', state })}`;
  if (network === 'youtube')
    return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: env('GOOGLE_CLIENT_ID'),
      redirect_uri: redirect,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    })}`;
  return `https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({ client_key: env('TIKTOK_CLIENT_KEY'), redirect_uri: redirect, response_type: 'code', scope: 'user.info.basic,user.info.profile,user.info.stats,video.list', state })}`;
}

/* ── 2 · code → tokens → profile ── */
interface Profile {
  id: string;
  name: string;
  handle: string;
  avatar?: string;
  followers?: number;
  posts?: number;
}

export async function exchangeCode(network: Network, origin: string, code: string): Promise<{ tokens: Tokens; profile: Profile }> {
  const now = Date.now();
  const redirect = redirectUri(origin, network);
  if (network === 'instagram' && IG_UNIFIED()) {
    const t = await getJSON<{ access_token: string; expires_in?: number }>(FB('oauth/access_token', { client_id: env('INSTAGRAM_APP_ID'), client_secret: env('INSTAGRAM_APP_SECRET'), redirect_uri: redirect, code }));
    let access = t.access_token;
    let expiresAt = t.expires_in ? now + t.expires_in * 1000 : undefined; // no expiry: business tokens don't expire
    if (expiresAt && expiresAt - now < 7 * 86_400_000) {
      // A short user token (configuration with user access tokens): swap it for a 60-day one.
      try {
        const long = await getJSON<{ access_token: string; expires_in?: number }>(FB('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: env('INSTAGRAM_APP_ID'), client_secret: env('INSTAGRAM_APP_SECRET'), fb_exchange_token: access }));
        access = long.access_token;
        expiresAt = long.expires_in ? now + long.expires_in * 1000 : undefined;
      } catch {
        /* keep the short one: the person reconnects when it expires */
      }
    }
    const tokens: Tokens = { access, expiresAt, issuedAt: now, igId: await sharedInstagramAccount(access) };
    return { tokens, profile: await profileOf('instagram', tokens) };
  }
  if (network === 'instagram') {
    const short = await getJSON<{ access_token?: string; data?: { access_token: string }[] }>('https://api.instagram.com/oauth/access_token', form({ client_id: env('INSTAGRAM_APP_ID'), client_secret: env('INSTAGRAM_APP_SECRET'), grant_type: 'authorization_code', redirect_uri: redirect, code }));
    const shortToken = short.access_token ?? short.data?.[0]?.access_token;
    if (!shortToken) throw new Error('Instagram returned no token');
    const long = await getJSON<{ access_token: string; expires_in: number }>(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: env('INSTAGRAM_APP_SECRET'), access_token: shortToken })}`);
    const tokens: Tokens = { access: long.access_token, expiresAt: now + long.expires_in * 1000, issuedAt: now };
    return { tokens, profile: await profileOf('instagram', tokens) };
  }
  if (network === 'youtube') {
    const t = await getJSON<{ access_token: string; expires_in: number; refresh_token?: string }>('https://oauth2.googleapis.com/token', form({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), grant_type: 'authorization_code', redirect_uri: redirect, code }));
    const tokens: Tokens = { access: t.access_token, refresh: t.refresh_token, expiresAt: now + t.expires_in * 1000, issuedAt: now };
    return { tokens, profile: await profileOf('youtube', tokens) };
  }
  const t = await getJSON<{ access_token: string; expires_in: number; refresh_token?: string; refresh_expires_in?: number }>('https://open.tiktokapis.com/v2/oauth/token/', form({ client_key: env('TIKTOK_CLIENT_KEY'), client_secret: env('TIKTOK_CLIENT_SECRET'), grant_type: 'authorization_code', redirect_uri: redirect, code }));
  const tokens: Tokens = { access: t.access_token, refresh: t.refresh_token, expiresAt: now + t.expires_in * 1000, issuedAt: now };
  return { tokens, profile: await profileOf('tiktok', tokens) };
}

/** The Instagram professional account the person shared in Meta's dialog (Unified login). */
async function sharedInstagramAccount(access: string): Promise<string> {
  try {
    const r = await getJSON<{ data?: { id: string }[] }>(FB('me/assigned_instagram_accounts', { fields: 'id,username', limit: '100', access_token: access }));
    if (r.data?.[0]?.id) return r.data[0].id;
  } catch {
    /* not a business token: try the Facebook Pages route below */
  }
  try {
    const r = await getJSON<{ data?: { instagram_business_account?: { id: string } }[] }>(FB('me/accounts', { fields: 'instagram_business_account', limit: '100', access_token: access }));
    const id = r.data?.find((p) => p.instagram_business_account?.id)?.instagram_business_account?.id;
    if (id) return id;
  } catch {
    /* fall through */
  }
  throw new Error('No Instagram professional account was shared. Connect again and choose your Instagram account.');
}

async function profileOf(network: Network, t: Tokens): Promise<Profile> {
  if (network === 'instagram' && t.igId) {
    const me = await getJSON<{ id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number; media_count?: number }>(
      FB(t.igId, { fields: 'id,username,name,profile_picture_url,followers_count,media_count', access_token: t.access }),
    );
    return { id: String(me.id), name: me.name || me.username, handle: `@${me.username}`, avatar: me.profile_picture_url, followers: me.followers_count, posts: me.media_count };
  }
  if (network === 'instagram') {
    const me = await getJSON<{ user_id?: string; id: string; username: string; name?: string; profile_picture_url?: string; followers_count?: number; media_count?: number }>(
      `https://graph.instagram.com/${IG_VERSION()}/me?${new URLSearchParams({ fields: 'user_id,username,name,profile_picture_url,followers_count,media_count', access_token: t.access })}`,
    );
    return { id: String(me.user_id ?? me.id), name: me.name || me.username, handle: `@${me.username}`, avatar: me.profile_picture_url, followers: me.followers_count, posts: me.media_count };
  }
  if (network === 'youtube') {
    const r = await getJSON<{ items?: { id: string; snippet: { title: string; customUrl?: string; thumbnails?: { default?: { url: string } } }; statistics: { subscriberCount?: string; videoCount?: string } }[] }>(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
      { headers: { authorization: `Bearer ${t.access}` } },
    );
    const c = r.items?.[0];
    if (!c) throw new Error('This Google account has no YouTube channel.');
    return { id: c.id, name: c.snippet.title, handle: c.snippet.customUrl || c.snippet.title, avatar: c.snippet.thumbnails?.default?.url, followers: Number(c.statistics.subscriberCount ?? NaN), posts: Number(c.statistics.videoCount ?? NaN) };
  }
  const r = await getJSON<{ data?: { user?: { open_id: string; display_name?: string; username?: string; avatar_url?: string; follower_count?: number; video_count?: number } } }>(
    'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username,avatar_url,follower_count,video_count',
    { headers: { authorization: `Bearer ${t.access}` } },
  );
  const u = r.data?.user;
  if (!u) throw new Error('TikTok returned no profile');
  return { id: u.open_id, name: u.display_name || u.username || 'TikTok', handle: u.username ? `@${u.username}` : u.display_name || '', avatar: u.avatar_url, followers: u.follower_count, posts: u.video_count };
}

/* ── keep tokens fresh ── */
async function fresh(network: Network, t: Tokens): Promise<Tokens> {
  const now = Date.now();
  if (network === 'instagram' && t.igId) {
    // Unified login: business tokens don't expire; a 60-day user token can't be renewed without signing in again.
    if (t.expiresAt && t.expiresAt <= now) throw new Error('The connection expired. Connect the account again.');
    return t;
  }
  if (network === 'instagram') {
    // Long-lived tokens last 60 days; refresh once they're older than a day and within 30 days of expiry.
    if (t.expiresAt && t.expiresAt - now < 30 * 86_400_000 && now - t.issuedAt > 86_400_000) {
      const r = await getJSON<{ access_token: string; expires_in: number }>(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: t.access })}`);
      return { access: r.access_token, expiresAt: now + r.expires_in * 1000, issuedAt: now };
    }
    return t;
  }
  if (t.expiresAt && t.expiresAt - now > 120_000) return t;
  if (!t.refresh) throw new Error('The connection expired. Connect the account again.');
  if (network === 'youtube') {
    const r = await getJSON<{ access_token: string; expires_in: number; refresh_token?: string }>('https://oauth2.googleapis.com/token', form({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), grant_type: 'refresh_token', refresh_token: t.refresh }));
    return { access: r.access_token, refresh: r.refresh_token ?? t.refresh, expiresAt: now + r.expires_in * 1000, issuedAt: now };
  }
  const r = await getJSON<{ access_token: string; expires_in: number; refresh_token?: string }>('https://open.tiktokapis.com/v2/oauth/token/', form({ client_key: env('TIKTOK_CLIENT_KEY'), client_secret: env('TIKTOK_CLIENT_SECRET'), grant_type: 'refresh_token', refresh_token: t.refresh }));
  return { access: r.access_token, refresh: r.refresh_token ?? t.refresh, expiresAt: now + r.expires_in * 1000, issuedAt: now };
}

/* ── 3 · latest posts with their numbers ── */
export interface ImportedPost {
  externalId: string;
  title: string;
  url?: string;
  publishedDate: string;
  /** Exact moment it went live (ISO, UTC): the app turns it into the person's local time. */
  publishedAt?: string;
  platformId: string;
  format: 'vertical' | 'horizontal' | 'carousel' | 'photo' | 'story' | '';
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  followersGained: number;
}
const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) && x > 0 ? Math.round(x) : 0;
};
const iso = (v: string | number) => {
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
};
const titleOf = (s: string | undefined, fallback: string) => (s || '').replace(/\s+/g, ' ').trim().slice(0, 110) || fallback;

async function postsOf(network: Network, t: Tokens, sinceMs: number): Promise<ImportedPost[]> {
  if (network === 'instagram') {
    // Unified login reads the same fields through graph.facebook.com and the account's id instead of /me.
    const host = t.igId ? 'graph.facebook.com' : 'graph.instagram.com';
    const list = await getJSON<{ data: { id: string; caption?: string; media_type: string; media_product_type?: string; permalink?: string; timestamp: string; like_count?: number; comments_count?: number }[] }>(
      `https://${host}/${IG_VERSION()}/${t.igId ?? 'me'}/media?${new URLSearchParams({ fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count', limit: '30', access_token: t.access })}`,
    );
    const out: ImportedPost[] = [];
    for (const m of list.data.filter((x) => Date.parse(x.timestamp) >= sinceMs).slice(0, 30)) {
      const ins: Record<string, number> = {};
      for (const metrics of ['views,reach,saved,shares,total_interactions', 'reach,saved,shares', 'reach']) {
        try {
          const r = await getJSON<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(`https://${host}/${IG_VERSION()}/${m.id}/insights?${new URLSearchParams({ metric: metrics, access_token: t.access })}`);
          for (const d of r.data) ins[d.name] = n(d.total_value?.value ?? d.values?.[0]?.value);
          break;
        } catch {
          /* this media type doesn't support that set — try a smaller one */
        }
      }
      const reel = m.media_product_type === 'REELS' || m.media_type === 'VIDEO';
      out.push({
        externalId: m.id,
        title: titleOf(m.caption, reel ? 'Reel' : 'Post'),
        url: m.permalink,
        publishedDate: m.timestamp.slice(0, 10),
        publishedAt: iso(m.timestamp),
        platformId: m.media_product_type === 'STORY' ? 'ig_stories' : 'ig_reels',
        format: reel ? 'vertical' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : 'photo',
        views: ins.views ?? 0,
        likes: n(m.like_count),
        comments: n(m.comments_count),
        shares: ins.shares ?? 0,
        saves: ins.saved ?? 0,
        reach: ins.reach ?? 0,
        followersGained: 0,
      });
    }
    return out;
  }
  if (network === 'youtube') {
    const auth = { headers: { authorization: `Bearer ${t.access}` } };
    const ch = await getJSON<{ items?: { contentDetails: { relatedPlaylists: { uploads: string } } }[] }>('https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true', auth);
    const uploads = ch.items?.[0]?.contentDetails.relatedPlaylists.uploads;
    if (!uploads) return [];
    const pl = await getJSON<{ items: { contentDetails: { videoId: string; videoPublishedAt?: string } }[] }>(`https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=30&playlistId=${encodeURIComponent(uploads)}`, auth);
    const ids = pl.items.filter((i) => !i.contentDetails.videoPublishedAt || Date.parse(i.contentDetails.videoPublishedAt) >= sinceMs).map((i) => i.contentDetails.videoId);
    if (!ids.length) return [];
    const vids = await getJSON<{ items: { id: string; snippet: { title: string; publishedAt: string }; statistics: { viewCount?: string; likeCount?: string; commentCount?: string }; contentDetails: { duration: string } }[] }>(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}`,
      auth,
    );
    // Shares and subscribers gained per video come from YouTube Analytics (optional: skipped if not allowed).
    const extra: Record<string, { shares: number; subs: number }> = {};
    try {
      const start = day(Math.min(...vids.items.map((v) => Date.parse(v.snippet.publishedAt))));
      const r = await getJSON<{ rows?: [string, number, number][] }>(
        `https://youtubeanalytics.googleapis.com/v2/reports?${new URLSearchParams({ ids: 'channel==MINE', startDate: start, endDate: day(Date.now()), metrics: 'shares,subscribersGained', dimensions: 'video', filters: `video==${ids.join(',')}`, maxResults: '50', sort: '-shares' })}`,
        auth,
      );
      for (const [id, shares, subs] of r.rows ?? []) extra[id] = { shares: n(shares), subs: n(subs) };
    } catch {
      /* analytics scope missing or not available yet */
    }
    const seconds = (iso: string) => {
      const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
      return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
    };
    return vids.items.map((v) => {
      const short = seconds(v.contentDetails.duration) <= 180;
      return {
        externalId: v.id,
        title: titleOf(v.snippet.title, 'YouTube video'),
        url: short ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
        publishedDate: v.snippet.publishedAt.slice(0, 10),
        publishedAt: iso(v.snippet.publishedAt),
        platformId: short ? 'yt_shorts' : 'yt_long',
        format: short ? 'vertical' : 'horizontal',
        views: n(v.statistics.viewCount),
        likes: n(v.statistics.likeCount),
        comments: n(v.statistics.commentCount),
        shares: extra[v.id]?.shares ?? 0,
        saves: 0,
        reach: 0,
        followersGained: extra[v.id]?.subs ?? 0,
      };
    });
  }
  const r = await getJSON<{ data?: { videos?: { id: string; title?: string; video_description?: string; create_time: number; share_url?: string; view_count?: number; like_count?: number; comment_count?: number; share_count?: number }[] } }>(
    'https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,create_time,share_url,view_count,like_count,comment_count,share_count',
    { method: 'POST', headers: { authorization: `Bearer ${t.access}`, 'content-type': 'application/json' }, body: JSON.stringify({ max_count: 20 }) },
  );
  return (r.data?.videos ?? [])
    .filter((v) => v.create_time * 1000 >= sinceMs)
    .map((v) => ({
      externalId: v.id,
      title: titleOf(v.title || v.video_description, 'TikTok'),
      url: v.share_url,
      publishedDate: day(v.create_time * 1000),
      publishedAt: iso(v.create_time * 1000),
      platformId: 'tiktok',
      format: 'vertical' as const,
      views: n(v.view_count),
      likes: n(v.like_count),
      comments: n(v.comment_count),
      shares: n(v.share_count),
      saves: 0,
      reach: 0,
      followersGained: 0,
    }));
}

/* ── storage ── */
export async function listAccounts(uid: string): Promise<SocialAccount[]> {
  const store = socialStore();
  const { blobs } = await store.list({ prefix: `${uid}/` });
  return ((await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))) as (SocialAccount | null)[]).filter(Boolean) as SocialAccount[];
}
export const toPublic = ({ t: _t, ...a }: SocialAccount): PublicAccount => a;

export async function saveConnection(uid: string, network: Network, tokens: Tokens, p: Profile, maxPerNetwork: number) {
  const existing = (await listAccounts(uid)).filter((a) => a.network === network);
  if (!existing.some((a) => a.id === p.id) && existing.length >= maxPerNetwork) throw new HttpError(403, 'bad_request', 'limit');
  const prev = existing.find((a) => a.id === p.id);
  const followers = { ...(prev?.followers ?? {}) };
  if (Number.isFinite(p.followers)) followers[day(Date.now())] = p.followers!;
  const acc: SocialAccount = { network, id: p.id, name: p.name.slice(0, 80), handle: p.handle.slice(0, 80), avatar: p.avatar, connectedAt: prev?.connectedAt ?? Date.now(), followers, posts: Number.isFinite(p.posts) ? p.posts : undefined, t: await seal(tokens) };
  await put(accountKey(uid, network, p.id), acc);
  return acc;
}

/** Saves an account; `s` (last sync) in the metadata lets the daily job pick due accounts without reading them. */
const put = (key: string, acc: SocialAccount) => socialStore().setJSON(key, acc, { metadata: { s: acc.lastSync ?? 0 } });

export async function disconnect(uid: string, network: Network, id: string) {
  await socialStore().delete(accountKey(uid, network, id));
}

/** Imports one account's latest posts into the person's Analytics and records today's followers. */
export async function syncAccount(uid: string, acc: SocialAccount, historyDays: number): Promise<{ imported: number }> {
  const key = accountKey(uid, acc.network, acc.id);
  try {
    let tokens = await open(acc.t);
    const refreshed = await fresh(acc.network, tokens);
    if (refreshed !== tokens) {
      tokens = refreshed;
      acc.t = await seal(tokens);
    }
    const [profile, posts] = await Promise.all([profileOf(acc.network, tokens).catch(() => null), postsOf(acc.network, tokens, Date.now() - historyDays * 86_400_000)]);
    if (profile) {
      if (Number.isFinite(profile.followers)) acc.followers[day(Date.now())] = profile.followers!;
      acc.name = profile.name.slice(0, 80);
      acc.handle = profile.handle.slice(0, 80);
      acc.avatar = profile.avatar;
      if (Number.isFinite(profile.posts)) acc.posts = profile.posts;
    }
    const keep = Object.keys(acc.followers).sort().slice(-400);
    acc.followers = Object.fromEntries(keep.map((k) => [k, acc.followers[k]!]));
    if (posts.length) await writeAnalytics(uid, acc.network, posts);
    acc.lastSync = Date.now();
    delete acc.lastError;
    await put(key, acc);
    return { imported: posts.length };
  } catch (e) {
    acc.lastError = (e as Error).message.slice(0, 240);
    acc.lastSync = Date.now();
    await put(key, acc);
    throw e;
  }
}

/** Upserts analytics rows in the person's synced data (`analytics/<network>-<postId>`), like a device would. */
async function writeAnalytics(uid: string, network: Network, posts: ImportedPost[]) {
  const now = new Date().toISOString();
  await updateState(uid, (st) => {
    for (const p of posts) {
      const id = `${network}-${p.externalId}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 120);
      const k = `analytics/${id}`;
      const prev = st.rows[k]?.d as Record<string, unknown> | null | undefined;
      if (st.rows[k]?.x) continue; // the person deleted it: don't bring it back
      const rec = {
        ...(prev ?? {}),
        id,
        createdAt: (prev?.createdAt as string) ?? now,
        updatedAt: now,
        title: p.title,
        platformId: p.platformId,
        category: (prev?.category as string) ?? '',
        format: p.format,
        publishedDate: p.publishedDate,
        ...(p.publishedAt ? { publishedAt: p.publishedAt } : {}),
        views: p.views,
        likes: p.likes,
        comments: p.comments,
        shares: p.shares,
        saves: p.saves,
        reach: p.reach,
        followersGained: p.followersGained,
        source: network,
        externalId: p.externalId,
        url: p.url,
      };
      st.clock = Math.max(Date.now(), st.clock + 1);
      st.rows[k] = { d: rec, dev: 'kroopy-cloud', t: st.clock };
    }
  });
}
