// Temporizador de enfoque (pomodoro). Se comparte entre ventanas (principal e isla) a través del almacenamiento
// local; solo la ventana principal cierra las sesiones, para no contarlas dos veces.
import { useSyncExternalStore } from 'react';
import { actions, getData } from './store';
import { getKroopy, kroopyOn } from './kroopy';

export const ACTIVITY_ES: Record<string, string> = {
  planning: 'planificación',
  scripting: 'guion',
  recording: 'grabación',
  editing: 'edición',
  publishing: 'publicación',
  admin: 'gestión',
  learning: 'aprender',
};

/** Suma los minutos a «minutos creando» de KROOPY. Devuelve el texto para el aviso (o '' si no se apuntó). */
async function logToKroopy(minutes: number): Promise<string> {
  const s = getData().settings;
  if (minutes < 1 || s.focusActivity === 'off' || !kroopyOn() || !window.kroo?.kroopy) return '';
  const project = s.focusProject ? getKroopy().snap?.projects.find((p) => p.id === s.focusProject) : undefined;
  const r = await window.kroo.kroopy.op('time.log', {
    minutes,
    activity: s.focusActivity,
    projectId: project?.id,
    note: 'Sesión de enfoque en KROO',
  });
  if (!r.ok) return '';
  return `Apuntados ${minutes} min de ${ACTIVITY_ES[s.focusActivity] ?? s.focusActivity} en KROOPY${project ? ` («${project.title}»)` : ''}.`;
}

export type Phase = 'focus' | 'break' | 'long';

export interface FocusState {
  phase: Phase;
  running: boolean;
  /** milisegundos restantes (exacto cuando está en pausa) */
  remaining: number;
  /** total de la fase actual, en ms */
  total: number;
  endAt: number | null;
  /** pomodoros completados en este ciclo (cada 4 → descanso largo) */
  cycle: number;
}

const KEY = 'kroo.focus.v1';
const isIsland = () => typeof location !== 'undefined' && location.hash === '#island';

const minutesFor = (p: Phase) => {
  const s = getData().settings;
  return p === 'focus' ? s.focusMin : p === 'break' ? s.breakMin : s.longBreakMin;
};

function initial(phase: Phase, cycle: number): FocusState {
  const total = minutesFor(phase) * 60_000;
  return { phase, running: false, remaining: total, total, endAt: null, cycle };
}

function loadSaved(): FocusState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as FocusState | null;
    if (!s || typeof s.total !== 'number') return null;
    if (s.running && s.endAt) s.remaining = Math.max(0, s.endAt - Date.now());
    return s;
  } catch {
    return null;
  }
}

let st: FocusState = loadSaved() ?? initial('focus', 0);
const subs = new Set<() => void>();
let timer: number | null = null;

function set(next: FocusState, persist = true) {
  st = next;
  if (persist) {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch {
      /* sin espacio */
    }
  }
  subs.forEach((s) => s());
}

function tick() {
  if (!st.running || st.endAt === null) return;
  const remaining = Math.max(0, st.endAt - Date.now());
  if (remaining <= 0) {
    if (!isIsland()) complete();
    return;
  }
  set({ ...st, remaining }, false);
}

function ensureTimer() {
  if (timer === null) timer = window.setInterval(tick, 250);
}

if (typeof window !== 'undefined') {
  if (st.running) ensureTimer();
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const s = loadSaved();
    if (!s) return;
    set(s, false);
    if (s.running) ensureTimer();
  });
}

export function chime() {
  if (!getData().settings.sound) return;
  try {
    const ctx = new AudioContext();
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.55);
    });
    window.setTimeout(() => ctx.close(), 1500);
  } catch {
    /* sin audio */
  }
}

export function notify(title: string, body: string) {
  if (!getData().settings.notifications) return;
  if (window.kroo?.notify) window.kroo.notify(title, body);
  else if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
}

function complete() {
  chime();
  if (st.phase === 'focus') {
    const minutes = Math.round(st.total / 60_000);
    actions.logSession(minutes);
    const cycle = st.cycle + 1;
    const next: Phase = cycle % 4 === 0 ? 'long' : 'break';
    const body = next === 'long' ? 'Llevas 4 seguidas: toca un descanso largo.' : 'Buen trabajo. Toca un descanso corto.';
    void logToKroopy(minutes).then((k) => notify('¡Sesión de enfoque terminada! 🎉', k ? `${body} ${k}` : body));
    set(initial(next, cycle));
  } else {
    notify('Se acabó el descanso', 'Cuando quieras, empezamos otra sesión de enfoque.');
    set(initial('focus', st.cycle));
  }
}

export const focus = {
  start() {
    if (st.running) return;
    set({ ...st, running: true, endAt: Date.now() + st.remaining });
    ensureTimer();
  },
  pause() {
    if (!st.running || st.endAt === null) return;
    set({ ...st, running: false, remaining: Math.max(0, st.endAt - Date.now()), endAt: null });
  },
  reset() {
    set(initial(st.phase, st.cycle));
  },
  /** Pasa a la siguiente fase. Si cortas una sesión de enfoque con 5 min o más, ese tiempo también cuenta. */
  skip() {
    if (st.phase === 'focus' && !isIsland()) {
      const done = Math.floor((st.total - (st.running && st.endAt ? Math.max(0, st.endAt - Date.now()) : st.remaining)) / 60_000);
      if (done >= 5) {
        actions.logSession(done);
        void logToKroopy(done).then((k) => k && notify('Sesión cortada', k));
      }
    }
    set(initial(st.phase === 'focus' ? 'break' : 'focus', st.cycle));
  },
  setPhase(p: Phase) {
    set(initial(p, st.cycle));
  },
  /** Recalcula la duración si cambiaron los ajustes y el temporizador está parado y sin empezar. */
  refresh() {
    if (!st.running && st.remaining === st.total) set(initial(st.phase, st.cycle));
  },
  get() {
    return st;
  },
};

export function useFocus(): FocusState {
  return useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => st,
  );
}

export function fmt(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const phaseLabel: Record<Phase, string> = {
  focus: 'Enfoque',
  break: 'Descanso corto',
  long: 'Descanso largo',
};
