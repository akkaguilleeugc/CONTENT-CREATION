/* The KROO island: a small Kroo that floats on every page. Tap it (or press Alt+K) and talk; it opens into a
   card with what KROO heard, its answer and what it did (with Undo), then folds back by itself.
   It also brings up the morning summary and «Your week». Hidden on /kroo and /ai, and in Settings. */
import { AudioLines, Maximize2, Mic, Square, Timer, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mascot } from '@/components/Mascot';
import { isAction, ToolChip, toolName, VOICE_AUTO, type ToolPart } from '@/features/aiActions';
import { useFocusTimer } from '@/lib/focusTimer';
import { $t } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { DoneChip } from './DoneChip';
import { dismissNotice, markUndone, moodOf, textOf, toolParts, useKroo, useLevelRef } from './state';
import '@/styles/kroo.css';
import '@/styles/kroo-island.css';
import { findMode } from '@/lib/music';
const modeName = (id: string) => findMode(id)?.name ?? '';

const HIDE_ON = ['/kroo', '/ai'];
const LINGER = 12_000;

export function KrooIsland() {
  const loc = useLocation();
  const navigate = useNavigate();
  const on = useStore((s) => s.settings.kroo?.island !== false);
  const k = useKroo();
  const { phase, messages, notice, err, live, status, undos } = k;
  const [recent, setRecent] = useState(false);
  const [closed, setClosed] = useState(0);
  const hovering = useRef(false);
  const levelRef = useLevelRef();
  const timer = useFocusTimer((s) => s.timer);
  const [, tick] = useState(0);

  // Stay open a little after KROO finishes, then fold back (not while the pointer is on it).
  useEffect(() => {
    if (phase !== 'idle') {
      setRecent(true);
      return;
    }
    if (!k.activity || k.activity < closed) return;
    setRecent(true);
    const id = setInterval(() => {
      if (!hovering.current && Date.now() - useKroo.getState().activity > LINGER) {
        setRecent(false);
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase, k.activity, closed]);

  // The focus timer's minutes, once a minute.
  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => tick((x) => x + 1), 30_000);
    return () => clearInterval(id);
  }, [timer]);

  if (!on || !live || !status?.configured || HIDE_ON.some((p) => loc.pathname.startsWith(p))) return null;

  const { mood, label } = moodOf(k);
  const open = phase !== 'idle' || !!notice || (recent && messages.length > 0) || !!err;
  const close = () => {
    dismissNotice();
    setRecent(false);
    setClosed(Date.now());
    useKroo.setState({ err: '' });
    if (phase === 'speaking') k.stopTalking();
  };
  const last = [...messages].reverse().find((m) => m.role === 'assistant');
  const heard = [...messages].reverse().find((m) => m.role === 'user');
  const lastIsNewer = !!last && !!heard && messages.indexOf(last) > messages.indexOf(heard);
  const reply = lastIsNewer && last ? last : null;
  const mins = timer ? Math.floor((Date.now() - timer.start) / 60_000) : 0;
  const listening = phase === 'listening' || phase === 'hearing';

  return (
    <div
      className={cn('kisland', open && 'kisland--open', `kisland--${phase}`)}
      onPointerEnter={() => (hovering.current = true)}
      onPointerLeave={() => (hovering.current = false)}
    >
      {open && (
        <section className="kisland__card" aria-label="KROO" role="dialog">
          <header className="kisland__head">
            <span className="kisland__status" role="status" aria-live="polite">
              {notice && phase === 'idle' ? notice.title : label}
            </span>
            <button type="button" className="kisland__icon" onClick={() => navigate('/kroo')} aria-label={$t('Open KROO')} title={$t('Open KROO')}>
              <Maximize2 />
            </button>
            <button type="button" className="kisland__icon" onClick={close} aria-label={$t('Close')}>
              <X />
            </button>
          </header>

          {notice && phase === 'idle' ? (
            <div className="kisland__body">
              <p className="kisland__text">{notice.text}</p>
              {notice.links?.map((l) => (
                <a key={l.href} className="kisland__link" href={l.href} target="_blank" rel="noopener noreferrer" onClick={dismissNotice}>
                  {l.label}
                </a>
              ))}
              <div className="kisland__row">
                {notice.kind !== 'links' && (
                  <button type="button" className="kisland__chip" onClick={() => k.speak(notice.text)}>
                    <Volume2 /> {$t('Read it to me')}
                  </button>
                )}
                {notice.to && (
                  <Link className="kisland__chip kisland__chip--lime" to={notice.to.href} onClick={dismissNotice}>
                    {notice.to.label}
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="kisland__body">
              {heard && <p className="kisland__you">{textOf(heard)}</p>}
              {reply && (
                <div className="kisland__reply">
                  {reply.parts.map((p, i) => {
                    if (p.type === 'text') return p.text.trim() ? <p key={i}>{p.text}</p> : null;
                    if (!p.type.startsWith('tool-')) return null;
                    const tp = p as unknown as ToolPart;
                    const name = toolName(tp);
                    if (!isAction(name)) return <ToolChip key={tp.toolCallId} part={tp} />;
                    if (!VOICE_AUTO.includes(name))
                      return (
                        <Link key={tp.toolCallId} to="/kroo" className="kisland__chip kisland__chip--lime">
                          {$t('Check it in KROO')}
                        </Link>
                      );
                    return <DoneChip key={tp.toolCallId} part={tp} u={undos[tp.toolCallId]} onUndo={() => markUndone(tp.toolCallId)} />;
                  })}
                </div>
              )}
              {!heard && !err && <p className="subtle kisland__hint">{$t('Talk: «What do I have today?», «Log 2 litres of water», «Recording mode»…')}</p>}
              {err && <p className="kroo__error">{err}</p>}
              {reply && toolParts(reply).length === 0 && !textOf(reply) && <p className="subtle">…</p>}
            </div>
          )}
        </section>
      )}

      <div className="kisland__dock">
        {timer && !open && (
          <Link to={timer.mode ? '/music' : '/trackers'} className="kisland__timer" title={timer.mode ? modeName(timer.mode) : $t('Focus timer')}>
            {timer.mode && findMode(timer.mode) ? <span aria-hidden>{findMode(timer.mode)!.emoji}</span> : <Timer />} {mins} min
          </Link>
        )}
        <div className="kisland__orb" ref={levelRef}>
          {k.prefs.handsFree && phase === 'idle' && <span className="kisland__ear" aria-hidden title={$t('Listening for «KROO»')} />}
          <Mascot state={mood} size={46} label={listening ? $t('Done talking') : $t('Talk to KROO (Alt+K)')} onClick={k.tap} />
        </div>
        {open && phase !== 'idle' && (
          <button type="button" className="kisland__mic" onClick={k.tap} aria-label={listening ? $t('Done talking') : phase === 'speaking' ? $t('Interrupt') : $t('Cancel')}>
            {listening ? <Square /> : phase === 'speaking' ? <Mic /> : <X />}
          </button>
        )}
        {open && phase === 'idle' && (
          <button type="button" className="kisland__mic kisland__mic--idle" onClick={k.tap} aria-label={$t('Talk to KROO')}>
            <AudioLines />
          </button>
        )}
      </div>
    </div>
  );
}
