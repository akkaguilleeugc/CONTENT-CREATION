/* KROO by voice — Kroo inside KROOPY, made for the phone. Tap and talk (or say «KROO» with hands-free on):
   Kroo answers out loud, sentence by sentence while it thinks, and does things at once — log a workout,
   water or weight, save ideas, create tasks, add events — each with an Undo. The conversation is the same
   one the KROO island shows on every page (src/features/kroo/engine.tsx); it's saved with the rest of
   KROOPY AI's history. */
import { AudioLines, CalendarClock, Ear, ListChecks, MessageSquarePlus, Mic, Settings2, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mascot } from '@/components/Mascot';
import { EmptyState, Modal } from '@/components/overlay';
import { Button, Field, PageHeader, Select, Switch } from '@/components/ui';
import { ActionCard, isAction, ToolChip, toolName, VOICE_AUTO, type ToolPart } from '@/features/aiActions';
import { DoneChip } from '@/features/kroo/DoneChip';
import { RoutinesEditor } from '@/features/kroo/RoutinesEditor';
import { markUndone, moodOf, newConversation, retrainedWake, setPrefs, textOf, useKroo, useLevelRef, type Prefs } from '@/features/kroo/state';
import { Enroller, loadModel, saveModel } from '@/features/kroo/wake/listener';
import { clearLocal, localReady, trainLocal, type Sensitivity } from '@/features/kroo/wake/local';
import { KrooDesktop } from '@/features/krooDesktop';
import { $t } from '@/lib/i18n';
import { unlockAudio, voiceSupported } from '@/lib/kroo';
import { useMediaQuery } from '@/lib/hooks';
import { haptic } from '@/lib/pwa';
import { useSync } from '@/lib/sync';
import { toast } from '@/lib/ui';
import { cn } from '@/lib/utils';
import '@/styles/kroo.css';

/* ═══════════════ the conversation ═══════════════ */
function VoiceChat({ autoListen }: { autoListen: boolean }) {
  const k = useKroo();
  const { phase, messages, err, prefs, undos, live } = k;
  const [setupOpen, setSetupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [routinesOpen, setRoutinesOpen] = useState(false);
  const orbRef = useLevelRef();
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the newest exchange in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, phase]);

  // Opened from the + menu or a home-screen shortcut: start listening straight away.
  const started = useRef(false);
  useEffect(() => {
    if (autoListen && live && !started.current && voiceSupported()) {
      started.current = true;
      unlockAudio();
      useKroo.getState().listen(false);
    }
  }, [autoListen, live]);

  const toggleHandsFree = (on: boolean) => {
    if (!on) return setPrefs({ handsFree: false });
    unlockAudio();
    if (!loadModel()) return setSetupOpen(true);
    setPrefs({ handsFree: true });
  };

  const { mood, label } = moodOf(k);
  const shown = messages.slice(-8);
  const phone = useMediaQuery('(max-width: 767px)');
  const short = useMediaQuery('(max-width: 767px) and (max-height: 720px)');
  const chatting = shown.length > 0;
  const orbSize = phone ? (chatting ? 64 : short ? 84 : 120) : chatting ? 120 : 150;
  const voiceName = k.status?.voice === 'elevenlabs' ? 'ElevenLabs' : 'OpenAI';

  return (
    <div className={cn('kroo', `kroo--${phase}`, chatting && 'kroo--chat')}>
      <div className="kroo__top">
        <span className="kroo__voice">
          <AudioLines /> {voiceName}
        </span>
        <div className="row gap-8">
          <Button size="sm" variant="ghost" icon={<ListChecks />} onClick={() => setRoutinesOpen(true)} aria-label={$t('Routines')} title={$t('Routines')} />
          <Button size="sm" variant="ghost" icon={<Settings2 />} onClick={() => setSettingsOpen(true)} aria-label={$t('Voice settings')} />
          <Button size="sm" variant="ghost" icon={<MessageSquarePlus />} onClick={newConversation} disabled={!messages.length} aria-label={$t('New conversation')} />
        </div>
      </div>

      <div className="kroo__stage">
        <div className="kroo__orb" ref={orbRef}>
          <span className="kroo__ring kroo__ring--a" aria-hidden />
          <span className="kroo__ring kroo__ring--b" aria-hidden />
          <Mascot state={mood} size={orbSize} label={$t('Talk to KROO')} onClick={k.tap} />
        </div>
        <p className="kroo__status" role="status" aria-live="polite">
          {label}
        </p>
        {!shown.length && (
          <button type="button" className="kroo__plan" onClick={() => k.ask($t('Organise my day'))} disabled={phase !== 'idle' || !live} title={$t('Kroo plans your day from now: your tasks, calendar and gym.')}>
            <CalendarClock aria-hidden /> {$t('Organise my day')}
          </button>
        )}
      </div>

      <div className="kroo__log" ref={listRef}>
        {!shown.length && (
          <div className="kroo__hints">
            <p className="subtle">{$t('Try saying:')}</p>
            {[$t('«I did 3 sets of 8 bench press at 60 kilos»'), $t('«I just drank half a litre of water»'), $t('«What do I have tomorrow?»'), $t('«What’s the weather like tomorrow?»'), $t('«Recording mode»')].map((h) => (
              <span key={h} className="kroo__hint">
                {h}
              </span>
            ))}
          </div>
        )}
        {shown.map((m) =>
          m.role === 'user' ? (
            <p key={m.id} className="kroo__you">
              {textOf(m)}
            </p>
          ) : (
            <div key={m.id} className="kroo__reply">
              {m.parts.map((p, i) => {
                if (p.type === 'text') return p.text.trim() ? <p key={i}>{p.text}</p> : null;
                if (!p.type.startsWith('tool-')) return null;
                const tp = p as unknown as ToolPart;
                const name = toolName(tp);
                if (!isAction(name)) return <ToolChip key={tp.toolCallId} part={tp} />;
                if (!VOICE_AUTO.includes(name)) return <ActionCard key={tp.toolCallId} part={tp} onAnswer={(output) => k.answer(tp.toolCallId, name, output)} />;
                return <DoneChip key={tp.toolCallId} part={tp} u={undos[tp.toolCallId]} onUndo={() => markUndone(tp.toolCallId)} />;
              })}
            </div>
          ),
        )}
        {err && <p className="kroo__error">{err}</p>}
      </div>

      <div className="kroo__controls">
        <button
          type="button"
          className={cn('kroo__mic', phase !== 'idle' && 'kroo__mic--on')}
          onClick={k.tap}
          disabled={!live}
          aria-label={phase === 'idle' ? $t('Talk to KROO') : phase === 'listening' || phase === 'hearing' ? $t('Done talking') : phase === 'speaking' ? $t('Interrupt') : $t('Cancel')}
        >
          {phase === 'idle' || phase === 'speaking' ? <Mic /> : <Square />}
        </button>
        <div className="kroo__toggles">
          <label className="kroo__toggle">
            <span>{$t('Conversation mode')}</span>
            <Switch checked={prefs.followUp} onChange={(v) => setPrefs({ followUp: v })} label={$t('Conversation mode')} />
          </label>
          <label className="kroo__toggle">
            <span>
              <Ear /> {$t('Hands-free «KROO»')}
            </span>
            <Switch checked={prefs.handsFree} onChange={toggleHandsFree} label={$t('Hands-free «KROO»')} />
          </label>
        </div>
        {prefs.handsFree ? (
          <p className="kroo__note subtle">{$t('KROO listens on every page while KROOPY is open with the screen on: phones don’t let web pages listen in the background.')}</p>
        ) : (
          <p className="kroo__note subtle">{$t('Tip: Alt+K talks to KROO from any page.')}</p>
        )}
      </div>

      <WakeSetup
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        onDone={() => {
          setSetupOpen(false);
          retrainedWake();
          setPrefs({ handsFree: true });
        }}
      />
      <VoiceSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        setPrefs={setPrefs}
        onRetrain={() => {
          setSettingsOpen(false);
          setSetupOpen(true);
        }}
      />
      <Modal open={routinesOpen} onClose={() => setRoutinesOpen(false)} title={$t('Routines')} description={$t('Say a phrase and KROO does several things in a row. Recognised on your device: instant and free.')}>
        <RoutinesEditor />
      </Modal>
    </div>
  );
}

/* ═══════════════ teach KROO your «KROO» ═══════════════ */
const SAMPLES = 4;
function WakeSetup({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<'intro' | 'record' | 'train' | 'error'>('intro');
  const [count, setCount] = useState(0);
  const [hint, setHint] = useState('');
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState('');
  const enr = useRef<Enroller | null>(null);
  const bar = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) {
      enr.current?.stop();
      enr.current = null;
      setStep('intro');
      setCount(0);
      setHint('');
      setProgress(0);
    }
  }, [open]);

  const finish = async (e: Enroller) => {
    e.stop();
    setStep('train');
    saveModel(e.build());
    try {
      await trainLocal(e.audios, (p) => setProgress(p));
      onDone();
      toast($t('KROO knows your voice'), { tone: 'success', description: $t('Say «KROO» and then what you need.') });
    } catch {
      // The first check still works; the second opinion is downloaded next time.
      onDone();
      toast($t('Hands-free is on'), { description: $t('The extra check couldn’t be prepared now, so there may be some false alarms. You can repeat this in Voice settings.') });
    }
  };

  const start = async () => {
    unlockAudio();
    setCount(0);
    setHint('');
    const e = new Enroller({
      onLevel: (l) => bar.current?.style.setProperty('--lvl', l.toFixed(3)),
      onSample: (n) => {
        setCount(n);
        setHint('');
        haptic(12);
        if (n >= SAMPLES) void finish(e);
      },
      onHint: (h) => setHint(h),
    });
    enr.current = e;
    try {
      await e.start();
      setStep('record');
    } catch {
      setStep('error');
      setMsg($t('KROO can’t use the microphone. Allow it for this site in your browser settings.'));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={$t('Teach KROO your «KROO»')} description={$t('So it only answers to you. Your voice stays on this device: only numbers are kept, never audio.')}>
      {step === 'intro' && (
        <div className="col gap-12">
          <p>{$t('Say «KROO» {n} times, the way you’ll say it normally, with a short pause after each one.', { n: SAMPLES })}</p>
          <Button variant="lime" icon={<Mic />} onClick={start}>
            {$t('Start')}
          </Button>
        </div>
      )}
      {step === 'record' && (
        <div className="kroo-setup">
          <div className="kroo-setup__dots" aria-label={$t('{n} of {total}', { n: count, total: SAMPLES })}>
            {Array.from({ length: SAMPLES }, (_, i) => (
              <span key={i} className={cn('kroo-setup__dot', i < count && 'kroo-setup__dot--on')} />
            ))}
          </div>
          <p className="kroo-setup__say">{$t('Say «KROO»')}</p>
          <span className="kroo-setup__level" ref={bar} />
          <p className="subtle kroo-setup__hint">{hint || $t('{n} of {total}', { n: count, total: SAMPLES })}</p>
        </div>
      )}
      {step === 'train' && (
        <div className="kroo-setup">
          <p>{$t('Learning your voice…')}</p>
          <div className="kroo-setup__progress">
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="subtle">{$t('This takes a few seconds, only the first time.')}</p>
        </div>
      )}
      {step === 'error' && <p className="kroo__error">{msg}</p>}
    </Modal>
  );
}

function VoiceSettings({ open, onClose, prefs, setPrefs, onRetrain }: { open: boolean; onClose: () => void; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; onRetrain: () => void }) {
  const has = !!loadModel();
  return (
    <Modal open={open} onClose={onClose} title={$t('Voice settings')}>
      <div className="col gap-12">
        <Field label={$t('«KROO» sensitivity')} hint={$t('Lower if it wakes up by itself; higher if it doesn’t hear you.')}>
          <Select
            value={prefs.sensitivity}
            onChange={(e) => setPrefs({ sensitivity: e.target.value as Sensitivity })}
            options={[
              { value: 'baja', label: $t('Low — fewer false alarms') },
              { value: 'normal', label: $t('Normal') },
              { value: 'alta', label: $t('High — hears you from further away') },
            ]}
          />
        </Field>
        <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
          <Button icon={<Mic />} onClick={onRetrain}>
            {has ? $t('Teach «KROO» again') : $t('Teach KROO your «KROO»')}
          </Button>
          {has && (
            <Button
              variant="danger-ghost"
              onClick={() => {
                saveModel(null);
                clearLocal();
                setPrefs({ handsFree: false });
                toast($t('Voice samples deleted'));
                onClose();
              }}
            >
              {$t('Delete my voice samples')}
            </Button>
          )}
        </div>
        <p className="subtle">{localReady() ? $t('Double check active: every «KROO» is confirmed on this device before KROO reacts.') : has ? $t('Only the first check is active.') : ''}</p>
      </div>
    </Modal>
  );
}

/* ═══════════════ page ═══════════════ */
export default function KrooPage() {
  const { user, status: syncStatus } = useSync();
  const st = useKroo((s) => s.status);
  const engineGate = useKroo((s) => s.gate);
  const gateMsg = useKroo((s) => s.gateMsg);
  const [params, setParams] = useSearchParams();
  const autoListen = params.get('listen') === '1';
  useEffect(() => {
    if (autoListen) setParams((p) => (p.delete('listen'), p), { replace: true });
  }, [autoListen, setParams]);
  const [auto] = useState(autoListen);

  let gate: React.ReactNode = null;
  if (!voiceSupported()) gate = <EmptyState icon={<Mic />} title={$t('Voice isn’t available in this browser')} text={$t('Open KROOPY in Safari, Chrome or Edge, up to date, to talk to KROO.')} />;
  else if (syncStatus === 'unconfigured')
    gate = <EmptyState icon={<Mic />} title={$t('KROOPY AI needs the KROOPY cloud')} text={$t('This copy of the app has no cloud, so the assistant can’t run here.')} />;
  else if (!user)
    gate = (
      <EmptyState
        icon={<Mic />}
        title={$t('Sign in to talk to KROO')}
        text={$t('KROO uses your KROOPY account: what you say goes to your own workspace and nobody else’s.')}
        actions={
          <Link to="/account" className="btn btn--primary">
            {$t('Sign in or create account')}
          </Link>
        }
      />
    );
  else if (st && !st.configured)
    gate = (
      <EmptyState
        icon={<Mic />}
        title={$t('KROOPY AI is almost ready')}
        text={$t('The assistant still needs to be connected to its AI provider (OpenAI). We’re doing that step together — once it’s connected, you can start talking here.')}
      />
    );
  else if (engineGate === 'unreachable') gate = <EmptyState icon={<Mic />} title={$t('KROOPY AI isn’t reachable')} text={gateMsg} />;

  return (
    <div className="page kroo-page">
      <PageHeader title="KROO" sub={$t('Talk to Kroo: log your workout, save ideas, plan your day — out loud.')} />
      {gate ?? <VoiceChat autoListen={auto} />}
      <KrooDesktop />
    </div>
  );
}
