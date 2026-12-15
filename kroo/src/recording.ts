// Modo grabación: mientras grabas, KROO se calla (no habla, no escucha «KROO» y suelta el micrófono) y guarda las
// notificaciones y los avisos para el final. La isla enseña «REC» con el tiempo. Al terminar, apunta los minutos
// grabando en KROOPY y te ofrece pasar el vídeo a edición. Se comparte entre ventanas por el almacenamiento local.
import { useSyncExternalStore } from 'react';

export interface RecEnded {
  id: number;
  minutes: number;
  projectId: string;
  title: string;
}
export interface RecState {
  /** Cuándo empezó (ms) o null si no estás grabando. */
  startAt: number | null;
  projectId: string;
  title: string;
  /** La última grabación terminada (para que la isla pregunte «¿a edición?» una sola vez). */
  ended: RecEnded | null;
}

const KEY = 'kroo.rec.v1';
const IDLE: RecState = { startAt: null, projectId: '', title: '', ended: null };
const MAX_HOURS = 8;

function loadSaved(): RecState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RecState | null;
    if (!s || typeof s !== 'object') return IDLE;
    // Una grabación «olvidada» (KROO cerrado más de 8 h) no se queda puesta para siempre.
    if (s.startAt && Date.now() - s.startAt > MAX_HOURS * 3600_000) return { ...IDLE, ended: s.ended ?? null };
    return { ...IDLE, ...s };
  } catch {
    return IDLE;
  }
}

let st: RecState = typeof localStorage !== 'undefined' ? loadSaved() : IDLE;
const subs = new Set<() => void>();
let timer: number | null = null;
let now = Date.now();

function set(next: RecState, persist = true) {
  st = next;
  if (persist) {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch {
      /* sin espacio */
    }
  }
  ensureTimer();
  subs.forEach((s) => s());
}

function ensureTimer() {
  if (st.startAt && timer === null)
    timer = window.setInterval(() => {
      now = Date.now();
      if (!st.startAt && timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
      subs.forEach((s) => s());
    }, 1000);
}

if (typeof window !== 'undefined') {
  ensureTimer();
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) set(loadSaved(), false);
  });
}

const op = (name: string, args: Record<string, unknown>) => window.kroo?.kroopy.op(name, args) ?? Promise.resolve({ ok: false });
const EARLY = ['idea', 'planning', 'script', 'ready'];

export const recording = {
  /** Empieza a grabar (opcionalmente, un proyecto de KROOPY: pasa a «Grabando» si estaba antes). */
  async start(o: { projectId?: string; title?: string; stage?: string } = {}) {
    now = Date.now();
    set({ startAt: Date.now(), projectId: o.projectId ?? '', title: (o.title ?? '').slice(0, 120), ended: st.ended });
    if (o.projectId && o.stage && EARLY.includes(o.stage)) await op('project.stage', { id: o.projectId, stage: 'recording' });
  },
  /** Termina: apunta los minutos en KROOPY (si hay sesión) y deja la pregunta de «¿a edición?» para la isla. */
  async stop(): Promise<RecEnded | null> {
    if (!st.startAt) return null;
    const minutes = Math.max(0, Math.round((Date.now() - st.startAt) / 60000));
    const ended: RecEnded = { id: Date.now(), minutes, projectId: st.projectId, title: st.title };
    set({ ...IDLE, ended });
    if (minutes >= 1)
      await op('time.log', {
        minutes: Math.min(minutes, MAX_HOURS * 60),
        activity: 'recording',
        ...(ended.projectId ? { projectId: ended.projectId } : {}),
        note: ended.title ? `Grabando «${ended.title}»` : 'Modo grabación',
      });
    return ended;
  },
  /** Pasa el vídeo recién grabado a edición. */
  async toEditing(projectId: string) {
    return op('project.stage', { id: projectId, stage: 'editing' });
  },
  get: () => st,
  isOn: () => !!st.startAt,
};

export interface RecView extends RecState {
  on: boolean;
  /** Segundos grabando. */
  elapsed: number;
}
let view: RecView = { ...st, on: !!st.startAt, elapsed: 0 };
function snapshot(): RecView {
  const elapsed = st.startAt ? Math.max(0, Math.floor((now - st.startAt) / 1000)) : 0;
  if (view.startAt !== st.startAt || view.elapsed !== elapsed || view.ended !== st.ended || view.title !== st.title) view = { ...st, on: !!st.startAt, elapsed };
  return view;
}
export function useRecording(): RecView {
  return useSyncExternalStore((s) => {
    subs.add(s);
    return () => subs.delete(s);
  }, snapshot);
}

export const clock = (secs: number) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor(secs / 60) % 60;
  const s = secs % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
