// Descanso entre series: cuenta atrás que se ve en la isla y en Entrenos. Al acabar, KROO te avisa con un
// sonido y de viva voz. Se comparte entre ventanas (principal e isla) por el almacenamiento local; solo la
// ventana principal da el aviso, para no oírlo dos veces.
import { useSyncExternalStore } from 'react';
import { say } from './assistant';
import { chime, notify } from './focus';
import { getData } from './store';

export interface RestState {
  /** Cuándo acaba (ms) o null si no hay descanso en marcha. */
  endAt: number | null;
  /** Duración total, en ms. */
  total: number;
  /** Ejercicio que estás haciendo (para el aviso). */
  exercise: string;
}

const KEY = 'kroo.rest.v1';
const isIsland = () => typeof location !== 'undefined' && location.hash === '#island';
const IDLE: RestState = { endAt: null, total: 0, exercise: '' };

function loadSaved(): RestState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RestState | null;
    if (!s || typeof s.total !== 'number') return IDLE;
    // Un descanso que acabó con KROO cerrado no se avisa al volver.
    if (s.endAt && s.endAt < Date.now() - 5000) return IDLE;
    return s;
  } catch {
    return IDLE;
  }
}

let st: RestState = loadSaved();
const subs = new Set<() => void>();
let timer: number | null = null;
let now = Date.now();

function set(next: RestState, persist = true) {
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
  now = Date.now();
  if (!st.endAt) {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
    return;
  }
  if (now >= st.endAt) {
    const ex = st.exercise;
    set(IDLE, !isIsland());
    if (!isIsland()) finished(ex);
    return;
  }
  subs.forEach((s) => s());
}

function ensureTimer() {
  if (timer === null) timer = window.setInterval(tick, 250);
}

if (typeof window !== 'undefined') {
  if (st.endAt) ensureTimer();
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    set(loadSaved(), false);
    if (st.endAt) ensureTimer();
  });
}

function finished(exercise: string) {
  chime();
  const line = exercise ? `Descanso terminado. Siguiente serie de ${exercise.toLowerCase()}.` : 'Descanso terminado. ¡A por la siguiente serie!';
  if (getData().settings.restVoice) void say(line);
  else notify('Descanso terminado', line);
}

export const rest = {
  /** Empieza (o reinicia) un descanso de `secs` segundos. */
  start(secs: number, exercise = '') {
    const s = Math.max(10, Math.min(900, Math.round(secs)));
    set({ endAt: Date.now() + s * 1000, total: s * 1000, exercise });
    now = Date.now();
    ensureTimer();
  },
  /** Suma (o resta) segundos al que está en marcha. */
  add(secs: number) {
    if (!st.endAt) return;
    const endAt = Math.max(Date.now() + 1000, st.endAt + secs * 1000);
    set({ ...st, endAt, total: Math.max(st.total, endAt - (st.endAt - st.total)) });
  },
  stop() {
    set(IDLE);
  },
  get() {
    return st;
  },
  remaining() {
    return st.endAt ? Math.max(0, st.endAt - Date.now()) : 0;
  },
};

export interface RestView extends RestState {
  running: boolean;
  remaining: number;
  /** 0–1 de lo que ya ha pasado. */
  progress: number;
}

let view: RestView = { ...IDLE, running: false, remaining: 0, progress: 0 };
function snapshot(): RestView {
  const remaining = st.endAt ? Math.max(0, st.endAt - now) : 0;
  const running = !!st.endAt && remaining > 0;
  const progress = running && st.total ? 1 - remaining / st.total : 0;
  if (view.endAt !== st.endAt || view.remaining !== remaining || view.exercise !== st.exercise || view.total !== st.total) view = { ...st, running, remaining, progress };
  return view;
}

export function useRest(): RestView {
  return useSyncExternalStore((s) => {
    subs.add(s);
    return () => subs.delete(s);
  }, snapshot);
}
