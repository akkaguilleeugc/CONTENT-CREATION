// Tus datos de KROOPY en la interfaz de KROO. El proceso principal guarda la copia y sincroniza;
// aquí solo se piden y se pintan, y los cambios se mandan como operaciones.
import { useSyncExternalStore } from 'react';

interface State {
  loaded: boolean;
  status: KroopyStatus | null;
  snap: KroopySnapshot | null;
}

let st: State = { loaded: false, status: null, snap: null };
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

let pending: Promise<void> | null = null;
export function refreshKroopy(): Promise<void> {
  if (!window.kroo?.kroopy) return Promise.resolve();
  if (pending) return pending;
  pending = Promise.all([window.kroo.kroopy.status(), window.kroo.kroopy.snapshot()])
    .then(([status, snap]) => {
      st = { loaded: true, status, snap: status.connected || status.expired ? snap : null };
      emit();
    })
    .catch(() => {})
    .finally(() => {
      pending = null;
    });
  return pending;
}

if (typeof window !== 'undefined' && window.kroo?.kroopy) {
  void refreshKroopy();
  window.kroo.kroopy.onChange(() => void refreshKroopy());
}

export function useKroopy(): State {
  return useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => st,
  );
}

export const getKroopy = () => st;
/** ¿Hay sesión de KROOPY? (si caducó, se siguen viendo los datos pero no se puede cambiar nada). */
export const kroopyOn = () => !!st.status?.connected;

export async function kroopyOp(name: string, args: Record<string, unknown>) {
  const r = (await window.kroo?.kroopy.op(name, args)) ?? { ok: false, error: 'Sin conexión con KROO.' };
  if (!r.ok) window.alert(r.error ?? 'No se pudo guardar en KROOPY.');
  return r;
}

export const openKroopy = (path = '/') => void window.kroo?.kroopy.open(path);

// ---------- textos ----------

export const PRIO: Record<KroopyPriority, { label: string; chip: string; rank: number }> = {
  urgent: { label: 'Urgente', chip: 'chip--late', rank: 0 },
  high: { label: 'Alta', chip: 'chip--alta', rank: 1 },
  medium: { label: 'Media', chip: 'chip--media', rank: 2 },
  low: { label: 'Baja', chip: 'chip--baja', rank: 3 },
};

export const STAGES: { id: KroopyStage; label: string; short: string }[] = [
  { id: 'idea', label: 'Idea', short: 'Idea' },
  { id: 'planning', label: 'Planificación', short: 'Plan' },
  { id: 'script', label: 'Guion', short: 'Guion' },
  { id: 'ready', label: 'Listo para grabar', short: 'Listo' },
  { id: 'recording', label: 'Grabación', short: 'Grabar' },
  { id: 'editing', label: 'Edición', short: 'Editar' },
  { id: 'review', label: 'Revisión', short: 'Revisar' },
  { id: 'scheduled', label: 'Programado', short: 'Program.' },
  { id: 'published', label: 'Publicado', short: 'Publicado' },
];
export const stageLabel = (s: KroopyStage) => STAGES.find((x) => x.id === s)?.label ?? s;
export const nextStage = (s: KroopyStage): KroopyStage | null => {
  const i = STAGES.findIndex((x) => x.id === s);
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1].id : null;
};

export const CATEGORY: Record<string, string> = {
  content: 'Contenido',
  personal: 'Personal',
  work: 'Trabajo',
  learning: 'Aprender',
  business: 'Negocio',
  other: 'Otra',
};

export const FREQ: Record<KroopyHabit['frequency'], string> = {
  daily: 'Cada día',
  weekdays: 'De lunes a viernes',
  custom: 'Días concretos',
  weekly: 'Veces por semana',
};

export const DOW = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

export function dueLabel(due: string, today: string) {
  if (due === today) return 'Hoy';
  const tm = new Date();
  tm.setDate(tm.getDate() + 1);
  const tomorrow = `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, '0')}-${String(tm.getDate()).padStart(2, '0')}`;
  if (due === tomorrow) return 'Mañana';
  const [y, m, d] = due.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const lastSyncLabel = (at: number | null) => {
  if (!at) return 'nunca';
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 50) return 'hace un momento';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  return new Date(at).toLocaleString('es', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
};
