/* Spotify links → what they point to. Pure on purpose (no imports): the app and the server
   (netlify/functions/music.mts) use this same file.

   Understands what people paste from Spotify's «Share → Copy link»:
     https://open.spotify.com/playlist/37i9dQZF1DX8NTLI2TtZa6?si=…
     https://open.spotify.com/intl-es/album/…           (localised links)
     https://open.spotify.com/embed/playlist/…           (embed codes)
     https://open.spotify.com/user/someone/playlist/…    (old links)
     spotify:playlist:…  ·  spotify:user:someone:playlist:…
     «Escucha esto en Spotify: https://open.spotify.com/…» (the whole shared text)
   Short links (spotify.link/…, spoti.fi/…) can't be read here: the server follows them. */

export type SpotifyKind = 'playlist' | 'album' | 'track' | 'artist' | 'show' | 'episode';
export const SPOTIFY_KINDS: readonly SpotifyKind[] = ['playlist', 'album', 'track', 'artist', 'show', 'episode'];

export interface SpotifyRef {
  kind: SpotifyKind;
  id: string;
  /** spotify:playlist:<id> */
  uri: string;
  /** https://open.spotify.com/playlist/<id> */
  url: string;
}

/** Hosts whose links redirect to open.spotify.com (the server resolves them). */
export const SHORT_HOSTS = ['spotify.link', 'spoti.fi', 'spotify.app.link'] as const;

const ID = /^[A-Za-z0-9]{22}$/;
const KIND = new RegExp(`^(?:${SPOTIFY_KINDS.join('|')})$`);

export const spotifyRef = (kind: SpotifyKind, id: string): SpotifyRef => ({
  kind,
  id,
  uri: `spotify:${kind}:${id}`,
  url: `https://open.spotify.com/${kind}/${id}`,
});

/** The first Spotify-looking address or URI in a piece of text. */
function pick(text: string): string {
  const t = text.trim();
  const uri = t.match(/spotify:(?:user:[^:\s]+:)?[a-z]+:[A-Za-z0-9]{22}/);
  if (uri) return uri[0];
  const url = t.match(/(?:https?:\/\/)?(?:open|play)\.spotify\.com\/[^\s"'<>]+/i) ?? t.match(/(?:https?:\/\/)?(?:spotify\.link|spoti\.fi|spotify\.app\.link)\/[^\s"'<>]+/i);
  return url ? url[0] : t;
}

/** Reads a Spotify link or URI. `null` when it isn't one (or isn't complete). */
export function parseSpotify(input: string | null | undefined): SpotifyRef | null {
  if (!input) return null;
  const raw = pick(String(input).slice(0, 2000));
  // spotify:playlist:ID  ·  spotify:user:x:playlist:ID
  const uri = raw.match(/^spotify:(?:user:[^:\s]+:)?([a-z]+):([A-Za-z0-9]{22})$/);
  if (uri) return KIND.test(uri[1]!) ? spotifyRef(uri[1] as SpotifyKind, uri[2]!) : null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null;
  const parts = u.pathname.split('/').filter(Boolean);
  // Drop what may come before the kind: intl-xx, embed, embed-podcast, user/<name>.
  while (parts.length > 2) {
    if (/^intl-[a-z]{2}(?:-[a-z]+)?$/i.test(parts[0]!) || parts[0] === 'embed' || parts[0] === 'embed-podcast') parts.shift();
    else if (parts[0] === 'user' && parts.length > 3) parts.splice(0, 2);
    else break;
  }
  const [kind, id] = parts;
  if (!kind || !id || !KIND.test(kind) || !ID.test(id)) return null;
  return spotifyRef(kind as SpotifyKind, id);
}

/** A short link that only the server can follow (spotify.link/…). */
export function shortLink(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = pick(String(input).slice(0, 2000));
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return (SHORT_HOSTS as readonly string[]).includes(u.hostname.toLowerCase()) && u.pathname.length > 1 ? `https://${u.hostname.toLowerCase()}${u.pathname}` : null;
  } catch {
    return null;
  }
}

/** Is this text worth sending to the server (a short link)? Or already readable here? */
export const looksLikeSpotify = (input: string) => !!parseSpotify(input) || !!shortLink(input);
