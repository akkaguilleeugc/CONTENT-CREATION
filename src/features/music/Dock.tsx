/* The music player that stays on screen on every page (it lives in the Shell, outside the pages, so
   the music doesn't stop when you move around KROOPY). Folds into a small pill.
   Two engines: the official Spotify player (embed.ts) or your own Spotify app (remote.ts). */
import { ChevronDown, ChevronUp, ListMusic, Pause, Play, SkipBack, SkipForward, Timer, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu } from '@/components/overlay';
import { $t } from '@/lib/i18n';
import { useFocusTimer } from '@/lib/focusTimer';
import { openSession } from '@/lib/gymActions';
import { isModeActive, modeSince } from '@/lib/modes';
import { clock, closePlayer, findMode, modeRef, nextTrack, playMode, prevTrack, ready, seekTo, setControls, setVolume, togglePlay, useModes, useMusic } from '@/lib/music';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { mountEmbed, type EmbedHandle, type EmbedHandlers } from './embed';
import { startRemoteEngine, useSpotify } from './remote';
import '@/styles/music.css';

export const heightFor = (list: boolean) => (list ? 352 : 152);

/** Tells the page how tall the player is, so the end of every page can scroll out from under it. */
function useDockHeight() {
  const ro = useRef<ResizeObserver | null>(null);
  useEffect(() => () => {
    ro.current?.disconnect();
    document.documentElement.style.removeProperty('--mdock-h');
  }, []);
  return (el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    const root = document.documentElement;
    if (!el) {
      root.style.removeProperty('--mdock-h');
      return;
    }
    if (typeof ResizeObserver === 'undefined') return;
    ro.current = new ResizeObserver(() => root.style.setProperty('--mdock-h', `${Math.round(el.getBoundingClientRect().height)}px`));
    ro.current.observe(el);
  };
}

/** The Spotify player in KROOPY: mounts it when a mode is played, and lends KROOPY its buttons. */
function useEmbedEngine(host: RefObject<HTMLDivElement | null>) {
  const engine = useMusic((s) => s.engine);
  const open = useMusic((s) => s.open);
  const nonce = useMusic((s) => s.nonce);
  const list = useMusic((s) => s.list);
  const handle = useRef<EmbedHandle | null>(null);
  const kill = () => {
    handle.current?.destroy();
    handle.current = null;
    setControls(null);
  };

  useEffect(() => {
    if (engine !== 'embed' || !open) {
      kill();
      return;
    }
    const st = useMusic.getState();
    if (st.status !== 'loading' || !host.current) return;
    const ref = modeRef(findMode(st.modeId));
    if (!ref) {
      useMusic.setState({ status: 'error', hint: $t('This mode has no Spotify link yet.') });
      return;
    }
    kill();
    let stale = false;
    // Sound came out at least once (then a pause is yours, not the browser refusing to play).
    let started = false;
    let check = 0;
    const askTap = () => useMusic.setState({ hint: $t('Tap ▶ in the Spotify player to start.'), min: false });
    const on: EmbedHandlers = {
      onReady() {
        if (stale) return;
        const s = useMusic.getState();
        useMusic.setState({ status: 'ready', autoplay: false });
        if (!s.autoplay) return;
        const c = handle.current?.controller;
        if (!c) {
          // The plain player (the API didn't load): only its own buttons work.
          askTap();
          return;
        }
        try {
          (c.play ?? c.resume ?? c.togglePlay)?.call(c);
        } catch {
          /* the browser may want a tap inside the player */
        }
        // Browsers can refuse to start sound in a player from another site without a tap inside it.
        check = window.setTimeout(() => !stale && !started && useMusic.getState().paused && askTap(), 4500);
      },
      onState(d) {
        if (stale) return;
        if (d.isPaused === false) started = true;
        useMusic.setState((s) => ({
          status: 'ready',
          paused: typeof d.isPaused === 'boolean' ? d.isPaused : s.paused,
          position: Number.isFinite(d.position) ? Number(d.position) : s.position,
          duration: Number.isFinite(d.duration) && Number(d.duration) > 0 ? Number(d.duration) : s.duration,
          at: Date.now(),
          hint: d.isPaused === false ? undefined : s.hint,
        }));
      },
      onStarted(uri) {
        if (stale) return;
        started = true;
        useMusic.setState((s) => ({ now: { ...s.now, uri }, paused: false, hint: undefined }));
      },
    };
    void mountEmbed(host.current, ref, heightFor(st.list), on).then((h) => {
      if (stale) {
        h.destroy();
        return;
      }
      handle.current = h;
      const c = h.controller;
      setControls(
        c
          ? {
              toggle: () => {
                clearTimeout(check);
                useMusic.setState({ hint: undefined });
                if (c.togglePlay) c.togglePlay();
                else if (useMusic.getState().paused) (c.resume ?? c.play)?.call(c);
                else c.pause?.();
              },
              seek: c.seek ? (ms) => c.seek!(Math.max(0, ms) / 1000) : undefined,
            }
          : { toggle: () => useMusic.setState({ hint: $t('Use the buttons in the Spotify player.'), min: false }) },
      );
    });
    return () => {
      stale = true;
      clearTimeout(check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, open, nonce]);

  useEffect(() => handle.current?.setHeight(heightFor(list)), [list]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => kill(), []);
}

/** Your Spotify app, driven from KROOPY. */
function useRemoteEngine() {
  const engine = useMusic((s) => s.engine);
  const open = useMusic((s) => s.open);
  const connected = useSpotify((s) => s.connected);
  useEffect(() => {
    if (engine !== 'remote' || !open) return;
    if (!connected) {
      useMusic.setState({ engine: 'embed' });
      return;
    }
    return startRemoteEngine();
  }, [engine, open, connected]);
}

/** The clock of the mode that's on (its focus timer or workout), when the player's mode is that one. */
/** The clock to show next to the mode: time in this mode, or else the focus timer that's running. */
function useModeClock(modeId: string | null): { text: string; mode: boolean } | null {
  const st = useMusic();
  const timer = useFocusTimer((s) => s.timer);
  const workouts = useStore((s) => s.workouts);
  const mode = findMode(modeId);
  const ctx = { timer, workout: openSession(workouts), player: st };
  const inMode = !!mode && isModeActive(mode, ctx);
  const since = inMode ? modeSince(mode, ctx) : (timer?.start ?? null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!since) return;
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [since]);
  return since ? { text: clock(Math.max(0, Date.now() - since)), mode: inMode } : null;
}

/** Where the song is now, moving on between updates while it plays. */
function usePosition() {
  const { position, duration, at, paused } = useMusic();
  const [, tick] = useState(0);
  useEffect(() => {
    if (paused) return;
    const t = window.setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [paused]);
  const pos = paused || !at ? position : position + (Date.now() - at);
  return { pos: duration ? Math.min(pos, duration) : pos, duration };
}

function Progress({ seekable }: { seekable: boolean }) {
  const { pos, duration } = usePosition();
  if (!duration) return null;
  return (
    <div className="mdock__progress">
      <span>{clock(pos)}</span>
      <input
        type="range"
        min={0}
        max={duration}
        step={1000}
        value={pos}
        disabled={!seekable}
        onChange={(e) => seekTo(Number(e.target.value))}
        aria-label={$t('Position in the song')}
        style={{ '--p': `${(pos / duration) * 100}%` } as CSSProperties}
      />
      <span>{clock(duration)}</span>
    </div>
  );
}

function RemotePanel() {
  const { now, paused, volume, device, modeId, status } = useMusic();
  const mode = findMode(modeId);
  const [vol, setVol] = useState<number | null>(null);
  const VolIcon = (vol ?? volume ?? 0) === 0 ? VolumeX : (vol ?? volume ?? 0) < 50 ? Volume1 : Volume2;
  return (
    <div className="mdock__remote">
      <div className="mdock__now">
        {now?.cover ? <img src={now.cover} alt="" className="mdock__cover" onError={(e) => void (e.currentTarget.style.visibility = 'hidden')} /> : <span className="mdock__cover mdock__cover--emoji">{mode?.emoji ?? '🎧'}</span>}
        <div className="mdock__now-text">
          <b className="truncate">{now?.name ?? (status === 'loading' ? $t('Connecting to Spotify…') : mode?.title ?? mode?.name)}</b>
          <small className="truncate">{now?.artists ?? (device ? $t('On {device}', { device }) : $t('Nothing playing on Spotify'))}</small>
        </div>
      </div>
      <Progress seekable />
      <div className="mdock__controls">
        <button type="button" className="mdock__btn" onClick={prevTrack} aria-label={$t('Previous')} data-tip={$t('Previous')}>
          <SkipBack />
        </button>
        <button type="button" className="mdock__btn mdock__btn--main" onClick={togglePlay} aria-label={paused ? $t('Play') : $t('Pause')}>
          {paused ? <Play /> : <Pause />}
        </button>
        <button type="button" className="mdock__btn" onClick={nextTrack} aria-label={$t('Next')} data-tip={$t('Next')}>
          <SkipForward />
        </button>
      </div>
      {volume !== undefined && (
        <label className="mdock__vol">
          <VolIcon aria-hidden />
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={vol ?? volume}
            onChange={(e) => setVol(Number(e.target.value))}
            onPointerUp={() => vol !== null && (setVolume(vol), setVol(null))}
            onKeyUp={() => vol !== null && (setVolume(vol), setVol(null))}
            aria-label={$t('Volume')}
            style={{ '--p': `${vol ?? volume}%` } as CSSProperties}
          />
          <span className="mdock__vol-n">{vol ?? volume}</span>
        </label>
      )}
      {device && <p className="mdock__device truncate">{$t('Playing on {device}', { device })}</p>}
    </div>
  );
}

export default function MusicDock() {
  const st = useMusic();
  const modes = useModes();
  const mode = findMode(st.modeId, modes);
  const host = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { pos, duration } = usePosition();
  const measure = useDockHeight();
  const modeClock = useModeClock(st.modeId);
  useEmbedEngine(host);
  useRemoteEngine();

  // The mode was removed (or never existed on this device): nothing to show.
  useEffect(() => {
    if (st.open && st.modeId && !mode) closePlayer();
  }, [st.open, st.modeId, mode]);
  if (!st.open || !mode) return null;

  const remote = st.engine === 'remote';
  const idle = st.status === 'idle';
  const sub =
    st.hint && st.min
      ? st.hint
      : remote
        ? (st.now?.name ?? mode.title ?? '')
        : st.status === 'loading'
          ? $t('Loading Spotify…')
          : idle
            ? $t('Tap ▶ to play')
            : (mode.title ?? 'Spotify');
  const switchItems = [
    ...modes.filter(ready).map((m) => ({ label: `${m.emoji}  ${m.name}${m.id === mode.id ? '  ✓' : ''}`, onSelect: () => m.id !== mode.id && playMode(m.id, { expand: true }) })),
    { label: $t('Manage music modes'), onSelect: () => navigate('/music'), separator: true },
  ];

  return (
    <div ref={measure} className={cn('mdock', st.min && 'mdock--min', st.list && !remote && 'mdock--list', remote && 'mdock--remote')} role="region" aria-label={$t('Music player')}>
      {st.min ? (
        <div className="mdock__pill">
          <button type="button" className="mdock__pill-main" onClick={() => useMusic.setState({ min: false })} aria-label={$t('Show the player')}>
            <span className="mdock__emoji" aria-hidden>
              {mode.emoji}
            </span>
            <span className="mdock__pill-text">
              <b className="truncate">
                {mode.name}
                {modeClock && (
                  <span className="mdock__clock" title={modeClock.mode ? $t('Time in this mode') : $t('Focus timer')}>
                    {!modeClock.mode && <Timer aria-hidden />}
                    {modeClock.text}
                  </span>
                )}
              </b>
              <small className="truncate">{sub}</small>
            </span>
          </button>
          <button type="button" className="mdock__btn" onClick={togglePlay} aria-label={st.paused ? $t('Play') : $t('Pause')}>
            {st.paused ? <Play /> : <Pause />}
          </button>
          {remote && (
            <button type="button" className="mdock__btn" onClick={nextTrack} aria-label={$t('Next')}>
              <SkipForward />
            </button>
          )}
          <button type="button" className="mdock__btn mdock__btn--ghost" onClick={() => useMusic.setState({ min: false })} aria-label={$t('Show the player')}>
            <ChevronUp />
          </button>
          {duration > 0 && <span className="mdock__line" style={{ '--p': `${Math.min(100, (pos / duration) * 100)}%` } as CSSProperties} aria-hidden />}
        </div>
      ) : (
        <header className="mdock__head">
          <Menu
            align="start"
            width={240}
            items={switchItems}
            trigger={(t) => (
              <button type="button" {...t} className="mdock__mode" aria-label={$t('Change mode (now {mode})', { mode: mode.name })}>
                <span className="mdock__emoji" aria-hidden>
                  {mode.emoji}
                </span>
                <span className="mdock__mode-name truncate">{mode.name}</span>
                <ChevronDown className="mdock__caret" aria-hidden />
              </button>
            )}
          />
          {modeClock?.mode && (
            <span className="mdock__clock mdock__clock--head" title={$t('Time in this mode')}>
              <i aria-hidden /> {modeClock.text}
            </span>
          )}
          <div className="mdock__head-actions">
            {!remote && !idle && (
              <button type="button" className={cn('mdock__icon', st.list && 'mdock__icon--on')} onClick={() => useMusic.setState((s) => ({ list: !s.list }))} aria-pressed={st.list} aria-label={$t('Show the songs')} data-tip={$t('Songs')}>
                <ListMusic />
              </button>
            )}
            <button type="button" className="mdock__icon" onClick={() => useMusic.setState({ min: true })} aria-label={$t('Fold the player')} data-tip={$t('Fold')}>
              <ChevronDown />
            </button>
            <button type="button" className="mdock__icon" onClick={closePlayer} aria-label={$t('Close the player')} data-tip={$t('Close')}>
              <X />
            </button>
          </div>
        </header>
      )}
      {!st.min && remote && <RemotePanel />}
      {!st.min && !remote && idle && (
        <button type="button" className="mdock__start" onClick={togglePlay}>
          <Play /> {$t('Play {mode}', { mode: mode.name })}
        </button>
      )}
      <div ref={host} className={cn('mdock__embed', (st.min || remote || idle) && 'mdock__embed--away')} style={{ '--h': `${heightFor(st.list)}px` } as CSSProperties} />
      {!st.min && st.hint && <p className="mdock__hint">{st.hint}</p>}
    </div>
  );
}
