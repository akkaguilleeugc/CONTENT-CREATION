// Ánimo momentáneo de la mascota (p. ej. celebrar al completar algo).
import { useSyncExternalStore } from 'react';
import type { MascotState } from './components/Mascot';

let mood: MascotState | null = null;
let t: number | null = null;
const subs = new Set<() => void>();

export function react(state: MascotState, ms = 2600) {
  mood = state;
  subs.forEach((s) => s());
  if (t !== null) window.clearTimeout(t);
  t = window.setTimeout(() => {
    mood = null;
    subs.forEach((s) => s());
  }, ms);
}

export function useMood(): MascotState | null {
  return useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => mood,
  );
}
