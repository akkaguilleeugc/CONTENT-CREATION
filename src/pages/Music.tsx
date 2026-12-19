/* Music: a mode for each moment (study, workout, create…) with its Spotify playlist and its timer.
   «KROO, study mode» (or Start) switches it on: the focus timer (or a gym workout) and the playlist, which
   keeps playing on every page of KROOPY. A workout or the focus timer can also start a mode's music by itself. */
import { ClipboardPaste, Dumbbell, ExternalLink, Info, Link2, Mic, Music2, Pause, Pencil, Play, Plus, Power, Smartphone, Square, Timer, Trash2, Unplug } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Modal } from '@/components/overlay';
import { Button, Field, Input, PageHeader, Segmented, Select } from '@/components/ui';
import { WORK_ACTIVITIES } from '@/lib/constants';
import { useFocusTimer } from '@/lib/focusTimer';
import { openSession } from '@/lib/gymActions';
import { $t } from '@/lib/i18n';
import { activateMode, activityLabel, endMode, isModeActive, modePhrase, modeSince } from '@/lib/modes';
import { clock, cueMode, findMode, FOCUS_LENGTHS, getModes, MODE_EMOJIS, modeRef, modeTimer, newMode, playMode, ready, removeMode, setCue, togglePlay, upsertMode, useModes, useMusic } from '@/lib/music';
import { looksLikeSpotify, parseSpotify, type SpotifyKind } from '@/lib/spotifyLink';
import { useStore } from '@/lib/store';
import { connectSpotify, disconnectSpotify, finishConnect, remoteConfig, useSpotify } from '@/features/music/remote';
import { matchModeCommand, matchRoutine, norm } from '@/features/kroo/routines';
import type { MusicMode, MusicModeTimer, WorkActivity } from '@/lib/types';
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
/** «KROO, study mode» */
const sayIt = (m: Pick<MusicMode, 'name'>) => `KROO, ${modePhrase(m as MusicMode).toLowerCase()}`;
const splitPhrases = (s: string) => s.split(/[,;\n]/).map((p) => p.trim()).filter(Boolean).slice(0, 4);

/** Re-renders every second while `on` (the clock of a mode that's on). */
function useTick(on: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => set((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [on]);
}

/** What the mode brings besides music, in a few words. */
function TimerTag({ mode }: { mode: MusicMode }) {
  const t = modeTimer(mode);
  if (t.kind === 'focus')
    return (
      <span className="mtag">
        <Timer aria-hidden />
        <span className="truncate">
          {$t('{n} min', { n: t.minutes })} · {activityLabel(t.activity)}
        </span>
      </span>
    );
  if (t.kind === 'workout')
    return (
      <span className="mtag">
        <Dumbbell aria-hidden />
        <span className="truncate">{$t('Gym workout')}</span>
      </span>
    );
  return (
    <span className="mtag">
      <Music2 aria-hidden />
      <span className="truncate">{$t('Music only')}</span>
    </span>
  );
}

/* ── editing a mode ── */
function ModeEditor({ mode, onClose }: { mode: MusicMode; onClose: () => void }) {
  const uid = useId();
  const isNew = !findMode(mode.id);
  const start = modeTimer(mode);
  const [name, setName] = useState(mode.name);
  const [emoji, setEmoji] = useState(mode.emoji);
  const [link, setLink] = useState(mode.url ?? '');
  const [meta, setMeta] = useState<Meta | null>(mode.url && mode.kind && mode.sid ? { kind: mode.kind, id: mode.sid, url: mode.url, title: mode.title, cover: mode.cover } : null);
  const [state, setState] = useState<LinkState>(mode.url ? 'ok' : 'empty');
  const [error, setError] = useState('');
  const [timer, setTimer] = useState<MusicModeTimer>(isNew ? 'focus' : start.kind);
  const [minutes, setMinutes] = useState(start.minutes);
  const [activity, setActivity] = useState<WorkActivity>(start.activity);
  const [phrases, setPhrases] = useState((mode.phrases ?? []).join(', '));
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

  // What KROO would hear, and what else already answers to it.
  const list = splitPhrases(phrases);
  const clashes = useMemo(() => {
    const draft: MusicMode = { ...mode, name: name.trim() || '…', phrases: list };
    const out = new Set<string>();
    for (const p of [modePhrase(draft), ...list]) {
      const r = matchRoutine(p);
      if (r) out.add($t('«{p}» already starts the routine «{r}» (routines go first).', { p, r: r.name }));
    }
    const others = getModes().filter((o) => o.id !== mode.id);
    const twin = others.find((o) => norm(o.name) === norm(name));
    if (twin) out.add($t('Another mode is called «{m}».', { m: twin.name }));
    for (const p of list) {
      const hit = matchModeCommand(p, others);
      if (hit?.kind === 'start') out.add($t('«{p}» already starts «{m}».', { p, m: hit.mode.name }));
    }
    return [...out];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, phrases]);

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
      timer,
      minutes,
      activity,
      phrases: list,
    });
    toast(isNew ? $t('Mode «{m}» created', { m: saved.name }) : $t('Mode «{m}» saved', { m: saved.name }), { description: $t('Say «{p}» to switch it on.', { p: sayIt(saved) }) });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? $t('New mode') : $t('Edit «{m}»', { m: mode.name })}
      description={$t('Its playlist and what starts with it. KROO switches it on when you say its name.')}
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
      <div className="meditor">
        <div className="meditor__name">
          <span className="meditor__emoji" aria-hidden>
            {emoji}
          </span>
          <Field label={$t('Name')} className="grow" htmlFor={`${uid}-name`}>
            <Input id={`${uid}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder={$t('Study, Workout, Edit…')} />
          </Field>
        </div>
        <div className="memoji" role="group" aria-label={$t('Icon')}>
          {MODE_EMOJIS.map((e) => (
            <button key={e} type="button" aria-pressed={emoji === e} aria-label={e} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>

        <section className="msec">
          <h4 className="msec__title">
            <Music2 aria-hidden /> {$t('Playlist')}
          </h4>
          <Field label={$t('Spotify link')} hint={$t('A playlist, album, song, artist or podcast. In Spotify: ⋯ → Share → Copy link.')} error={error || null} htmlFor={`${uid}-link`}>
            <div className="mlink">
              <Input id={`${uid}-link`} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://open.spotify.com/playlist/…" inputMode="url" autoComplete="off" spellCheck={false} invalid={state === 'bad'} />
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
        </section>

        <section className="msec">
          <h4 className="msec__title">
            <Timer aria-hidden /> {$t('When the mode starts')}
          </h4>
          <Segmented
            label={$t('When the mode starts')}
            value={timer}
            onChange={setTimer}
            options={[
              { value: 'focus', label: $t('Focus timer'), icon: <Timer /> },
              { value: 'workout', label: $t('Gym workout'), icon: <Dumbbell /> },
              { value: 'none', label: $t('Music only'), icon: <Music2 /> },
            ]}
          />
          {timer === 'focus' && (
            <div className="form-grid">
              <Field label={$t('Length')}>
                <Select value={String(minutes)} onChange={(e) => setMinutes(Number(e.target.value))} options={[...new Set([...FOCUS_LENGTHS, minutes])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: $t('{n} min', { n }) }))} aria-label={$t('Length')} />
              </Field>
              <Field label={$t('Counts as')}>
                <Select value={activity} onChange={(e) => setActivity(e.target.value as WorkActivity)} options={WORK_ACTIVITIES.map((a) => ({ value: a.id, label: a.label }))} aria-label={$t('Counts as')} />
              </Field>
            </div>
          )}
          <p className="msec__note">
            {timer === 'focus'
              ? activity === 'recording'
                ? $t('While you record, the music pauses: it would end up in your video.')
                : $t('The minutes are logged in Trackers when the mode ends.')
              : timer === 'workout'
                ? $t('Starts a workout in Gym; you finish it there, with your sets.')
                : $t('Just the playlist.')}
          </p>
        </section>

        <section className="msec">
          <h4 className="msec__title">
            <Mic aria-hidden /> {$t('With KROO')}
          </h4>
          <p className="msay">
            «{sayIt({ name: name.trim() || '…' })}»
            <small>{$t('or «{p} 25 minutes» for another length', { p: sayIt({ name: name.trim() || '…' }) })}</small>
          </p>
          <Field label={$t('Other phrases (optional)')} hint={$t('Separated by commas. For example: time to study, let’s study')} htmlFor={`${uid}-say`}>
            <Input id={`${uid}-say`} value={phrases} onChange={(e) => setPhrases(e.target.value)} maxLength={200} placeholder={$t('time to study, let’s study')} autoComplete="off" />
          </Field>
          {clashes.length > 0 && (
            <ul className="mclash" role="status">
              {clashes.map((c) => (
                <li key={c}>
                  <Info aria-hidden /> {c}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}

/* ── a mode on the page ── */
function ModeCard({ m, onEdit }: { m: MusicMode; onEdit: () => void }) {
  const st = useMusic();
  const timer = useFocusTimer((s) => s.timer);
  const workouts = useStore((s) => s.workouts);
  const navigate = useNavigate();
  const workout = openSession(workouts);
  const ref = modeRef(m);
  const t = modeTimer(m);
  const current = st.open && st.modeId === m.id && st.status !== 'idle';
  const playing = current && !st.paused;
  const ctx = { timer, workout, player: st };
  const active = isModeActive(m, ctx);
  const since = active ? modeSince(m, ctx) : null;
  useTick(!!since);
  const canStart = t.kind !== 'none' || !!ref;

  const start = () => {
    const r = activateMode(m.id, 'tap');
    toast(r.title, { description: r.details, ...(t.kind === 'workout' ? { action: { label: $t('Open Gym'), run: () => navigate('/gym') } } : {}) });
  };
  const stop = () => {
    const r = endMode(m.id);
    toast(r.title, { description: r.details || undefined, ...(r.open ? { action: { label: $t('Open Gym'), run: () => navigate('/gym') } } : {}) });
  };
  const remove = async () => {
    const ok = await confirmDialog({ title: $t('Delete «{m}»?', { m: m.name }), description: $t('Only the mode goes: your playlist stays in Spotify.'), confirmLabel: $t('Delete'), tone: 'danger' });
    if (ok) removeMode(m.id);
  };

  return (
    <article className={cn('mcard', current && 'mcard--on', active && 'mcard--active')}>
      <div className="mcard__art">
        {m.cover ? <img src={m.cover} alt="" loading="lazy" onError={hideBroken} /> : <span className="mcard__glyph" aria-hidden>{m.emoji}</span>}
        {m.cover && (
          <span className="mcard__badge" aria-hidden>
            {m.emoji}
          </span>
        )}
        {active ? (
          <span className="mcard__state mcard__state--active">
            <i aria-hidden /> {since ? clock(Date.now() - since) : $t('On')}
          </span>
        ) : (
          current && <span className="mcard__state">{playing ? $t('Playing') : $t('Paused')}</span>
        )}
        {ref ? (
          <button type="button" className="mcard__play" onClick={() => (current ? togglePlay() : playMode(m.id, { expand: true }))} aria-label={playing ? $t('Pause {m}', { m: m.name }) : $t('Play {mode}', { mode: m.name })} data-tip={playing ? $t('Pause') : $t('Music only')}>
            {playing ? <Pause /> : <Play />}
          </button>
        ) : (
          <button type="button" className="mcard__add" onClick={onEdit}>
            <Plus aria-hidden />
            <span className="mcard__add-text">{$t('Add playlist')}</span>
          </button>
        )}
      </div>
      <div className="mcard__body">
        <h3 className="mcard__name truncate">{m.name}</h3>
        <p className="mcard__sub truncate">{ref ? (m.title ?? KIND_LABEL[ref.kind]()) : $t('No playlist yet')}</p>
        <div className="mcard__tags">
          <TimerTag mode={m} />
        </div>
        <p className="mcard__voice truncate">
          <Mic aria-hidden /> «{sayIt(m)}»
        </p>
      </div>
      <div className="mcard__actions">
        {active ? (
          <Button size="sm" icon={<Square />} onClick={stop}>
            {$t('End')}
          </Button>
        ) : (
          canStart && (
            <Button size="sm" variant="primary" icon={<Power />} onClick={start}>
              {$t('Start')}
            </Button>
          )
        )}
        <span className="grow" />
        {ref && (
          <a className="btn btn--ghost btn--sm btn--icon" href={ref.url} target="_blank" rel="noopener noreferrer" aria-label={$t('Open in Spotify')} data-tip={$t('Open in Spotify')}>
            <ExternalLink />
          </a>
        )}
        <Button size="sm" variant="ghost" iconOnly icon={<Pencil />} tip={$t('Edit')} onClick={onEdit} aria-label={$t('Edit «{m}»', { m: m.name })} />
        <Button size="sm" variant="ghost" iconOnly icon={<Trash2 />} tip={$t('Delete')} onClick={() => void remove()} aria-label={$t('Delete «{m}»', { m: m.name })} />
      </div>
    </article>
  );
}

/* ── «KROO, study mode» ── */
function KrooPanel() {
  const modes = useModes();
  const ex = modes.find((m) => modeTimer(m).kind === 'focus') ?? modes[0];
  const rows: [string, string][] = ex
    ? [
        [sayIt(ex), ex.url ? $t('Its timer and its playlist, at once.') : $t('Its timer (add a playlist for the music).')],
        [`${sayIt(ex)} ${$t('25 minutes')}`, $t('The same, with another length.')],
        [$t('KROO, end the mode'), $t('Logs the minutes and pauses the music.')],
      ]
    : [];
  return (
    <section className="panel">
      <div className="panel__head">
        <h3 className="panel__title">
          <Mic className="panel__icon" aria-hidden /> {$t('With KROO')}
        </h3>
      </div>
      <div className="panel__body">
        <p className="music-lead">{$t('Say a mode’s name and KROO switches it on: the timer and the music.')}</p>
        <ul className="msays">
          {rows.map(([say, what]) => (
            <li key={say}>
              <b>«{say}»</b>
              <span>{what}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ── music that starts by itself ── */
function CuesPanel() {
  const modes = useModes();
  const music = useStore((s) => s.settings.music);
  const workout = cueMode('workout', music ?? {});
  const focus = cueMode('focus', music ?? {});
  const options = [{ value: '', label: $t('Nothing') }, ...modes.filter(ready).map((m) => ({ value: m.id, label: `${m.emoji}  ${m.name}` }))];
  const readyCount = modes.filter(ready).length;
  return (
    <section className="panel">
      <div className="panel__head">
        <h3 className="panel__title">
          <Play className="panel__icon" aria-hidden /> {$t('Plays by itself')}
        </h3>
      </div>
      <div className="panel__body">
        <p className="music-lead">{readyCount ? $t('Music when you start something, without saying anything.') : $t('Add a playlist to a mode first.')}</p>
        <div className="form-grid">
          <Field label={$t('When a workout starts (Gym)')}>
            <Select value={workout?.id ?? ''} onChange={(e) => setCue('workout', e.target.value)} options={options} disabled={!readyCount} aria-label={$t('When a workout starts (Gym)')} />
          </Field>
          <Field label={$t('When the focus timer starts')}>
            <Select value={focus?.id ?? ''} onChange={(e) => setCue('focus', e.target.value)} options={options} disabled={!readyCount} aria-label={$t('When the focus timer starts')} />
          </Field>
        </div>
        <p className="msec__note">{$t('Never while recording: the music would end up in your video.')}</p>
      </div>
    </section>
  );
}

/* ── how to add a playlist (+ what Spotify allows) ── */
function HowPanel() {
  return (
    <section className="panel">
      <div className="panel__head">
        <h3 className="panel__title">
          <Link2 className="panel__icon" aria-hidden /> {$t('How to add your playlist')}
        </h3>
      </div>
      <div className="panel__body">
        <ol className="music-steps">
          <li>{$t('In Spotify, open the playlist and tap ⋯ (or Share).')}</li>
          <li>{$t('Tap «Copy link».')}</li>
          <li>{$t('Here, edit a mode and paste it. Done.')}</li>
        </ol>
        <ul className="music-notes">
          <li>
            <Info aria-hidden />
            {$t('Whole songs play if you’re signed in to Spotify in this browser (open.spotify.com); if not, Spotify only plays 30-second previews. On iPhone, «Open in Spotify» plays it in the app.')}
          </li>
          <li>
            <Info aria-hidden />
            {$t('Lyrics: Spotify shows them in its app (the song playing → Lyrics). Spotify’s rules don’t let other apps show lyrics with its music.')}
          </li>
        </ul>
      </div>
    </section>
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
        <h3 className="panel__title">
          <Smartphone className="panel__icon" aria-hidden /> {$t('Full control with Spotify Premium')}
        </h3>
      </div>
      <div className="panel__body music-rows">
        <p className="music-lead">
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

  return (
    <div className="page music">
      <PageHeader
        title={$t('Music')}
        sub={$t('A mode for each moment, with its playlist and its timer. Say «KROO, study mode» and it all starts; the music keeps playing on every page.')}
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setEditing(newMode())}>
            {$t('New mode')}
          </Button>
        }
      />

      {modes.length ? (
        <div className="music-grid">
          {modes.map((m) => (
            <ModeCard key={m.id} m={m} onEdit={() => setEditing(m)} />
          ))}
        </div>
      ) : (
        <div className="music-empty">
          <Music2 aria-hidden />
          <p>{$t('No modes yet. Create one for studying, working out or editing.')}</p>
          <Button variant="primary" icon={<Plus />} onClick={() => setEditing(newMode())}>
            {$t('New mode')}
          </Button>
        </div>
      )}

      <div className="music-stack">
        <div className="music-pair">
          <KrooPanel />
          <CuesPanel />
        </div>
        <HowPanel />
        <FullControl />
      </div>

      {editing && <ModeEditor mode={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
