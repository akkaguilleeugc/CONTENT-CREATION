// La isla dinámica de KROO: una píldora negra arriba de la pantalla (o un notch pegado al borde) que cambia
// de forma con muelles físicos según lo que pasa. Un clic: hablar. Doble clic: abrir la interfaz completa.
// Clic derecho: menú. Y si entrenas tu voz, basta con decir «KROO».
import { AlertTriangle, ArrowUpRight, BellRing, Check, Clapperboard, CornerUpLeft, Dumbbell, SendHorizontal, Square, Timer, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ask, cancel, getAssistant, isRecording, listen, say, useAssistant, verifyWake, wakeHeard, wakeUtterance } from '../assistant';
import { briefingText } from '../briefing';
import { buildReview, reviewText } from '../review';
import { Wordmark } from '../components/Brand';
import { fmt, phaseLabel, useFocus } from '../focus';
import { emptyTally, GRACE_MS, matchDistraction, REPEAT_MS, SNOOZE_MS, tallyText, type GuardTally } from '../focusGuard';
import { useRest } from '../rest';
import { clock, recording, useRecording } from '../recording';
import { useMusic, useMusicVisible } from '../music';
import { MusicPeek, MusicPill, MusicPlayer, playerHeight } from '../island/MusicIsle';
import { SPRINGS, SpringGroup, type SpringConfig } from '../island/spring';
import { actions, getData, useData } from '../store';
import { onLevel, pushLevel, stopSpeaking, wakeChime } from '../voice';
import { loadModel, onModelChange, WakeListener } from '../wake/listener';
import type { WakeModel } from '../wake/engine';

export type IslandMode = 'compact' | 'peek' | 'activity' | 'listen' | 'think' | 'reply' | 'alert' | 'respond' | 'error' | 'opening' | 'music' | 'lyric' | 'mpeek' | 'player';

type Box = { w: number; h: number; r: number };
const SIZES: Record<'island' | 'notch', Record<IslandMode, Box>> = {
  island: {
    compact: { w: 138, h: 36, r: 18 },
    peek: { w: 262, h: 44, r: 22 },
    activity: { w: 252, h: 38, r: 19 },
    listen: { w: 400, h: 82, r: 34 },
    think: { w: 352, h: 60, r: 30 },
    reply: { w: 452, h: 120, r: 34 },
    alert: { w: 412, h: 84, r: 34 },
    respond: { w: 452, h: 176, r: 30 },
    error: { w: 412, h: 84, r: 30 },
    opening: { w: 600, h: 300, r: 42 },
    music: { w: 196, h: 36, r: 18 },
    lyric: { w: 392, h: 38, r: 19 },
    mpeek: { w: 392, h: 60, r: 30 },
    player: { w: 476, h: 280, r: 38 },
  },
  notch: {
    compact: { w: 196, h: 32, r: 14 },
    peek: { w: 286, h: 42, r: 18 },
    activity: { w: 272, h: 38, r: 18 },
    listen: { w: 412, h: 86, r: 30 },
    think: { w: 360, h: 62, r: 26 },
    reply: { w: 460, h: 124, r: 30 },
    alert: { w: 420, h: 88, r: 30 },
    respond: { w: 460, h: 180, r: 28 },
    error: { w: 420, h: 88, r: 28 },
    opening: { w: 600, h: 300, r: 38 },
    music: { w: 232, h: 32, r: 14 },
    lyric: { w: 408, h: 34, r: 16 },
    mpeek: { w: 404, h: 60, r: 24 },
    player: { w: 480, h: 284, r: 32 },
  },
};

function useWakeModel() {
  const [model, setModel] = useState<WakeModel | null>(() => loadModel());
  useEffect(() => onModelChange(() => setModel(loadModel())), []);
  return model;
}

/** La isla no pinta Markdown: quita los ** y `, y las listas pasan a «·» en una línea. */
function plainText(t: string): string {
  return t
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/\n\s*(?:[-*•]|\d+[.)])\s+/g, ' · ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export default function Island() {
  const a = useAssistant();
  const data = useData();
  const f = useFocus();
  const rs = useRest();
  const rec = useRecording();
  const music = useMusic();
  const musicOn = useMusicVisible(music);
  const s = data.settings;
  const style = s.islandStyle === 'notch' ? 'notch' : 'island';

  const [hover, setHover] = useState(false);
  // Avisos en cola (recordatorios de KROOPY, notificaciones de Windows…): se enseñan de uno en uno y nunca
  // interrumpen una conversación con KROO.
  const [alerts, setAlerts] = useState<IsleAlert[]>([]);
  const [alertTalking, setAlertTalking] = useState(false);
  const [hold, setHold] = useState(false);
  const [opening, setOpening] = useState(false);
  const [localError, setLocalError] = useState('');
  const [busy, setBusy] = useState(false);
  const [keyOk, setKeyOk] = useState(false);
  const [replyH, setReplyH] = useState(0);
  // Responder a una notificación: sugerencias, borrador y resultado.
  const [respond, setRespond] = useState<{ nid: string; app: string; text: string } | null>(null);
  const [sugs, setSugs] = useState<string[] | null>(null);
  const [draft, setDraft] = useState('');
  const [respondMsg, setRespondMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // El reproductor desplegado (carátula grande, letra en karaoke, barra y controles).
  const [player, setPlayer] = useState(false);

  const isle = useRef<HTMLDivElement>(null);
  const replyBody = useRef<HTMLDivElement>(null);
  const springs = useRef<SpringGroup<'w' | 'h' | 'r'> | null>(null);
  const clickTimer = useRef(0);
  const holdTimer = useRef(0);
  const listener = useRef<WakeListener | null>(null);
  const model = useWakeModel();

  // ---------- avisos ----------
  const head = alerts[0] ?? null;
  const idleNow = a.status === 'idle' || a.status === 'error';
  const alert = head && (alertTalking || (idleNow && !hold && !opening)) ? head : null;
  // Un aviso con la misma `key` sustituye al anterior (p. ej. «Guardando tu idea…» → «Idea guardada»).
  const pushAlert = (x: Omit<IsleAlert, 'id'>) =>
    setAlerts((q) => {
      const i = x.key ? q.findIndex((a) => a.key === x.key) : -1;
      if (i >= 0) return q.map((a, j) => (j === i ? { ...x, id: ++alertSeq } : a));
      return q.length >= 12 ? q : [...q, { ...x, id: ++alertSeq }];
    });
  const dropAlert = (id: number) => setAlerts((q) => q.filter((x) => x.id !== id));
  const spokenAlert = useRef(0);
  useEffect(() => {
    if (!alert?.speak || spokenAlert.current === alert.id) return;
    spokenAlert.current = alert.id;
    setAlertTalking(true);
    void say(alert.text).finally(() => setAlertTalking(false));
  }, [alert?.id]);
  // Se va sola (antes si no tiene voz); con el ratón encima espera.
  useEffect(() => {
    if (!alert || hover || alertTalking) return;
    const t = window.setTimeout(() => dropAlert(alert.id), alert.action ? (alert.speak ? 6000 : 14000) : alert.speak ? 2600 : alert.kind === 'notif' ? 6500 : 9000);
    return () => window.clearTimeout(t);
  }, [alert?.id, hover, alertTalking]);

  // Durante una sesión de enfoque o grabando, las notificaciones y los avisos esperan; al terminar, un resumen.
  const heldNotifs = useRef<KrooNotification[]>([]);
  const heldNudges = useRef<Omit<IsleAlert, 'id'>[]>([]);
  const focusOn = useRef(f.running);
  focusOn.current = f.running || rec.on;
  const recOn = useRef(rec.on);
  recOn.current = rec.on;
  const quiet = f.running || rec.on;
  // Al terminar de grabar: cuánto ha sido y, si era un proyecto, «¿a edición?» (una vez).
  const seenEnded = useRef(rec.ended?.id ?? 0);
  useEffect(() => {
    const e = rec.ended;
    if (!e || rec.on || e.id === seenEnded.current) return;
    seenEnded.current = e.id;
    const mins = e.minutes < 1 ? 'Menos de 1 minuto' : e.minutes === 1 ? '1 minuto' : `${e.minutes} minutos`;
    pushAlert({
      kind: 'nudge',
      kicker: 'Grabación terminada',
      text: `${mins} grabando${e.title ? ` «${e.title}»` : ''}.${e.projectId ? ' ¿Lo pasamos a edición?' : ''}`,
      key: 'rec-end',
      action: e.projectId ? { label: 'A edición', run: () => void recording.toEditing(e.projectId) } : undefined,
    });
  }, [rec.ended?.id, rec.on]);
  useEffect(() => {
    if (quiet) return;
    const nudges = heldNudges.current;
    heldNudges.current = [];
    if (heldNotifs.current.length) {
      const held = heldNotifs.current;
      heldNotifs.current = [];
      // Cuántas de cada app, las que más primero: «WhatsApp (4), Gmail (2) y Slack».
      const counts = new Map<string, number>();
      for (const n of held) counts.set(n.app, (counts.get(n.app) ?? 0) + 1);
      const top = [...counts.entries()].sort((x, y) => y[1] - x[1]);
      const parts = top.slice(0, 3).map(([app, n]) => (n > 1 ? `${app} (${n})` : app));
      const whileRec = !!rec.ended && Date.now() - rec.ended.id < 5000;
      pushAlert({
        kind: 'nudge',
        kicker: whileRec ? 'Mientras grababas' : 'Mientras te concentrabas',
        text: `Te ${held.length === 1 ? 'llegó 1 notificación' : `llegaron ${held.length} notificaciones`}: ${listEs(parts)}${top.length > 3 ? ' y más' : ''}.`,
        key: 'held-notifs',
        action:
          held.length > 1
            ? { label: 'Resúmemelas', run: () => void ask(`Resúmeme en dos o tres frases las ${held.length} notificaciones que me han llegado ${whileRec ? 'mientras grababa' : 'mientras me concentraba'}: lo importante primero y si algo necesita respuesta.`) }
            : undefined,
      });
    }
    // Los avisos guardados salen ahora (sin voz: ya pasó su momento). De los vídeos exportados, solo el último.
    const lastExport = nudges.filter((n) => n.key?.startsWith('export-')).pop();
    const rest = nudges.filter((n) => !n.key?.startsWith('export-')).slice(-3);
    for (const n of lastExport ? [...rest, lastExport] : rest) pushAlert({ ...n, speak: false });
  }, [quiet]);
  // Al empezar a grabar, los avisos que ya estaban en cola también esperan (si no, taparían el REC).
  useEffect(() => {
    if (!rec.on) return;
    setAlerts((q) => {
      const keep = q.filter((x) => x.key?.startsWith('rec'));
      heldNudges.current.push(...q.filter((x) => !x.key?.startsWith('rec')).map(({ id: _id, ...x }) => x));
      return keep;
    });
  }, [rec.on]);

  // ---------- enfoque: «¿vuelves a lo tuyo?» ----------
  // Solo en la fase de enfoque (no en descansos ni grabando) y si está activado en Enfoque.
  const guardOn = f.running && f.phase === 'focus' && s.focusGuard !== false && !rec.on;
  const fRef = useRef(f);
  fRef.current = f;
  const tally = useRef<GuardTally>(emptyTally());
  const guard = useRef({ name: null as string | null, since: 0, nudged: {} as Record<string, number>, snoozeUntil: 0, timer: 0 });
  useEffect(() => {
    window.kroo?.fg?.watch(guardOn);
    if (!guardOn) return;
    const g = guard.current;
    const close = () => {
      window.clearTimeout(g.timer);
      if (g.name) {
        const ms = Date.now() - g.since;
        if (ms >= GRACE_MS) {
          tally.current.ms += ms;
          tally.current.by[g.name] = (tally.current.by[g.name] ?? 0) + ms;
        }
      }
      g.name = null;
    };
    const off = window.kroo?.fg?.onChange((fg) => {
      const name = matchDistraction(fg);
      if (name === g.name) return;
      close();
      // Has vuelto a lo tuyo: el aviso sobra.
      if (!name) return setAlerts((q) => q.filter((x) => x.key !== 'distract'));
      g.name = name;
      g.since = Date.now();
      g.timer = window.setTimeout(() => {
        if (g.name !== name || Date.now() < g.snoozeUntil || Date.now() - (g.nudged[name] ?? 0) < REPEAT_MS) return;
        g.nudged[name] = Date.now();
        tally.current.count++;
        const left = Math.max(1, Math.round(fRef.current.remaining / 60_000));
        pushAlert({
          kind: 'nudge',
          kicker: `Enfoque · quedan ${left} min`,
          text: `Estás en ${name}. ¿Vuelves a lo tuyo?`,
          key: 'distract',
          action: { label: '5 min', run: () => (g.snoozeUntil = Date.now() + SNOOZE_MS) },
        });
      }, GRACE_MS);
    });
    return () => {
      off?.();
      close();
      window.kroo?.fg?.watch(false);
    };
  }, [guardOn]);
  // Al pasar del enfoque al descanso: cómo ha ido (solo si hubo avisos). Al reiniciar, se olvida.
  const prevPhase = useRef(f.phase);
  useEffect(() => {
    const was = prevPhase.current;
    prevPhase.current = f.phase;
    if (was === 'focus' && f.phase !== 'focus') {
      const t = tally.current;
      tally.current = emptyTally();
      guard.current.nudged = {};
      guard.current.snoozeUntil = 0;
      if (t.count) pushAlert({ kind: 'nudge', kicker: 'Sesión de enfoque', text: `${tallyText(t)}. La próxima, a por cero.`, key: 'distract-sum' });
    }
    if (!f.running && f.remaining === f.total && f.phase === 'focus') tally.current = emptyTally();
  }, [f.phase, f.running, f.remaining === f.total]);

  // ---------- qué mostrar ----------
  const lyricPill = music.prefs.lyricsIsland && music.lyrics.status === 'synced' && music.np?.status === 'playing';
  const lastAnswer = [...data.chat].reverse().find((m) => m.role === 'assistant');
  const mode: IslandMode = opening
    ? 'opening'
    : respond
      ? 'respond'
      : alert
      ? 'alert'
      : localError
        ? 'error'
        : a.status === 'listening'
          ? 'listen'
          : a.status === 'transcribing' || a.status === 'thinking'
            ? 'think'
            : a.status === 'answering' || a.status === 'speaking'
              ? 'reply'
              : a.status === 'error'
                ? 'error'
                : hold
                  ? 'reply'
                  : player && musicOn && !rec.on
                    ? 'player'
                    : hover && !rec.on
                      ? musicOn
                        ? 'mpeek'
                        : 'peek'
                      : rec.on || f.running || rs.running
                        ? 'activity'
                        : musicOn
                          ? lyricPill
                            ? 'lyric'
                            : 'music'
                          : 'compact';

  // Al terminar de hablar, la respuesta se queda unos segundos (más si tienes el ratón encima).
  const prevStatus = useRef(a.status);
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = a.status;
    if ((was === 'speaking' || was === 'answering') && a.status === 'idle') {
      setHold(true);
      window.clearTimeout(holdTimer.current);
      holdTimer.current = window.setTimeout(() => setHold(false), 6500);
    }
    if (a.status === 'listening' || a.status === 'thinking') setHold(false);
    if (a.status === 'error') {
      const t = window.setTimeout(() => getAssistant().status === 'error' && cancel(), 7000);
      return () => window.clearTimeout(t);
    }
  }, [a.status]);
  useEffect(() => {
    if (!localError) return;
    const t = window.setTimeout(() => setLocalError(''), 7000);
    return () => window.clearTimeout(t);
  }, [localError]);
  useEffect(() => {
    if (!hold) return;
    if (hover) window.clearTimeout(holdTimer.current);
    else {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = window.setTimeout(() => setHold(false), 3500);
    }
  }, [hover, hold]);

  // El reproductor se pliega solo al sacar el ratón un momento (o si deja de sonar).
  useEffect(() => {
    if (!player) return;
    if (!musicOn || rec.on) return setPlayer(false);
    if (hover) return;
    const t = window.setTimeout(() => setPlayer(false), 1800);
    return () => window.clearTimeout(t);
  }, [player, hover, musicOn, rec.on]);
  useEffect(() => {
    if (!player) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPlayer(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [player]);

  // ---------- forma (muelles) ----------
  useLayoutEffect(() => {
    document.documentElement.classList.add('is-island');
    document.documentElement.dataset.theme = 'dark';
    const el = isle.current!;
    const start = SIZES[style].compact;
    springs.current = new SpringGroup({ w: start.w * 0.6, h: start.h * 0.6, r: start.r }, (v) => {
      el.style.setProperty('--w', `${v.w.toFixed(2)}px`);
      el.style.setProperty('--h', `${v.h.toFixed(2)}px`);
      el.style.setProperty('--r', `${v.r.toFixed(2)}px`);
    });
    return () => springs.current?.stop();
  }, []);

  useLayoutEffect(() => {
    const target = { ...SIZES[style][mode] };
    if (mode === 'reply' && replyH) target.h = Math.max(96, Math.min(250, replyH));
    if (mode === 'respond' && replyH) target.h = Math.max(150, Math.min(300, replyH));
    if (mode === 'player') target.h = playerHeight(music, style === 'notch');
    const now = springs.current?.current;
    let cfg: SpringConfig = SPRINGS.shape;
    if (now) {
      const grow = target.w * target.h > now.w * now.h * 1.15;
      const shrink = target.w * target.h < now.w * now.h * 0.85;
      cfg = mode === 'opening' ? { stiffness: 260, damping: 22 } : grow ? SPRINGS.grow : shrink ? SPRINGS.shrink : SPRINGS.shape;
    }
    springs.current?.to(target, cfg);
  }, [mode, style, replyH, mode === 'player' && music.lyrics.status]);

  // Alto de la respuesta según su texto.
  useEffect(() => {
    const el = replyBody.current;
    if (!el) return setReplyH(0);
    const ro = new ResizeObserver(() => setReplyH(Math.ceil(el.scrollHeight) + 2));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  // Nivel de voz → variables CSS (sin re-renderizar React).
  useEffect(() => {
    let smooth = 0;
    const off = onLevel((l) => {
      smooth = smooth * 0.55 + l * 0.45;
      isle.current?.style.setProperty('--lvl', smooth.toFixed(3));
    });
    return () => {
      off();
    };
  }, []);

  // ---------- oído de «KROO» ----------
  useEffect(() => {
    const check = () => void window.kroo?.key.status().then((k) => setKeyOk(k.configured));
    check();
    const offKeys = window.kroo?.onKeysChanged(check);
    const offBusy = window.kroo?.island.onBusy(setBusy);
    return () => {
      offKeys?.();
      offBusy?.();
    };
  }, []);

  // Pausa temporal desde el menú («Pausar «KROO» 1 hora»): al acabar, vuelve sola.
  const [now, setNow] = useState(() => Date.now());
  const paused = s.wakePausedUntil > now;
  useEffect(() => {
    if (!paused) return;
    const t = window.setTimeout(() => setNow(Date.now()), Math.min(2_147_000_000, s.wakePausedUntil - Date.now() + 200));
    return () => window.clearTimeout(t);
  }, [paused, s.wakePausedUntil]);

  // Grabando, KROO suelta el micrófono del todo (ni «KROO» ni nada).
  const wakeOn = s.wakeWord && !!model && keyOk && !paused && !rec.on;
  const wakeState: 'on' | 'paused' | 'off' | 'none' = !model || !keyOk ? 'none' : !s.wakeWord ? 'off' : paused || rec.on ? 'paused' : 'on';
  useEffect(() => window.kroo?.wake.report(wakeState), [wakeState]);
  useEffect(
    () =>
      window.kroo?.wake.onSet((action) => {
        if (action === 'pause') actions.setSettings({ wakePausedUntil: Date.now() + 60 * 60_000 });
        if (action === 'off') actions.setSettings({ wakeWord: false, wakePausedUntil: 0 });
        if (action === 'on') actions.setSettings({ wakeWord: true, wakePausedUntil: 0 });
        setNow(Date.now());
      }),
    [],
  );

  useEffect(() => {
    if (!wakeOn || !model) return;
    const l = new WakeListener(
      { model, sensitivity: getData().settings.wakeSensitivity, verify: true },
      {
        // Parece «KROO»: se confirma en silencio. Si no lo era, no pasa nada visible.
        onCandidate: (wav) => {
          void verifyWake(wav).then((ok) => (ok ? l.confirm() : l.reject()));
        },
        onWake: (speaking) => {
          if (getData().settings.wakeChime && !speaking) wakeChime();
          wakeHeard();
        },
        onUtterance: (wav) => {
          pushLevel(0);
          void wakeUtterance(wav);
        },
        onLevel: (lv) => {
          if (l.capturing) pushLevel(lv);
        },
        onError: (m) => setLocalError(m),
      },
    );
    listener.current = l;
    void l.start();
    return () => {
      l.stop();
      listener.current = null;
    };
  }, [wakeOn, model]);
  useEffect(() => listener.current?.setOptions({ sensitivity: s.wakeSensitivity }), [s.wakeSensitivity]);
  useEffect(() => {
    if (listener.current) listener.current.paused = busy || a.status !== 'idle' || !!alert || !!respond;
  }, [busy, a.status, alert, respond, wakeOn]);

  // ---------- responder ----------
  const closeRespond = () => {
    setRespond(null);
    setRespondMsg(null);
    window.kroo?.island.focus(false);
  };
  const startRespond = (x: IsleAlert) => {
    if (!x.nid) return;
    stopSpeaking();
    dropAlert(x.id);
    setRespond({ nid: x.nid, app: x.app ?? 'Mensaje', text: x.text });
    setSugs(null);
    setDraft('');
    setRespondMsg(null);
    window.kroo?.island.focus(true);
    void window.kroo?.notifs.suggest(x.nid).then((r) => setSugs(r.ok ? r.replies : []));
  };
  const sendRespond = async (text: string) => {
    if (!respond || !text.trim()) return;
    const r = await window.kroo?.notifs.reply(respond.nid, text);
    setRespondMsg(r?.ok ? { ok: true, text: r.note ?? 'Copiada.' } : { ok: false, text: r?.error ?? 'No se pudo.' });
    window.kroo?.island.focus(false);
  };
  // Se cierra sola: 3 s después de copiarla, o al minuto sin tocarla.
  useEffect(() => {
    if (!respond) return;
    const t = window.setTimeout(closeRespond, respondMsg ? 3800 : 60_000);
    return () => window.clearTimeout(t);
  }, [respond, respondMsg, draft]);
  useEffect(() => {
    if (!respond) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRespond();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [respond]);

  // ---------- acciones ----------
  const toggleTalk = () => {
    const st = getAssistant().status;
    if (alert) {
      stopSpeaking();
      dropAlert(alert.id);
      if (alert.action?.run && alert.key === 'rec-ask') alert.action.run();
      // Clic en una notificación: abre la app de la que viene.
      if (alert.kind === 'notif' && alert.appId) void window.kroo?.notifs.open(alert.appId, alert.app ?? '');
      return;
    }
    if (listener.current?.capturing) {
      listener.current.abortCapture();
      return;
    }
    // Grabando, un clic no abre el micrófono: pregunta si has terminado.
    if (recOn.current) {
      pushAlert({ kind: 'nudge', kicker: 'Modo grabación', text: 'KROO está en silencio mientras grabas. ¿Has terminado?', key: 'rec-ask', action: { label: 'Terminar', run: () => void recording.stop() } });
      return;
    }
    setHold(false);
    if (isRecording()) void listen(); // termina de escuchar y envía
    else if (st === 'speaking') stopSpeaking();
    else if (st === 'idle' || st === 'error') void listen();
    else cancel();
  };
  const toggleRef = useRef(toggleTalk);
  toggleRef.current = toggleTalk;

  const openFull = () => {
    window.clearTimeout(clickTimer.current);
    setOpening(true);
    window.setTimeout(() => window.kroo?.island.open(), 170);
    window.setTimeout(() => setOpening(false), 620);
  };

  useEffect(() => {
    const offs = [
      window.kroo?.island.onSummon(() => toggleRef.current()),
      window.kroo?.island.onSay((m) => {
        const x = { kind: 'nudge' as const, text: m.text, kicker: m.kicker || 'Recordatorio', speak: m.speak, key: m.key };
        if (recOn.current) {
          heldNudges.current.push(x);
          return;
        }
        setHold(false);
        pushAlert(x);
      }),
      // Vídeo nuevo en la carpeta de exportados.
      window.kroo?.studio.onNew((f, notify) => {
        if (!notify) return;
        const x = { kind: 'nudge' as const, kicker: 'Vídeo exportado', text: `${f.name}: ¿preparo el copy y los subtítulos?`, key: `export-${f.id}`, action: { label: 'Preparar', page: 'content:export' } };
        if (recOn.current) heldNudges.current.push(x);
        else pushAlert(x);
      }),
      window.kroo?.notifs.onNew((list) => {
        if (focusOn.current) {
          heldNotifs.current.push(...list);
          return;
        }
        // Muchas a la vez: una sola tarjeta con el recuento.
        if (list.length > 2) {
          const apps = [...new Set(list.map((n) => n.app))];
          pushAlert({ kind: 'notif', app: apps.length === 1 ? apps[0] : 'Notificaciones', appId: apps.length === 1 ? list[0].appId : undefined, kicker: apps.length === 1 ? apps[0] : 'Notificaciones', text: `${list.length} nuevas${apps.length > 1 ? ` de ${listEs(apps.slice(0, 3))}` : ''}: ${list[0].title}${list[0].body ? ` · ${list[0].body}` : ''}` });
          return;
        }
        for (const n of list) pushAlert({ kind: 'notif', app: n.app, appId: n.appId, nid: n.id, kicker: n.app, text: n.body ? `${n.title}: ${n.body}` : n.title });
      }),
      // Revisión del domingo: la semana en dos frases y un botón para verla entera.
      window.kroo?.onReview(({ speak }) => {
        const text = reviewText(buildReview('this'));
        window.kroo?.notify('Tu revisión semanal', text, 'review:this');
        pushAlert({ kind: 'nudge', kicker: 'Revisión semanal', text, speak, key: 'review', action: { label: 'Ver', page: 'review:this' } });
      }),
      // Resumen del día: aparece como respuesta de KROO (y la dice si eliges «con voz»).
      window.kroo?.onBriefing(({ speak }) => {
        if (getAssistant().status !== 'idle' || recOn.current) return;
        const text = briefingText();
        actions.pushChat({ role: 'assistant', text });
        setHold(true);
        window.clearTimeout(holdTimer.current);
        if (speak) void say(text);
        else holdTimer.current = window.setTimeout(() => setHold(false), 14_000);
      }),
    ];
    return () => offs.forEach((o) => o?.());
  }, []);

  const enter = () => {
    setHover(true);
    window.kroo?.island.hover(true);
  };
  const leave = () => {
    if (dragging.current) return; // mientras la arrastras, la isla no suelta el ratón
    setHover(false);
    window.kroo?.island.hover(false);
  };

  // ---------- arrastrar ----------
  // Pulsa y mueve (más de 5 px) para llevar la isla a otro sitio; un clic normal sigue siendo «hablar».
  const dragging = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [lifted, setLifted] = useState(false);
  useEffect(() => window.kroo?.island.layout(style === 'notch'), [style]);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Botones y campos de la isla (responder, sugerencias…) no arrastran: tienen que recibir su clic.
    if ((e.target as HTMLElement).closest('button, input, textarea, select, a, .isle-nt') || respond) return;
    dragging.current = { x: e.screenX, y: e.screenY, on: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragging.current;
    if (!d) return;
    const dx = e.screenX - d.x;
    const dy = e.screenY - d.y;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 5) return;
      d.on = true;
      setLifted(true);
      window.clearTimeout(clickTimer.current);
      window.kroo?.island.drag('start');
    }
    window.kroo?.island.drag('move', dx, dy);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragging.current;
    dragging.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!d?.on) return;
    suppressClick.current = true;
    setLifted(false);
    window.kroo?.island.drag('end', e.screenX - d.x, e.screenY - d.y);
    // ¿Sigue el ratón encima después de soltar?
    const r = e.currentTarget.getBoundingClientRect();
    const over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!over) {
      setHover(false);
      window.kroo?.island.hover(false);
    }
  };

  // ---------- contenido ----------
  const progress = f.total ? 1 - f.remaining / f.total : 0;
  // Mientras llega la respuesta (y KROO ya empieza a decirla), se ve el texto en directo.
  const answer = plainText(a.live || (lastAnswer?.text ?? ''));

  return (
    <div className={`isle-stage isle-stage--${style}`}>
      <div
        ref={isle}
        className={`isle-wrap isle-wrap--${mode} ${a.status === 'speaking' ? 'is-speaking' : ''} ${lifted ? 'is-lifted' : ''} ${music.np?.status === 'playing' ? 'is-playing' : ''}`}
        style={{ '--mc': music.color } as CSSProperties}
      >
        <span className="isle__glow" aria-hidden />
        {style === 'notch' && <span className="isle__ears" aria-hidden />}
        <div
          className={`isle isle--${mode} ${wakeOn ? 'isle--wake' : ''}`}
          data-mode={mode}
          role="button"
          tabIndex={-1}
          aria-label="KROO. Clic para hablar, doble clic para abrir"
          onMouseEnter={enter}
          onMouseLeave={leave}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={(e) => {
            if (respond || (e.target as HTMLElement).closest('.isle-act, .isle-nt') || mode === 'player') return;
            if (suppressClick.current) {
              suppressClick.current = false;
              return;
            }
            if (e.detail > 1) return;
            window.clearTimeout(clickTimer.current);
            clickTimer.current = window.setTimeout(() => toggleRef.current(), 230);
          }}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('.isle-act, .isle-nt')) return;
            if (!lifted && !respond) openFull();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            window.kroo?.island.menu();
          }}
        >
        <div className="isle__body">
          <div className="isle__panel" key={mode} style={{ width: SIZES[style][mode].w, height: mode === 'reply' ? 'auto' : mode === 'player' ? playerHeight(music, style === 'notch') : SIZES[style][mode].h }}>
            {mode === 'compact' && (
              <div className="isle__row">
                <Orb />
                <span className="isle__fill" />
                {wakeOn && <span className="isle-ear" title="Esperando «KROO»" />}
              </div>
            )}

            {(mode === 'music' || mode === 'lyric') && music.np && <MusicPill m={music} lyric={mode === 'lyric'} />}

            {mode === 'mpeek' && music.np && <MusicPeek m={music} onExpand={() => setPlayer(true)} />}

            {mode === 'player' && music.np && <MusicPlayer m={music} onClose={() => setPlayer(false)} onOpenApp={() => window.kroo?.main.go('home:music')} />}

            {mode === 'peek' && (
              <div className="isle__row">
                <Orb />
                <Wordmark height={15} />
                <span className="isle__fill" />
                <span className="isle__hint">{rec.on ? `grabando ${clock(rec.elapsed)}` : rs.running ? `descanso ${fmt(rs.remaining)}` : f.running ? fmt(f.remaining) : wakeOn ? 'di «KROO»' : wakeState === 'paused' ? '«KROO» en pausa' : 'clic · hablar'}</span>
              </div>
            )}

            {mode === 'activity' && rec.on && (
              <div className="isle__row isle__row--rec">
                <span className="isle-rec" aria-hidden>
                  <i />
                </span>
                <span className="isle__label">{rec.title || 'Grabando'}</span>
                <span className="isle__fill" />
                <span className="isle__time">{clock(rec.elapsed)}</span>
                <button
                  className="isle-act isle-act--stop"
                  onClick={() => void recording.stop()}
                  title="Terminar la grabación"
                  aria-label="Terminar la grabación"
                >
                  <Square size={10} fill="currentColor" />
                </button>
              </div>
            )}

            {mode === 'activity' && !rec.on && rs.running && (
              <div className="isle__row isle__row--rest">
                <span className="isle-ring isle-ring--rest" style={{ '--p': rs.progress } as CSSProperties}>
                  <Dumbbell size={12} />
                </span>
                <span className="isle__label">{rs.exercise ? `Descanso · ${rs.exercise}` : 'Descanso'}</span>
                <span className="isle__fill" />
                <span className="isle__time">{fmt(rs.remaining)}</span>
              </div>
            )}

            {mode === 'activity' && !rec.on && !rs.running && (
              <div className="isle__row">
                <span className="isle-ring" style={{ '--p': progress } as CSSProperties}>
                  <Timer size={12} />
                </span>
                <span className="isle__label">{phaseLabel[f.phase]}</span>
                <span className="isle__fill" />
                <span className="isle__time">{fmt(f.remaining)}</span>
              </div>
            )}

            {mode === 'listen' && (
              <div className="isle__row isle__row--big">
                <Orb live />
                <div className="isle__text">
                  <b>{a.heard || (a.followUp ? '¿Algo más? Te escucho…' : `Te escucho${s.address ? `, ${s.address}` : ''}…`)}</b>
                  <small>{a.followUp ? 'Contesta sin decir «KROO», o no digas nada' : listener.current?.capturing ? 'Habla con normalidad' : 'Clic para enviar'}</small>
                </div>
                <Bars />
              </div>
            )}

            {mode === 'think' && (
              <div className="isle__row isle__row--mid">
                <Orb spin />
                <div className="isle__text">
                  <b className="isle-shimmer">{a.tool || (a.status === 'transcribing' ? 'Entendiendo…' : 'Pensando…')}</b>
                  {a.heard && <small>«{a.heard}»</small>}
                </div>
              </div>
            )}

            {mode === 'reply' && (
              <div className="isle__reply" ref={replyBody}>
                <div className="isle__reply-head">
                  <Orb small live={a.status === 'speaking'} />
                  <Wordmark height={12} />
                  <span className="isle__fill" />
                  {a.status === 'speaking' ? <Bars small /> : <span className="isle__hint">2× abrir</span>}
                </div>
                {a.heard && <p className="isle__heard">«{a.heard}»</p>}
                <p className="isle__answer">{answer || '…'}</p>
              </div>
            )}

            {mode === 'alert' && alert && (
              <div className="isle__row isle__row--big">
                {alert.kind === 'notif' ? (
                  <span className="isle-badge isle-app" style={{ '--hue': hueOf(alert.app ?? '') } as CSSProperties} aria-hidden>
                    {(alert.app ?? '?').trim().charAt(0).toUpperCase()}
                  </span>
                ) : (
                  <span className="isle-badge isle-badge--lime">{alert.kicker === 'Vídeo exportado' || alert.key?.startsWith('rec') ? <Clapperboard size={18} /> : <BellRing size={18} />}</span>
                )}
                <div className="isle__text">
                  <small className="isle__kicker">
                    {alert.kicker}
                    {alert.kind === 'notif' && <span className="isle__kicker-dim"> · ahora</span>}
                  </small>
                  <b className="isle__clamp">{alert.text}</b>
                </div>
                {alert.action && !alertTalking ? (
                  <button
                    className="isle-act"
                    onClick={() => {
                      if (alert.action!.run) alert.action!.run();
                      if (alert.action!.page) window.kroo?.main.go(alert.action!.page);
                      dropAlert(alert.id);
                    }}
                    title={alert.action.label}
                  >
                    {alert.action.run ? <Check size={14} /> : <ArrowUpRight size={14} />}
                    <span>{alert.action.label}</span>
                  </button>
                ) : null}
                {alert.kind === 'notif' && alert.nid && !alertTalking ? (
                  <button className="isle-act" onClick={() => startRespond(alert)} title="Responder">
                    <CornerUpLeft size={14} />
                    <span>Responder</span>
                  </button>
                ) : null}
                {alertTalking ? <Bars /> : alerts.length > 1 && <span className="isle-count">+{alerts.length - 1}</span>}
              </div>
            )}

            {mode === 'respond' && respond && (
              <div className="isle-respond" ref={replyBody}>
                <div className="isle-respond__head">
                  <span className="isle-badge isle-app isle-app--sm" style={{ '--hue': hueOf(respond.app) } as CSSProperties} aria-hidden>
                    {respond.app.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="isle__text">
                    <small className="isle__kicker">Responder · {respond.app}</small>
                    <b className="isle__clamp">{respond.text}</b>
                  </div>
                  <button className="isle-x" onClick={closeRespond} aria-label="Cerrar">
                    <X size={14} />
                  </button>
                </div>
                {respondMsg ? (
                  <p className={`isle-respond__done ${respondMsg.ok ? '' : 'is-error'}`}>
                    {respondMsg.ok ? <Check size={15} /> : <AlertTriangle size={15} />}
                    <span>{respondMsg.text}</span>
                  </p>
                ) : (
                  <>
                    <div className="isle-sugs">
                      {sugs === null ? (
                        <span className="isle-shimmer isle-sugs__wait">Pensando respuestas…</span>
                      ) : (
                        sugs.map((x) => (
                          <button key={x} className="isle-sug" onClick={() => void sendRespond(x)} title={x}>
                            {x}
                          </button>
                        ))
                      )}
                    </div>
                    <form
                      className="isle-input"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void sendRespond(draft);
                      }}
                    >
                      <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="O escribe tu respuesta…" maxLength={2000} aria-label="Tu respuesta" />
                      <button type="submit" disabled={!draft.trim()} aria-label="Copiar y abrir la app" title="Copiar y abrir">
                        <SendHorizontal size={15} />
                      </button>
                    </form>
                    <small className="isle-respond__hint">Se copia y se abre {respond.app}: pega con Ctrl+V y pulsa Enter.</small>
                  </>
                )}
              </div>
            )}

            {mode === 'error' && (
              <div className="isle__row isle__row--big">
                <span className="isle-badge isle-badge--pink">
                  <AlertTriangle size={17} />
                </span>
                <div className="isle__text">
                  <small className="isle__kicker isle__kicker--pink">Algo falló</small>
                  <b className="isle__clamp">{localError || a.error}</b>
                </div>
              </div>
            )}

            {mode === 'opening' && (
              <div className="isle__open">
                <Orb big />
                <Wordmark height={40} />
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

type IsleAlert = {
  id: number;
  kind: 'nudge' | 'notif';
  text: string;
  kicker: string;
  app?: string;
  appId?: string;
  nid?: string;
  speak?: boolean;
  key?: string;
  /** Botón que abre una sección de la ventana principal (p. ej. «Ver» la revisión semanal) o hace algo (`run`). */
  action?: { label: string; page?: string; run?: () => void };
};
let alertSeq = 0;
const listEs = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
/** Un color estable por app (para su inicial en la isla). */
const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/** El núcleo de KROO en miniatura: esfera con los colores de KROOPY que respira y reacciona a la voz. */
function Orb({ live, spin, small, big }: { live?: boolean; spin?: boolean; small?: boolean; big?: boolean }) {
  return <span className={`isle-orb ${live ? 'isle-orb--live' : ''} ${spin ? 'isle-orb--spin' : ''} ${small ? 'isle-orb--sm' : ''} ${big ? 'isle-orb--xl' : ''}`} aria-hidden />;
}

/** Barras de voz (se mueven con el nivel del audio). */
function Bars({ small }: { small?: boolean }) {
  return (
    <span className={`isle-bars ${small ? 'isle-bars--sm' : ''}`} aria-hidden>
      {[0.55, 0.85, 1, 0.75, 0.5].map((k, i) => (
        <i key={i} style={{ '--k': k, '--i': i } as CSSProperties} />
      ))}
    </span>
  );
}
