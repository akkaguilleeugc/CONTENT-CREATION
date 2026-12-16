/* KROO by voice — Kroo inside KROOPY, made for the phone. Tap and talk (or say «KROO» with hands-free on):
   Kroo answers out loud, sentence by sentence while it thinks, and does things at once — log a workout,
   water or weight, save ideas, create tasks, add events — each with an Undo. Conversations are saved with
   the rest of KROOPY AI's history. */
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls, type UIMessage } from 'ai';
import { AudioLines, CalendarClock, Check, Ear, MessageSquarePlus, Mic, Settings2, Square, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mascot, type MascotState } from '@/components/Mascot';
import { EmptyState, Modal } from '@/components/overlay';
import { Button, Field, PageHeader, Select, Switch } from '@/components/ui';
import { KrooDesktop } from '@/features/krooDesktop';
import { ActionCard, isAction, runActionUndoable, ToolChip, toolName, VOICE_AUTO, type ActionName, type ToolPart } from '@/features/aiActions';
import { matchWake } from '@/features/kroo/wake/engine';
import { Enroller, loadModel, saveModel, WakeListener } from '@/features/kroo/wake/listener';
import { clearLocal, closeLocal, learnLocal, localReady, trainLocal, verifyLocal, wavToF32, type Sensitivity } from '@/features/kroo/wake/local';
import { aiErrorText, aiStatus, aiToken, localNow, type AiStatus } from '@/lib/ai';
import { $t, LANG } from '@/lib/i18n';
import { chime, listenOnce, Speaker, takeSentences, transcribe, unlockAudio, voiceSupported } from '@/lib/kroo';
import { useMediaQuery } from '@/lib/hooks';
import { haptic } from '@/lib/pwa';
import { useSync } from '@/lib/sync';
import { toast } from '@/lib/ui';
import { cn } from '@/lib/utils';
import '@/styles/kroo.css';

type Phase = 'idle' | 'listening' | 'hearing' | 'transcribing' | 'thinking' | 'speaking';
interface Prefs {
  followUp: boolean;
  handsFree: boolean;
  sensitivity: Sensitivity;
}
const PREFS = 'kroopy:kroo-voice';
const readPrefs = (): Prefs => {
  try {
    return { followUp: true, handsFree: false, sensitivity: 'normal', ...(JSON.parse(localStorage.getItem(PREFS) || '{}') as Partial<Prefs>) };
  } catch {
    return { followUp: true, handsFree: false, sensitivity: 'normal' };
  }
};
const newId = () => crypto.randomUUID();
const textOf = (m: UIMessage) =>
  m.parts
    .filter((p) => p.type === 'text')
    .map((p) => (p as { text: string }).text)
    .join(' ')
    .trim();
const toolParts = (m: UIMessage) => m.parts.filter((p) => p.type.startsWith('tool-')) as unknown as ToolPart[];

/* ═══════════════ the conversation ═══════════════ */
function VoiceChat({
  id,
  prefs,
  setPrefs,
  voiceName,
  onNew,
  autoListen,
}: {
  id: string;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  voiceName: string;
  onNew: () => void;
  autoListen: boolean;
}) {
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/ai/chat',
        headers: () => ({ authorization: `Bearer ${aiToken() ?? ''}` }),
        body: () => ({ lang: LANG, mode: 'kroo', ...localNow() }),
      }),
    [],
  );
  const { messages, sendMessage, status, stop, error, clearError, addToolOutput } = useChat({ id, transport, sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls });
  const [phase, setPhaseState] = useState<Phase>('idle');
  const phaseRef = useRef<Phase>('idle');
  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const [err, setErr] = useState('');
  const [undos, setUndos] = useState<Record<string, { undo: () => void; undone: boolean }>>({});
  const [setupOpen, setSetupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const orbRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const setLevel = useCallback((l: number) => orbRef.current?.style.setProperty('--lvl', l.toFixed(3)), []);
  const busy = status === 'submitted' || status === 'streaming';
  const statusRef = useRef(status);
  statusRef.current = status;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  /* ── Kroo's voice ── */
  const turnEndRef = useRef<() => void>(() => undefined);
  const speaker = useMemo(
    () =>
      new Speaker({
        onStart: () => setPhase('speaking'),
        onIdle: () => turnEndRef.current(),
        onLevel: (l) => setLevel(l),
        onError: (e) => setErr(e.message),
      }),
    [setLevel],
  );
  useEffect(() => () => speaker.stop(), [speaker]);

  /* ── hands-free «KROO» ── */
  const wakeRef = useRef<WakeListener | null>(null);
  const [wakeVersion, setWakeVersion] = useState(0);
  const resumeWake = useCallback(() => {
    const w = wakeRef.current;
    if (w && document.visibilityState === 'visible') {
      void w.start();
      w.paused = false;
    }
  }, []);
  const suspendWake = () => wakeRef.current?.stop();

  /* ── one turn: listen → transcribe → ask ── */
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<AbortController | null>(null);
  const viaVoice = useRef(false);

  const ask = useCallback(
    (text: string) => {
      clearError();
      setErr('');
      viaVoice.current = true;
      setPhase('thinking');
      void sendMessage({ text });
    },
    [clearError, sendMessage],
  );

  const handleAudio = useCallback(
    async (audio: Blob, fromWake: boolean) => {
      setPhase('transcribing');
      try {
        let text = (await transcribe(audio)).trim();
        if (fromWake) {
          const m = matchWake(text);
          if (!m) {
            // It wasn't «KROO» after all: forget it quietly and learn from it.
            learnLocal('neg');
            setPhase('idle');
            resumeWake();
            return;
          }
          learnLocal('pos');
          text = m.rest;
          if (!text) return void listen(true);
        }
        if (!text) {
          setErr($t('I didn’t catch that. Try again a little closer to the phone.'));
          setPhase('idle');
          resumeWake();
          return;
        }
        ask(text);
      } catch (e) {
        setErr(aiErrorText(e as Error));
        setPhase('idle');
        resumeWake();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ask, resumeWake],
  );

  const listen = useCallback(
    async (followUp = false) => {
      speaker.stop();
      abortRef.current?.abort();
      const ac = new AbortController();
      const end = new AbortController();
      abortRef.current = ac;
      endRef.current = end;
      setErr('');
      suspendWake();
      setPhase('listening');
      haptic(10);
      try {
        const phrase = await listenOnce({ waitMs: followUp ? 6000 : 9000, onLevel: setLevel, onSpeech: () => setPhase('hearing'), signal: ac.signal, end: end.signal });
        if (ac.signal.aborted) return;
        if (!phrase) {
          setPhase('idle');
          resumeWake();
          return;
        }
        await handleAudio(phrase.audio, false);
      } catch (e) {
        const name = (e as Error).name;
        setErr(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? $t('KROO can’t use the microphone. Allow it for this site in your browser settings.')
            : $t('The microphone isn’t available right now.'),
        );
        setPhase('idle');
      }
    },
    [speaker, setLevel, handleAudio, resumeWake],
  );

  /** The answer is complete and spoken: listen again (conversation mode) or rest. */
  turnEndRef.current = () => {
    if (statusRef.current === 'submitted' || statusRef.current === 'streaming' || speaker.busy) return;
    if (phaseRef.current !== 'thinking' && phaseRef.current !== 'speaking') return;
    const last = messagesRef.current[messagesRef.current.length - 1];
    const waitingCard = !!last && last.role === 'assistant' && toolParts(last).some((p) => isAction(toolName(p)) && p.state === 'input-available');
    const unhandled = !!last && last.role === 'assistant' && toolParts(last).some((p) => isAction(toolName(p)) && p.state === 'input-available' && VOICE_AUTO.includes(toolName(p) as ActionName));
    if (unhandled) return; // the action runs, then the answer continues
    setLevel(0);
    if (!waitingCard && prefsRef.current.followUp && viaVoice.current && statusRef.current !== 'error') {
      viaVoice.current = false;
      void listen(true);
    } else {
      setPhase('idle');
      resumeWake();
    }
  };
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  /* Speak each finished sentence as soon as it is written. */
  const spoken = useRef({ id: '', len: 0, buf: '' });
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    const sp = spoken.current;
    if (sp.id !== last.id) spoken.current = { id: last.id, len: 0, buf: '' };
    const s = spoken.current;
    const text = textOf(last);
    if (text.length > s.len) {
      s.buf += text.slice(s.len);
      s.len = text.length;
    }
    const final = status === 'ready' || status === 'error';
    const { sentences, rest } = takeSentences(s.buf, final);
    s.buf = rest;
    for (const t of sentences) speaker.say(t);
    if (final) setTimeout(() => turnEndRef.current(), 0);
  }, [messages, status, speaker]);

  /* Actions happen at once in voice mode (each with Undo); create_video still asks on screen. */
  const handled = useRef(new Set<string>());
  useEffect(() => {
    if (status === 'submitted' || status === 'streaming') return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'assistant') return;
    for (const p of toolParts(last)) {
      const name = toolName(p);
      if (!isAction(name) || p.state !== 'input-available' || handled.current.has(p.toolCallId) || !VOICE_AUTO.includes(name)) continue;
      handled.current.add(p.toolCallId);
      let output: Record<string, unknown>;
      try {
        const r = runActionUndoable(name, p.input ?? {});
        output = r.output as Record<string, unknown>;
        setUndos((u) => ({ ...u, [p.toolCallId]: { undo: r.undo, undone: false } }));
        haptic(15);
      } catch (e) {
        output = { done: false, error: (e as Error).message };
      }
      void addToolOutput({ tool: name as never, toolCallId: p.toolCallId, output: output as never });
    }
  }, [messages, status, addToolOutput]);

  useEffect(() => {
    if (error) {
      setErr(aiErrorText(error));
      if (!speaker.busy) {
        setPhase('idle');
        resumeWake();
      }
    }
  }, [error, speaker, resumeWake]);

  // Keep the newest exchange in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, phase]);

  /* hands-free listener lifecycle */
  useEffect(() => {
    if (!prefs.handsFree) return;
    const model = loadModel();
    if (!model) return;
    const w = new WakeListener(
      { model, sensitivity: prefs.sensitivity, verify: true },
      {
        onCandidate: (wav) => {
          verifyLocal(wavToF32(wav), prefs.sensitivity)
            .then((r) => (r.match ? w.confirm() : w.reject()))
            .catch(() => w.confirm());
        },
        onWake: (speaking) => {
          speaker.stop();
          chime();
          haptic(20);
          setErr('');
          setPhase(speaking ? 'hearing' : 'listening');
        },
        onLevel: (l) => {
          if (phaseRef.current === 'listening' || phaseRef.current === 'hearing') setLevel(l);
        },
        onUtterance: (wav) => {
          if (!wav) return void setPhase('idle');
          w.paused = true;
          void handleAudio(new Blob([wav], { type: 'audio/wav' }), true);
        },
        onError: (m) => setErr(m),
      },
    );
    wakeRef.current = w;
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        if (phaseRef.current === 'idle') void w.start();
      } else w.stop();
    };
    if (phaseRef.current === 'idle') void w.start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      w.stop();
      wakeRef.current = null;
    };
  }, [prefs.handsFree, prefs.sensitivity, wakeVersion, speaker, setLevel, handleAudio]);
  useEffect(() => {
    if (!prefs.handsFree) closeLocal();
  }, [prefs.handsFree]);

  /* The screen stays on while KROO is listening for you. */
  useEffect(() => {
    if (!(prefs.handsFree || phase !== 'idle') || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const get = () =>
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (cancelled) void l.release();
          else lock = l;
        })
        .catch(() => undefined);
    void get();
    const onVis = () => document.visibilityState === 'visible' && !lock && void get();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => undefined);
    };
  }, [prefs.handsFree, phase]);

  // Opened from the + menu or a home-screen shortcut: start listening straight away.
  const started = useRef(false);
  useEffect(() => {
    if (autoListen && !started.current && voiceSupported()) {
      started.current = true;
      unlockAudio();
      void listen(false);
    }
  }, [autoListen, listen]);

  /* the big button */
  const tap = () => {
    unlockAudio();
    const p = phaseRef.current;
    if (p === 'idle') return void listen(false);
    if (p === 'listening' || p === 'hearing') {
      if (wakeRef.current?.capturing) {
        wakeRef.current.abortCapture();
        setPhase('idle');
        return;
      }
      return endRef.current?.abort();
    }
    if (p === 'speaking') return void listen(false); // interrupt and talk
    // transcribing / thinking: cancel
    abortRef.current?.abort();
    void stop();
    speaker.stop();
    setPhase('idle');
    resumeWake();
  };

  const toggleHandsFree = (on: boolean) => {
    if (!on) return setPrefs({ handsFree: false });
    unlockAudio();
    if (!loadModel()) return setSetupOpen(true);
    setPrefs({ handsFree: true });
  };

  const lastTool = messages[messages.length - 1];
  const looking = busy && !!lastTool && lastTool.role === 'assistant' && toolParts(lastTool).some((p) => !isAction(toolName(p)) && p.state !== 'output-available');
  const mood: MascotState =
    phase === 'listening' || phase === 'hearing'
      ? 'listening'
      : phase === 'transcribing'
        ? 'thinking'
        : phase === 'thinking'
          ? looking
            ? 'searching'
            : 'thinking'
          : phase === 'speaking'
            ? 'streaming'
            : err
              ? 'confused'
              : 'idle';
  const label =
    phase === 'listening'
      ? $t('Listening…')
      : phase === 'hearing'
        ? $t('I’m listening — tap when you finish')
        : phase === 'transcribing'
          ? $t('Got it…')
          : phase === 'thinking'
            ? looking
              ? $t('Looking at your KROOPY…')
              : $t('Thinking…')
            : phase === 'speaking'
              ? $t('Tap to interrupt')
              : prefs.handsFree
                ? $t('Say «KROO» or tap to talk')
                : $t('Tap to talk');

  const shown = messages.slice(-8);
  const phone = useMediaQuery('(max-width: 767px)');
  const short = useMediaQuery('(max-width: 767px) and (max-height: 720px)');
  const chatting = shown.length > 0;
  const orbSize = phone ? (chatting ? 64 : short ? 84 : 120) : chatting ? 120 : 150;

  return (
    <div className={cn('kroo', `kroo--${phase}`, chatting && 'kroo--chat')}>
      <div className="kroo__top">
        <span className="kroo__voice">
          <AudioLines /> {voiceName}
        </span>
        <div className="row gap-8">
          <Button size="sm" variant="ghost" icon={<Settings2 />} onClick={() => setSettingsOpen(true)} aria-label={$t('Voice settings')} />
          <Button size="sm" variant="ghost" icon={<MessageSquarePlus />} onClick={onNew} disabled={!messages.length} aria-label={$t('New conversation')} />
        </div>
      </div>

      <div className="kroo__stage">
        <div className="kroo__orb" ref={orbRef}>
          <span className="kroo__ring kroo__ring--a" aria-hidden />
          <span className="kroo__ring kroo__ring--b" aria-hidden />
          <Mascot state={mood} size={orbSize} label={$t('Talk to KROO')} onClick={tap} />
        </div>
        <p className="kroo__status" role="status" aria-live="polite">
          {label}
        </p>
        {!shown.length && (
          <button type="button" className="kroo__plan" onClick={() => ask($t('Organise my day'))} disabled={phase !== 'idle'} title={$t('Kroo plans your day from now: your tasks, calendar and gym.')}>
            <CalendarClock aria-hidden /> {$t('Organise my day')}
          </button>
        )}
      </div>

      <div className="kroo__log" ref={listRef}>
        {!shown.length && (
          <div className="kroo__hints">
            <p className="subtle">{$t('Try saying:')}</p>
            {[$t('«I did 3 sets of 8 bench press at 60 kilos»'), $t('«I just drank half a litre of water»'), $t('«What do I have tomorrow?»'), $t('«Save an idea: a day in my life as a creator»')].map(
              (h) => (
                <span key={h} className="kroo__hint">
                  {h}
                </span>
              ),
            )}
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
                if (!VOICE_AUTO.includes(name))
                  return <ActionCard key={tp.toolCallId} part={tp} onAnswer={(output) => void addToolOutput({ tool: name as never, toolCallId: tp.toolCallId, output: output as never })} />;
                return <DoneChip key={tp.toolCallId} part={tp} u={undos[tp.toolCallId]} onUndo={() => setUndos((x) => ({ ...x, [tp.toolCallId]: { ...x[tp.toolCallId]!, undone: true } }))} />;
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
          onClick={tap}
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
        {prefs.handsFree && <p className="kroo__note subtle">{$t('Keep KROOPY open with the screen on: phones don’t let web pages listen in the background.')}</p>}
      </div>

      <WakeSetup
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        onDone={() => {
          setSetupOpen(false);
          setWakeVersion((v) => v + 1);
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
    </div>
  );
}

/** An action KROO already did, with Undo. */
function DoneChip({ part, u, onUndo }: { part: ToolPart; u?: { undo: () => void; undone: boolean }; onUndo: () => void }) {
  const out = part.output ?? {};
  const failed = part.state === 'output-error' || out.done === false;
  const name = toolName(part) as ActionName;
  const where = name === 'log_workout' ? '/gym' : name === 'log_body' ? '/gym?tab=body' : name === 'save_ideas' ? '/ideas' : name === 'create_tasks' ? '/tasks' : '/calendar';
  const what =
    name === 'log_workout'
      ? $t('Logged in Gym')
      : name === 'log_body'
        ? $t('Saved in Gym → Body')
        : name === 'save_ideas'
          ? $t('Saved in My Ideas')
          : name === 'create_tasks'
            ? $t('Added to Tasks')
            : $t('Added to your calendar');
  if (part.state === 'input-streaming' || part.state === 'input-available') return <div className="ai-chip ai-chip--running">{$t('Doing it…')}</div>;
  if (failed) return <div className="ai-chip ai-chip--muted">{$t('Couldn’t do it: {e}', { e: String(out.error ?? '') })}</div>;
  return (
    <div className={cn('kroo__done', u?.undone && 'kroo__done--undone')}>
      <Check />
      <span>{u?.undone ? $t('Undone') : what}</span>
      {!u?.undone && (
        <Link to={where} className="kroo__done-link">
          {$t('Open')}
        </Link>
      )}
      {u && !u.undone && (
        <button
          type="button"
          className="kroo__undo"
          onClick={() => {
            u.undo();
            onUndo();
            haptic(10);
          }}
        >
          <Undo2 /> {$t('Undo')}
        </button>
      )}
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
  const [st, setSt] = useState<AiStatus | null>(null);
  const [stErr, setStErr] = useState('');
  const [prefs, setPrefsState] = useState<Prefs>(readPrefs);
  const [conv, setConv] = useState(newId);
  const [params, setParams] = useSearchParams();
  const autoListen = params.get('listen') === '1';
  useEffect(() => {
    if (autoListen) setParams((p) => (p.delete('listen'), p), { replace: true });
  }, [autoListen, setParams]);
  const [auto] = useState(autoListen);
  const setPrefs = (p: Partial<Prefs>) =>
    setPrefsState((cur) => {
      const next = { ...cur, ...p };
      try {
        localStorage.setItem(PREFS, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  useEffect(() => {
    if (user && aiToken())
      aiStatus()
        .then(setSt)
        .catch((e: Error) => setStErr(e.message));
  }, [user]);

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
  else if (stErr && !st) gate = <EmptyState icon={<Mic />} title={$t('KROOPY AI isn’t reachable')} text={stErr} />;

  return (
    <div className="page kroo-page">
      <PageHeader title="KROO" sub={$t('Talk to Kroo: log your workout, save ideas, plan your day — out loud.')} />
      {gate ?? (
        <VoiceChat key={conv} id={conv} prefs={prefs} setPrefs={setPrefs} voiceName={st?.voice === 'elevenlabs' ? 'ElevenLabs' : 'OpenAI'} onNew={() => setConv(newId())} autoListen={auto && !!st} />
      )}
      <KrooDesktop />
    </div>
  );
}
