/* The official Spotify player inside KROOPY, through Spotify's iFrame API
   (https://open.spotify.com/embed/iframe-api/v1). It plays what Spotify allows in a browser: whole songs
   if you're signed in to Spotify in this browser, 30-second previews if not.
   What the API lets KROOPY do: load, play, pause, seek, and hear what's playing. Skipping songs and the
   volume stay in the player itself (Spotify doesn't offer them to embeds).
   If the API script can't load (blocked, offline), the plain Spotify player still works on its own. */

export interface EmbedState {
  isPaused?: boolean;
  isBuffering?: boolean;
  /** ms */
  position?: number;
  duration?: number;
}
interface EmbedEvent<T> {
  data: T;
}
export interface EmbedController {
  loadUri?(uri: string): void;
  play?(): void;
  pause?(): void;
  resume?(): void;
  togglePlay?(): void;
  seek?(seconds: number): void;
  destroy?(): void;
  addListener?(event: string, cb: (e: EmbedEvent<unknown>) => void): void;
}
interface IFrameAPI {
  createController(el: HTMLElement, opts: { uri: string; width?: string | number; height?: string | number }, cb: (c: EmbedController) => void): void;
}
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: IFrameAPI) => void;
    __kroopySpotifyApi?: IFrameAPI;
  }
}

export const API_SRC = 'https://open.spotify.com/embed/iframe-api/v1';
let apiP: Promise<IFrameAPI> | null = null;

export function loadIframeApi(timeoutMs = 15_000): Promise<IFrameAPI> {
  if (window.__kroopySpotifyApi) return Promise.resolve(window.__kroopySpotifyApi);
  if (apiP) return apiP;
  apiP = new Promise<IFrameAPI>((resolve, reject) => {
    const before = window.onSpotifyIframeApiReady;
    const fail = (why: string) => {
      clearTimeout(timer);
      apiP = null;
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail('timeout'), timeoutMs);
    window.onSpotifyIframeApiReady = (api) => {
      clearTimeout(timer);
      window.__kroopySpotifyApi = api;
      try {
        before?.(api);
      } catch {
        /* someone else's callback */
      }
      resolve(api);
    };
    const s = document.createElement('script');
    s.src = API_SRC;
    s.async = true;
    s.onerror = () => {
      s.remove();
      fail('blocked');
    };
    document.head.appendChild(s);
  });
  return apiP;
}

/** The plain player address, for when the API can't load. */
export const embedUrl = (kind: string, id: string) => `https://open.spotify.com/embed/${kind}/${id}?utm_source=kroopy`;
export const EMBED_ALLOW = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';

export interface EmbedHandlers {
  onReady(): void;
  onState(s: EmbedState): void;
  onStarted(uri: string | undefined): void;
}
export interface EmbedHandle {
  controller: EmbedController | null;
  /** true when the API didn't load and it's the plain player (no buttons from KROOPY). */
  plain: boolean;
  destroy(): void;
  setHeight(h: number): void;
}

/** Adds a Spotify player for `uri` inside `host`, in a box of its own: destroying it removes only that
    box, so a player that's replaced (or mounted twice by React in development) never removes another. */
export async function mountEmbed(host: HTMLElement, ref: { uri: string; kind: string; id: string }, height: number, on: EmbedHandlers): Promise<EmbedHandle> {
  const box = document.createElement('div');
  box.className = 'mdock__frame';
  const slot = document.createElement('div');
  box.appendChild(slot);
  host.appendChild(box);
  const setHeight = (h: number) => {
    const f = box.querySelector('iframe');
    if (f) {
      f.setAttribute('height', String(h));
      f.style.height = `${h}px`;
    }
  };
  const plain = (): EmbedHandle => {
    const f = document.createElement('iframe');
    f.src = embedUrl(ref.kind, ref.id);
    f.width = '100%';
    f.height = String(height);
    f.setAttribute('allow', EMBED_ALLOW);
    f.setAttribute('loading', 'eager');
    f.title = 'Spotify';
    f.style.border = '0';
    f.addEventListener('load', () => on.onReady(), { once: true });
    box.replaceChildren(f);
    return { controller: null, plain: true, destroy: () => box.remove(), setHeight };
  };
  let api: IFrameAPI;
  try {
    api = await loadIframeApi();
  } catch {
    return plain();
  }
  return new Promise<EmbedHandle>((resolve) => {
    let done = false;
    // If Spotify never hands back the controller, fall back to the plain player.
    const guard = setTimeout(() => {
      if (done) return;
      done = true;
      resolve(plain());
    }, 15_000);
    try {
      api.createController(slot, { uri: ref.uri, width: '100%', height }, (c) => {
        if (done) {
          c.destroy?.();
          return;
        }
        done = true;
        clearTimeout(guard);
        c.addListener?.('ready', () => on.onReady());
        c.addListener?.('playback_update', (e) => on.onState((e?.data ?? {}) as EmbedState));
        c.addListener?.('playback_started', (e) => on.onStarted((e?.data as { playingURI?: string } | undefined)?.playingURI));
        const f = box.querySelector('iframe');
        if (f) {
          f.title = 'Spotify';
          if (!f.getAttribute('allow')) f.setAttribute('allow', EMBED_ALLOW);
        }
        resolve({
          controller: c,
          plain: false,
          destroy: () => {
            try {
              c.destroy?.();
            } catch {
              /* already gone */
            }
            box.remove();
          },
          setHeight,
        });
      });
    } catch {
      clearTimeout(guard);
      done = true;
      resolve(plain());
    }
  });
}
