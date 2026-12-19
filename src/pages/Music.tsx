/* Music: your Spotify playlists for each moment (study, workout, recording…).
   Paste a playlist link once; then one tap plays it — and it keeps playing on every page of KROOPY.
   A workout or the focus timer can start its mode by itself. */
import { ClipboardPaste, ExternalLink, Link2, Music2, Pause, Pencil, Play, Plus, Smartphone, Trash2, Unplug } from 'lucide-react';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Modal } from '@/components/overlay';
import { Button, Field, Input, PageHeader, Segmented, Select } from '@/components/ui';
import { $t } from '@/lib/i18n';
import { cueMode, findMode, MODE_EMOJIS, modeRef, newMode, playMode, ready, removeMode, setCue, togglePlay, upsertMode, useModes, useMusic } from '@/lib/music';
import { looksLikeSpotify, parseSpotify, type SpotifyKind } from '@/lib/spotifyLink';
import { useStore } from '@/lib/store';
import { connectSpotify, disconnectSpotify, finishConnect, remoteConfig, useSpotify } from '@/features/music/remote';
import type { MusicMode } from '@/lib/types';
import { confirmDialog, toast } from '@/lib/ui';
import { cn } from '@/lib/utils';
import '@/styles/music.css';

/* ── reading a link ── */
interface Meta {
  kind: SpotifyKind;
  id: string;
  url: string;
  title?: string;
  cover?: string;
}
async function fetchMeta(link: string, signal?: AbortSignal): Promise<Meta> {
  const res = await fetch(`/api/music/meta?url=${encodeURIComponent(link.trim())}`, { signal });
  const d = (await res.json().catch(() => ({}))) as Meta & { error?: string };
  if (!res.ok) throw Object.assign(new Error(d.error || `${res.status}`), { status: res.status });
  return d;
}
const KIND_LABEL: Record<SpotifyKind, () => string> = {
  playlist: () => $t('Playlist'),
  album: () => $t('Album'),
  track: () => $t('Song'),
  artist: () => $t('Artist'),
  show: () => $t('Podcast'),
  episode: () => $t('Episode'),
};

type LinkState = 'empty' | 'checking' | 'ok' | 'bad';
/** A cover that doesn't load (offline) leaves the colours behind instead of a broken picture. */
const hideBroken = (e: SyntheticEvent<HTMLImageElement>) => void (e.currentTarget.style.visibility = 'hidden');

function ModeEditor({ mode, onClose }: { mode: MusicMode; onClose: () => void }) {
  const isNew = !findMode(mode.id);
  const [name, setName] = useState(mode.name);
  const [emoji, setEmoji] = useState(mode.emoji);
  const [link, setLink] = useState(mode.url ?? '');
  const [meta, setMeta] = useState<Meta | null>(mode.url && mode.kind && mode.sid ? { kind: mode.kind, id: mode.sid, url: mode.url, title: mode.title, cover: mode.cover } : null);
  const [state, setState] = useState<LinkState>(mode.url ? 'ok' : 'empty');
  const [error, setError] = useState('');
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const text = link.trim();
    setError('');
    if (!text) {
      setMeta(null);
      setState('empty');
      return;
    }
    if (!looksLikeSpotify(text)) {
      setMeta(null);
      setState('bad');
      setError($t('That isn’t a Spotify link. In Spotify: ⋯ → Share → Copy link.'));
      return;
    }
    const ref = parseSpotify(text);
    // Readable here: use it straight away; the name and cover arrive after.
    if (ref) setMeta({ kind: ref.kind, id: ref.id, url: ref.url });
    setState(ref ? 'ok' : 'checking');
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      fetchMeta(text, ctl.signal)
        .then((d) => {
          setMeta({ kind: d.kind, id: d.id, url: d.url, title: d.title, cover: d.cover });
          setState('ok');
        })
        .catch((e: Error & { status?: number }) => {
          if (ctl.signal.aborted) return;
          if (ref) return; // offline or Spotify didn't answer: the link itself is fine
          setState('bad');
          setError(e.status === 400 ? e.message : $t('Couldn’t open that short link. Open it in Spotify and copy the link again.'));
        });
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [link]);

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setLink(t);
    } catch {
      toast($t('Paste it in the box (long-press → Paste).'));
    }
  };

  const canSave = name.trim().length > 0 && state !== 'bad' && state !== 'checking';
  const save = () => {
    if (!canSave) return;
    const saved = upsertMode({
      ...mode,
      name,
      emoji,
      url: meta?.url,
      kind: meta?.kind,
      sid: meta?.id,
      title: meta?.title,
      cover: meta?.cover,
    });
    toast(isNew ? $t('Mode «{m}» created', { m: saved.name }) : $t('Mode «{m}» saved', { m: saved.name }));
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? $t('New music mode') : $t('Edit «{m}»', { m: mode.name })}
      description={$t('Name the moment and paste the Spotify link of its playlist.')}
      size="md"
      footer={
        <>
          <Button onClick={onClose}>{$t('Cancel')}</Button>
          <Button variant="primary" onClick={save} disabled={!canSave}>
            {$t('Save')}
          </Button>
        </>
      }
    >
      <div className="col gap-16">
        <Field label={$t('Name')}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder={$t('Study, Workout, Edit…')} />
        </Field>
        <Field label={$t('Icon')}>
          <div className="memoji" role="group" aria-label={$t('Icon')}>
            {MODE_EMOJIS.map((e) => (
              <button key={e} type="button" aria-pressed={emoji === e} onClick={() => setEmoji(e)}>
                {e}
              </button>
            ))}
          </div>
        </Field>
        <Field
          label={$t('Spotify link')}
          hint={$t('A playlist, album, song, artist or podcast. In Spotify: ⋯ → Share → Copy link.')}
          error={error || null}
        >
          <div className="mlink">
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://open.spotify.com/playlist/…" inputMode="url" autoComplete="off" spellCheck={false} invalid={state === 'bad'} />
            <Button icon={<ClipboardPaste />} onClick={paste}>
              {$t('Paste')}
            </Button>
          </div>
        </Field>
        {state === 'checking' && <p className="mstatus">{$t('Reading the link…')}</p>}
        {meta && state === 'ok' && (
          <div className="mpreview">
            {meta.cover ? <img src={meta.cover} alt="" onError={hideBroken} /> : <span className="mpreview__art">{emoji}</span>}
            <span className="mpreview__text">
              <b className="truncate">{meta.title ?? KIND_LABEL[meta.kind]()}</b>
              <small className="mstatus--ok">✓ {KIND_LABEL[meta.kind]()} · Spotify</small>
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ── full control (Spotify Premium), for the accounts the owner allowed ── */
function FullControl() {
  const engine = useMusic((s) => s.engine);
  const config = useSpotify((s) => s.config);
  const connected = useSpotify((s) => s.connected);
  useEffect(() => void remoteConfig(), []);
  if (!config?.remote || !config.clientId) return null;
  return (
    <section className="panel">
      <div className="panel__head">
        <h3 className="panel__title">{$t('Full control with Spotify Premium')}</h3>
      </div>
      <div className="panel__body music-rows">
        <p className="music-note" style={{ margin: 0 }}>
          {$t('KROOPY drives your Spotify app (phone, computer or open.spotify.com): next, previous, volume and the song playing, from the player in KROOPY. The music plays in Spotify, so it keeps going with the screen off.')}
        </p>
        {connected ? (
          <>
            <div className="music-row">
              <span>{$t('Play the modes on')}</span>
              <Segmented
                label={$t('Play the modes on')}
                value={engine}
                onChange={(v) => {
                  const st = useMusic.getState();
                  if (v === st.engine) return;
                  const was = st.open && st.modeId && st.status !== 'idle' ? st.modeId : null;
                  useMusic.setState((s) => ({ engine: v, status: 'idle', nonce: s.nonce + 1, hint: undefined, now: undefined }));
                  if (was) playMode(was, { expand: true });
                }}
                options={[
                  { value: 'remote', label: $t('My Spotify app'), icon: <Smartphone /> },
                  { value: 'embed', label: $t('Player in KROOPY'), icon: <Music2 /> },
                ]}
              />
            </div>
            <div className="music-row">
              <span className="mstatus--ok">✓ {$t('Spotify connected')}</span>
              <Button size="sm" variant="ghost" icon={<Unplug />} onClick={() => disconnectSpotify()}>
                {$t('Disconnect')}
              </Button>
            </div>
          </>
        ) : (
          <div className="music-row">
            <span>{$t('Needs Spotify Premium. Spotify asks you to allow KROOPY once.')}</span>
            <Button variant="primary" icon={<Link2 />} onClick={() => void connectSpotify(config.clientId!)}>
              {$t('Connect Spotify')}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/* ── the page ── */
export default function MusicPage() {
  const modes = useModes();
  const music = useStore((s) => s.settings.music);
  const st = useMusic();
  const [editing, setEditing] = useState<MusicMode | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Back from Spotify's sign-in page.
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (!p.has('code') && !p.has('error')) return;
    void finishConnect(p).then((r) => {
      navigate('/music', { replace: true });
      if (r === 'ok') {
        useMusic.setState({ engine: 'remote' });
        toast($t('Spotify connected'), { description: $t('Play a mode: KROOPY controls your Spotify app.') });
      } else if (r === 'denied') toast($t('You cancelled the connection, nothing was changed.'));
      else if (r === 'error') toast($t('Spotify didn’t connect. Try again.'));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const workout = cueMode('workout', music ?? {});
  const focus = cueMode('focus', music ?? {});
  const cueOptions = [{ value: '', label: $t('Nothing') }, ...modes.filter(ready).map((m) => ({ value: m.id, label: `${m.emoji}  ${m.name}` }))];
  const readyCount = modes.filter(ready).length;

  const remove = async (m: MusicMode) => {
    const ok = await confirmDialog({ title: $t('Delete «{m}»?', { m: m.name }), description: $t('Only the mode goes: your playlist stays in Spotify.'), confirmLabel: $t('Delete'), tone: 'danger' });
    if (ok) removeMode(m.id);
  };

  return (
    <div className="page">
      <PageHeader
        title={$t('Music')}
        sub={$t('A Spotify playlist for each moment. Tap a mode and it plays while you use KROOPY, on every page.')}
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setEditing(newMode())}>
            {$t('New mode')}
          </Button>
        }
      />

      <div className="music-grid">
        {modes.map((m) => {
          const ref = modeRef(m);
          const current = st.open && st.modeId === m.id && st.status !== 'idle';
          const playing = current && !st.paused;
          const auto = [workout?.id === m.id && $t('Plays when a workout starts'), focus?.id === m.id && $t('Plays with the focus timer')].filter(Boolean).join(' · ');
          return (
            <article key={m.id} className={cn('mcard', current && 'mcard--on')}>
              <div className="mcard__art">
                {m.cover ? <img src={m.cover} alt="" loading="lazy" onError={hideBroken} /> : <span aria-hidden>{m.emoji}</span>}
                {m.cover && (
                  <span className="mcard__badge" aria-hidden>
                    {m.emoji}
                  </span>
                )}
                {current && <span className="mcard__playing">{playing ? $t('Playing') : $t('Paused')}</span>}
                {ref && (
                  <button type="button" className="mcard__play" onClick={() => (current ? togglePlay() : playMode(m.id, { expand: true }))} aria-label={playing ? $t('Pause {m}', { m: m.name }) : $t('Play {mode}', { mode: m.name })}>
                    {playing ? <Pause /> : <Play />}
                  </button>
                )}
              </div>
              <div className="mcard__body">
                <div className="mcard__name truncate">{m.name}</div>
                <div className="mcard__sub truncate">{ref ? (m.title ?? KIND_LABEL[ref.kind]()) : $t('No playlist yet')}</div>
                {auto && ref && <div className="mcard__auto">{auto}</div>}
              </div>
              <div className="mcard__actions">
                {ref ? (
                  <a className="btn btn--ghost btn--sm" href={ref.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink /> {$t('Open in Spotify')}
                  </a>
                ) : (
                  <Button size="sm" variant="primary" icon={<Link2 />} onClick={() => setEditing(m)}>
                    {$t('Add playlist')}
                  </Button>
                )}
                <span className="grow" />
                <Button size="sm" variant="ghost" iconOnly icon={<Pencil />} tip={$t('Edit')} onClick={() => setEditing(m)} aria-label={$t('Edit «{m}»', { m: m.name })} />
                <Button size="sm" variant="ghost" iconOnly icon={<Trash2 />} tip={$t('Delete')} onClick={() => void remove(m)} aria-label={$t('Delete «{m}»?', { m: m.name })} />
              </div>
            </article>
          );
        })}
        <button type="button" className="mcard mcard--add" onClick={() => setEditing(newMode())}>
          <Plus /> {$t('New mode')}
        </button>
      </div>

      <div className="mt-16" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">{$t('Plays by itself')}</h3>
          </div>
          <div className="panel__body music-rows">
            <div className="music-row">
              <span>{$t('When a workout starts (Gym)')}</span>
              <Select value={workout?.id ?? ''} onChange={(e) => setCue('workout', e.target.value)} options={cueOptions} disabled={!readyCount} aria-label={$t('When a workout starts (Gym)')} />
            </div>
            <div className="music-row">
              <span>{$t('When the focus timer starts')}</span>
              <Select value={focus?.id ?? ''} onChange={(e) => setCue('focus', e.target.value)} options={cueOptions} disabled={!readyCount} aria-label={$t('When the focus timer starts')} />
            </div>
            <p className="music-note" style={{ margin: 0 }}>
              {readyCount ? $t('Not while recording: the music would end up in your video. KROO routines can play a mode too («gym mode»).') : $t('Add a playlist to a mode first.')}
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel__head">
            <h3 className="panel__title">{$t('How to add your playlist')}</h3>
          </div>
          <div className="panel__body music-rows">
            <ol className="music-steps">
              <li>{$t('In Spotify, open the playlist and tap ⋯ (or Share).')}</li>
              <li>{$t('Tap «Copy link».')}</li>
              <li>{$t('Here, edit a mode and paste it. Done.')}</li>
            </ol>
            <p className="music-note" style={{ margin: 0 }}>
              {$t('Whole songs play if you’re signed in to Spotify in this browser (open.spotify.com); if not, Spotify only plays 30-second previews. On iPhone, «Open in Spotify» plays it in the app.')}
            </p>
          </div>
        </section>
      </div>

      <div className="mt-16">
        <FullControl />
      </div>

      <p className="music-note mt-16">
        {$t('Lyrics: Spotify shows them in its app (the song playing → Lyrics). Spotify’s rules don’t let other apps show lyrics with its music.')}
      </p>

      {editing && <ModeEditor mode={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
