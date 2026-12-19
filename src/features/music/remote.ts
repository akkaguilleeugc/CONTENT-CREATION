/* Full control: KROOPY drives your own Spotify app (phone, computer or the web player) through the
   Spotify Web API — play a mode, pause, next, previous, volume, seek, choose the device.

   - Sign-in: Authorization Code with PKCE, entirely in the browser (no secret exists or is needed).
     Your Spotify tokens stay on this device (localStorage) and only ever go to Spotify.
   - Needs Spotify Premium (Spotify's rule for playback control) and a Spotify developer app in
     Development Mode, which Spotify limits to 5 people: /api/music/config only offers this to the
     accounts the owner listed (netlify/functions/music.mts).
   - Lyrics are deliberately not shown: Spotify's developer policy forbids syncing its recordings with
     lyrics from another service. The Spotify app shows them. */
import { create } from 'zustand';
import { aiToken } from '@/lib/ai';
import { $t } from '@/lib/i18n';
import { closePlayer, findMode, modeRef, setControls, useMusic, type NowPlaying } from '@/lib/music';
import type { SpotifyRef } from '@/lib/spotifyLink';

const AUTH = 'kroopy:spotify-auth';
const PKCE = 'kroopy:spotify-pkce';
export const SCOPES = ['user-read-playback-state', 'user-modify-playback-state', 'user-read-currently-playing'];
export const API = 'https://api.spotify.com/v1';
export const ACCOUNTS = 'https://accounts.spotify.com';

interface Auth {
  access: string;
  refresh: string;
  /** ms */
  exp: number;
  clientId: string;
}
const readAuth = (): Auth | null => {
  try {
    const a = JSON.parse(localStorage.getItem(AUTH) ?? 'null') as Auth | null;
    return a?.access && a.refresh && a.clientId ? a : null;
  } catch {
    return null;
  }
};
const writeAuth = (a: Auth | null) => {
  try {
    if (a) localStorage.setItem(AUTH, JSON.stringify(a));
    else localStorage.removeItem(AUTH);
  } catch {
    /* private mode */
  }
  useSpotify.setState({ connected: !!a });
};

export const useSpotify = create<{ connected: boolean; config: RemoteConfig | null }>(() => ({
  connected: typeof localStorage !== 'undefined' && !!readAuth(),
  config: null,
}));

/* ── is full control offered to this account? ── */
export interface RemoteConfig {
  remote: boolean;
  clientId?: string;
}
let cfg: { token: string | null; p: Promise<RemoteConfig> } | null = null;
export function remoteConfig(): Promise<RemoteConfig> {
  const token = aiToken();
  if (cfg && cfg.token === token) return cfg.p;
  const p = (async (): Promise<RemoteConfig> => {
    if (!token) return { remote: false };
    try {
      const res = await fetch('/api/music/config', { cache: 'no-store', headers: { authorization: `Bearer ${token}` } });
      const d = (await res.json().catch(() => ({}))) as RemoteConfig;
      return res.ok && d.remote && d.clientId ? { remote: true, clientId: d.clientId } : { remote: false };
    } catch {
      return { remote: false };
    }
  })();
  cfg = { token, p };
  void p.then((c) => useSpotify.setState({ config: c }));
  return p;
}

/* ── sign-in (PKCE) ── */
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const randomString = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n))).slice(0, n);
export const redirectUri = () => `${location.origin}/music`;

export async function connectSpotify(clientId: string) {
  const verifier = randomString(64);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = randomString(16);
  try {
    sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, clientId }));
  } catch {
    /* private mode: the sign-in will fail the state check */
  }
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES.join(' '),
    redirect_uri: redirectUri(),
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  location.assign(`${ACCOUNTS}/authorize?${q}`);
}

async function tokenRequest(form: Record<string, string>) {
  const res = await fetch(`${ACCOUNTS}/api/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });
  const d = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !d.access_token) throw Object.assign(new Error(d.error || `token ${res.status}`), { status: res.status, code: d.error });
  return d as { access_token: string; refresh_token?: string; expires_in?: number };
}

/** Back from Spotify's sign-in page (/music?code=…&state=…). null = this isn't a return from Spotify. */
export async function finishConnect(params: URLSearchParams): Promise<'ok' | 'denied' | 'error' | null> {
  const code = params.get('code');
  const err = params.get('error');
  if (!code && !err) return null;
  let p: { verifier: string; state: string; clientId: string } | null = null;
  try {
    p = JSON.parse(sessionStorage.getItem(PKCE) ?? 'null');
    sessionStorage.removeItem(PKCE);
  } catch {
    /* ignore */
  }
  if (err) return 'denied';
  if (!p || p.state !== params.get('state') || !code) return 'error';
  try {
    const d = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), client_id: p.clientId, code_verifier: p.verifier });
    writeAuth({ access: d.access_token, refresh: d.refresh_token ?? '', exp: Date.now() + (d.expires_in ?? 3600) * 1000, clientId: p.clientId });
    return readAuth() ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

export function disconnectSpotify() {
  writeAuth(null);
  if (useMusic.getState().engine === 'remote') {
    closePlayer();
    useMusic.setState({ engine: 'embed' });
  }
}

let refreshing: Promise<string> | null = null;
async function accessToken(force = false): Promise<string> {
  const a = readAuth();
  if (!a) throw new RemoteError('signed_out');
  if (!force && a.exp - Date.now() > 60_000) return a.access;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const d = await tokenRequest({ grant_type: 'refresh_token', refresh_token: a.refresh, client_id: a.clientId });
      writeAuth({ ...a, access: d.access_token, refresh: d.refresh_token || a.refresh, exp: Date.now() + (d.expires_in ?? 3600) * 1000 });
      return d.access_token;
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 400 || status === 401) {
        writeAuth(null);
        throw new RemoteError('signed_out');
      }
      throw new RemoteError('offline');
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/* ── the Web API ── */
export type RemoteErrorCode = 'signed_out' | 'no_device' | 'premium' | 'forbidden' | 'rate' | 'offline' | 'failed';
export class RemoteError extends Error {
  constructor(
    public code: RemoteErrorCode,
    public retryAfter = 0,
  ) {
    super(code);
  }
}
export const remoteMessage = (code: RemoteErrorCode): string =>
  ({
    signed_out: () => $t('Your Spotify session ended. Connect Spotify again.'),
    no_device: () => $t('Open Spotify on your phone or computer (or open.spotify.com) and press ▶ again.'),
    premium: () => $t('Controlling Spotify from KROOPY needs Spotify Premium. The Spotify player in KROOPY still works.'),
    forbidden: () => $t('Spotify didn’t allow this account. The owner has to add your Spotify email in the Spotify developer dashboard (5 people at most).'),
    rate: () => $t('Spotify asked to slow down. Try again in a few seconds.'),
    offline: () => $t('Couldn’t reach Spotify. Check your connection.'),
    failed: () => $t('Spotify didn’t do that. Try again.'),
  })[code]();

export async function sp<T>(path: string, init: RequestInit = {}, retried = false): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${await accessToken(retried)}`, ...(init.body ? { 'content-type': 'application/json' } : {}) } });
  } catch (e) {
    if (e instanceof RemoteError) throw e;
    throw new RemoteError('offline');
  }
  if (res.status === 401 && !retried) return sp<T>(path, init, true);
  if (res.status === 204 || res.status === 202) return null;
  if (res.status === 429) throw new RemoteError('rate', Number(res.headers.get('retry-after') || 3));
  const text = await res.text();
  let d: { error?: { status?: number; message?: string; reason?: string } } & Record<string, unknown> = {};
  try {
    d = text ? JSON.parse(text) : {};
  } catch {
    /* empty or not JSON (Spotify sometimes answers 200 with nothing) */
  }
  if (!res.ok) {
    const reason = d.error?.reason ?? '';
    const msg = (d.error?.message ?? '').toLowerCase();
    if (res.status === 404 && (reason === 'NO_ACTIVE_DEVICE' || msg.includes('device'))) throw new RemoteError('no_device');
    if (res.status === 403 && (reason === 'PREMIUM_REQUIRED' || msg.includes('premium'))) throw new RemoteError('premium');
    if (res.status === 403) throw new RemoteError('forbidden');
    if (res.status === 401) {
      writeAuth(null);
      throw new RemoteError('signed_out');
    }
    throw new RemoteError('failed');
  }
  return (text ? d : null) as T | null;
}

interface Image {
  url: string;
  width?: number;
}
export interface Device {
  id: string | null;
  name: string;
  type: string;
  is_active: boolean;
  is_restricted?: boolean;
  volume_percent?: number | null;
  supports_volume?: boolean;
}
interface PlayerState {
  device?: Device;
  is_playing: boolean;
  progress_ms?: number | null;
  item?: {
    uri: string;
    name: string;
    duration_ms: number;
    artists?: { name: string }[];
    album?: { images?: Image[] };
    show?: { name: string; images?: Image[] };
    images?: Image[];
  } | null;
}

const smallest = (imgs?: Image[]) => [...(imgs ?? [])].sort((a, b) => (a.width ?? 999) - (b.width ?? 999)).find((i) => (i.width ?? 300) >= 60)?.url ?? imgs?.[0]?.url;

export const getState = () => sp<PlayerState>('/me/player?additional_types=episode');
export const getDevices = async () => (await sp<{ devices: Device[] }>('/me/player/devices'))?.devices ?? [];
const q = (p: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== '') s.set(k, String(v));
  const t = s.toString();
  return t ? `?${t}` : '';
};

/** A device to play on when none is active: this kind of device first (phone on a phone), then any. */
export async function pickDevice(): Promise<Device | null> {
  const list = (await getDevices()).filter((d) => d.id && !d.is_restricted);
  if (!list.length) return null;
  const phone = /Android|iPhone|iPad/i.test(navigator.userAgent);
  return list.find((d) => d.is_active) ?? list.find((d) => (phone ? d.type === 'Smartphone' : d.type === 'Computer')) ?? list[0]!;
}

export async function playRef(ref: SpotifyRef, deviceId?: string) {
  const body = ref.kind === 'track' || ref.kind === 'episode' ? { uris: [ref.uri] } : { context_uri: ref.uri };
  try {
    await sp(`/me/player/play${q({ device_id: deviceId })}`, { method: 'PUT', body: JSON.stringify(body) });
  } catch (e) {
    if (!(e instanceof RemoteError) || e.code !== 'no_device' || deviceId) throw e;
    const d = await pickDevice();
    if (!d?.id) throw e;
    await sp(`/me/player/play${q({ device_id: d.id })}`, { method: 'PUT', body: JSON.stringify(body) });
  }
}
export const resume = (deviceId?: string) => sp(`/me/player/play${q({ device_id: deviceId })}`, { method: 'PUT' });
export const pause = () => sp('/me/player/pause', { method: 'PUT' });
export const next = () => sp('/me/player/next', { method: 'POST' });
export const previous = () => sp('/me/player/previous', { method: 'POST' });
export const volume = (pct: number) => sp(`/me/player/volume${q({ volume_percent: Math.round(Math.max(0, Math.min(100, pct))) })}`, { method: 'PUT' });
export const seek = (ms: number) => sp(`/me/player/seek${q({ position_ms: Math.max(0, Math.round(ms)) })}`, { method: 'PUT' });
export const transfer = (deviceId: string, play: boolean) => sp('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [deviceId], play }) });

/* ── the engine: keeps the player in KROOPY in step with your Spotify ── */
function applyState(s: PlayerState | null) {
  if (!s || !s.item) {
    useMusic.setState({ status: 'ready', paused: true, now: undefined, device: s?.device?.name, volume: s?.device?.supports_volume === false ? undefined : (s?.device?.volume_percent ?? undefined), at: Date.now() });
    return;
  }
  const it = s.item;
  const now: NowPlaying = {
    uri: it.uri,
    name: it.name,
    artists: it.artists?.map((a) => a.name).join(', ') || it.show?.name,
    cover: smallest(it.album?.images ?? it.images ?? it.show?.images),
  };
  useMusic.setState({
    status: 'ready',
    paused: !s.is_playing,
    position: s.progress_ms ?? 0,
    duration: it.duration_ms ?? 0,
    at: Date.now(),
    now,
    device: s.device?.name,
    volume: s.device?.supports_volume === false ? undefined : (s.device?.volume_percent ?? undefined),
  });
}

const say = (e: unknown) => {
  const code = e instanceof RemoteError ? e.code : 'failed';
  useMusic.setState({ hint: remoteMessage(code), ...(code === 'signed_out' ? { status: 'error' as const } : {}) });
  if (code === 'signed_out') useMusic.setState({ engine: 'embed' });
};

/** Runs while the player is on screen with engine 'remote'. Returns the stop function. */
export function startRemoteEngine(): () => void {
  let alive = true;
  let timer = 0;
  let lastNonce = -1;
  let backoff = 0;

  const poll = async () => {
    if (!alive) return;
    try {
      applyState(await getState());
      backoff = 0;
    } catch (e) {
      if (e instanceof RemoteError && e.code === 'rate') backoff = e.retryAfter * 1000;
      else if (e instanceof RemoteError && e.code === 'signed_out') {
        say(e);
        return;
      }
    }
    schedule();
  };
  const schedule = (ms?: number) => {
    clearTimeout(timer);
    if (!alive) return;
    const st = useMusic.getState();
    const base = document.visibilityState === 'hidden' ? 8000 : st.paused ? 4000 : 2000;
    timer = window.setTimeout(poll, ms ?? Math.max(base, backoff));
  };
  const act = async (fn: () => Promise<unknown>, optimistic?: () => void) => {
    useMusic.setState({ hint: undefined });
    optimistic?.();
    try {
      await fn();
    } catch (e) {
      say(e);
    }
    schedule(450);
  };

  const load = () => {
    const st = useMusic.getState();
    if (st.nonce === lastNonce) return;
    lastNonce = st.nonce;
    const ref = st.open ? modeRef(findMode(st.modeId)) : null;
    if (!ref || !st.autoplay) {
      void poll();
      return;
    }
    useMusic.setState({ status: 'loading', autoplay: false });
    void act(
      () => playRef(ref),
      () => useMusic.setState({ paused: false }),
    );
  };

  setControls({
    toggle: () => {
      const paused = useMusic.getState().paused;
      void act(paused ? () => resume() : () => pause(), () => useMusic.setState({ paused: !paused, at: Date.now() }));
    },
    next: () => void act(() => next()),
    prev: () => void act(() => previous()),
    seek: (ms) => void act(() => seek(ms), () => useMusic.setState({ position: ms, at: Date.now() })),
    volume: (pct) => void act(() => volume(pct), () => useMusic.setState({ volume: pct })),
  });
  const unsub = useMusic.subscribe((s, p) => {
    if (s.nonce !== p.nonce) load();
  });
  const onVis = () => document.visibilityState === 'visible' && schedule(100);
  document.addEventListener('visibilitychange', onVis);
  useMusic.setState({ status: 'loading' });
  load();
  return () => {
    alive = false;
    clearTimeout(timer);
    unsub();
    document.removeEventListener('visibilitychange', onVis);
    setControls(null);
  };
}
