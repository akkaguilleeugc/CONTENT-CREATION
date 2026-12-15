// Tu Google Calendar en la interfaz: el proceso principal lo descarga y lee; aquí se guarda la copia
// de los próximos días para pintarla (Hoy, Tu semana, resumen del día) sin esperar.
import { useSyncExternalStore } from 'react';
import { addDays, dayKey } from './store';

interface State {
  status: KrooCalStatus | null;
  events: KrooCalEvent[];
}

let st: State = { status: null, events: [] };
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

let pending: Promise<void> | null = null;
export function refreshGcal(): Promise<void> {
  if (!window.kroo?.gcal) return Promise.resolve();
  if (pending) return pending;
  const from = dayKey(addDays(new Date(), -7));
  const to = dayKey(addDays(new Date(), 30));
  pending = Promise.all([window.kroo.gcal.status(), window.kroo.gcal.events(from, to)])
    .then(([status, events]) => {
      st = { status, events: status.configured ? events : [] };
      emit();
    })
    .catch(() => {})
    .finally(() => {
      pending = null;
    });
  return pending;
}

if (typeof window !== 'undefined' && window.kroo?.gcal) {
  void refreshGcal();
  window.kroo.gcal.onChange(() => void refreshGcal());
}

export function useGcal(): State {
  return useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => st,
  );
}

export const getGcal = () => st;

/** Eventos de Google entre dos días (ambos incluidos). */
export const gcalBetween = (from: string, to: string) => st.events.filter((e) => e.date <= to && (e.endDate ?? e.date) >= from);
