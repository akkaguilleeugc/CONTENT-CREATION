/* KROO's engine, shared by the /kroo page and the island on every page: one conversation, one voice,
   one hands-free «KROO» listener. Mounted once in the Shell (loaded after the app, for signed-in people);
   the UI reads it from `useKroo` (./state).
   • Talk: tap (or Alt+K, or say «KROO» with hands-free on) → listen → transcribe → routine or AI → speak.
   • Routines («recording mode») are recognised here, on the device, before anything goes to the AI. */
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls } from 'ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAction, runActionUndoable, toolName, VOICE_AUTO, type ActionName } from '@/features/aiActions';
import { matchWake } from '@/features/kroo/wake/engine';
import { loadModel, WakeListener } from '@/features/kroo/wake/listener';
import { closeLocal, learnLocal, verifyLocal, wavToF32 } from '@/features/kroo/wake/local';
import { aiErrorText, aiStatus, aiToken, localNow } from '@/lib/ai';
import { $t, LANG } from '@/lib/i18n';
import { chime, listenOnce, Speaker, takeSentences, transcribe, unlockAudio, voiceSupported } from '@/lib/kroo';
import { haptic } from '@/lib/pwa';
import { useSync } from '@/lib/sync';
import { isTypingTarget } from '@/lib/utils';
import { activateMode, endMode } from '@/lib/modes';
import { matchModeCommand, matchRoutine, runRoutine } from './routines';
import { newId, NOOPS, setLevel, showNotice, textOf, toolParts, useKroo, type Gate, type Phase } from './state';

/* ═══════════════ mounted once, in the Shell ═══════════════ */
export function KrooEngine() {
  const { user, status: syncStatus } = useSync();
  const st = useKroo((s) => s.status);
  const conv = useKroo((s) => s.conv);
  const [stErr, setStErr] = useState('');

  useEffect(() => {
    useKroo.setState({ status: null });
    setStErr('');
    if (!user || !aiToken()) return;
    let off = false;
    aiStatus()
      .then((x) => !off && useKroo.setState({ status: x }))
      .catch((e: Error) => !off && setStErr(e.message));
    return () => {
      off = true;
    };
  }, [user]);

  const gate: Gate = !voiceSupported() ? 'unsupported' : syncStatus === 'unconfigured' ? 'unconfigured' : !user ? 'signin' : st && !st.configured ? 'noai' : !st && stErr ? 'unreachable' : null;
  useEffect(() => {
    useKroo.setState({ gate, gateMsg: gate === 'unreachable' ? stErr : '' });
  }, [gate, stErr]);

  return gate === null ? <EngineCore key={conv} id={conv} /> : null;
}

function EngineCore({ id }: { id: string }) {
  const navigate = useNavigate();
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/ai/chat',
        headers: () => ({ authorization: `Bearer ${aiToken() ?? ''}` }),
        body: () => ({ lang: LANG, mode: 'kroo', ...localNow() }),
      }),
    [],
  );
  const { messages, sendMessage, setMessages, status, stop, error, clearError, addToolOutput } = useChat({ id, transport, sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls });
  const phaseRef = useRef<Phase>('idle');
  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    useKroo.setState({ phase: p, activity: Date.now() });
  };
  const setErr = (e: string) => useKroo.setState({ err: e, ...(e ? { activity: Date.now() } : {}) });
  const statusRef = useRef(status);
  statusRef.current = status;
  const prefs = useKroo((s) => s.prefs);
  const wakeVersion = useKroo((s) => s.wakeVersion);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  /* publish what the UI shows */
  useEffect(() => {
    const busy = status === 'submitted' || status === 'streaming';
    const last = messages[messages.length - 1];
    const looking = busy && !!last && last.role === 'assistant' && toolParts(last).some((p) => !isAction(toolName(p)) && p.state !== 'output-available');
    useKroo.setState({ messages, busy, looking, activity: Date.now() });
  }, [messages, status]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => () => speaker.stop(), [speaker]);

  /* ── hands-free «KROO» ── */
  const wakeRef = useRef<WakeListener | null>(null);
  const resumeWake = useCallback(() => {
    const w = wakeRef.current;
    if (w && document.visibilityState === 'visible') {
      void w.start();
      w.paused = false;
    }
  }, []);
  const suspendWake = () => wakeRef.current?.stop();

  /* ── one turn: listen → transcribe → routine or AI ── */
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clearError, sendMessage],
  );

  /** A routine (or a music mode: «study mode») runs here, at once; its answer joins the conversation and is spoken. */
  const routine = useCallback(
    (text: string): boolean => {
      const r = matchRoutine(text);
      const mc = r ? null : matchModeCommand(text);
      if (!r && !mc) return false;
      let reply: string;
      let title: string;
      let links: string[] = [];
      let thenAsk: string | undefined;
      if (r) {
        const res = runRoutine(r, { navigate: (to) => navigate(to) });
        ({ reply, links, thenAsk } = res);
        title = r.name;
      } else {
        const res = mc!.kind === 'start' ? activateMode(mc!.mode.id, 'kroo', { minutes: mc!.minutes }) : endMode(mc!.mode?.id);
        if (res.open) navigate(res.open);
        reply = res.reply;
        title = res.details ? res.title : $t('Music');
      }
      viaVoice.current = false;
      setPhase('thinking');
      setMessages((ms) => [
        ...ms,
        { id: newId(), role: 'user', parts: [{ type: 'text', text }] },
        { id: newId(), role: 'assistant', parts: [{ type: 'text', text: reply }], metadata: { routine: title } },
      ]);
      if (links.length) showNotice({ id: newId(), kind: 'links', title, text: $t('Your browser only opens websites after a tap:'), links: links.map((h) => ({ href: h, label: h.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') })) });
      haptic(15);
      if (thenAsk) setTimeout(() => ask(thenAsk!), 50);
      return true;
    },
    [ask, navigate, setMessages],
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
          if (!text) return void listenRef.current(true);
        }
        if (!text) {
          setErr($t('I didn’t catch that. Try again a little closer to the phone.'));
          setPhase('idle');
          resumeWake();
          return;
        }
        if (routine(text)) return;
        ask(text);
      } catch (e) {
        setErr(aiErrorText(e as Error));
        setPhase('idle');
        resumeWake();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ask, routine, resumeWake],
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
        setErr(name === 'NotAllowedError' || name === 'SecurityError' ? $t('KROO can’t use the microphone. Allow it for this site in your browser settings.') : $t('The microphone isn’t available right now.'));
        setPhase('idle');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [speaker, handleAudio, resumeWake],
  );
  const listenRef = useRef(listen);
  listenRef.current = listen;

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
        useKroo.setState((s) => ({ undos: { ...s.undos, [p.toolCallId]: { undo: r.undo, undone: false } } }));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, speaker, resumeWake]);

  /* hands-free listener: on every page while KROOPY is visible */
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.handsFree, prefs.sensitivity, wakeVersion, speaker, handleAudio]);
  useEffect(() => {
    if (!prefs.handsFree) closeLocal();
  }, [prefs.handsFree]);

  /* The screen stays on while KROO is listening for you. */
  const phase = useKroo((s) => s.phase);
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

  /* the big button (and the island, and Alt+K) */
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
  /** Say something without asking the AI (the morning summary, «Your week»). */
  const speak = (text: string) => {
    unlockAudio();
    viaVoice.current = false;
    const { sentences } = takeSentences(text, true);
    if (!sentences.length) return;
    suspendWake();
    setPhase('speaking');
    for (const t of sentences) speaker.say(t);
  };
  const stopTalking = () => {
    speaker.stop();
    if (phaseRef.current === 'speaking') {
      setPhase('idle');
      resumeWake();
    }
  };

  /* expose the actions (through a ref, so they always see the latest state) */
  const api = useRef({ tap, listen, ask, speak, stopTalking, addToolOutput });
  api.current = { tap, listen, ask, speak, stopTalking, addToolOutput };
  useEffect(() => {
    useKroo.setState({
      live: true,
      tap: () => api.current.tap(),
      listen: (f?: boolean) => void api.current.listen(f),
      ask: (t: string) => api.current.ask(t),
      speak: (t: string) => api.current.speak(t),
      stopTalking: () => api.current.stopTalking(),
      answer: (toolCallId, name, output) => void api.current.addToolOutput({ tool: name as never, toolCallId, output: output as never }),
    });
    return () => useKroo.setState({ live: false, phase: 'idle', messages: [], busy: false, looking: false, ...NOOPS });
  }, []);

  /* Alt+K: talk to KROO from anywhere in the app (while the tab is in front) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyK' || e.repeat) return;
      if (isTypingTarget(e.target) && phaseRef.current === 'idle') return;
      e.preventDefault();
      api.current.tap();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return null;
}
