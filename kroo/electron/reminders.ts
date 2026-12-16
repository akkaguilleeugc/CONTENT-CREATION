// Recordatorios: viven en el proceso principal para avisarte aunque la ventana esté cerrada (KROO en la bandeja).
import { app } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Reminder {
  id: string;
  text: string;
  at: number; // ms epoch
}

const file = () => join(app.getPath('userData'), 'reminders.json');
let list: Reminder[] = [];
const timers = new Map<string, NodeJS.Timeout>();
let fire: (r: Reminder) => void = () => {};

function save() {
  try {
    writeFileSync(file(), JSON.stringify(list));
  } catch {
    /* sin disco */
  }
}

function arm(r: Reminder) {
  const delay = r.at - Date.now();
  // setTimeout admite ~24,8 días como máximo; más allá se rearma al acercarse.
  const wait = Math.max(0, Math.min(delay, 2 ** 31 - 1));
  timers.set(
    r.id,
    setTimeout(() => {
      if (Date.now() < r.at - 1000) return arm(r);
      timers.delete(r.id);
      list = list.filter((x) => x.id !== r.id);
      save();
      fire(r);
    }, wait),
  );
}

export function initReminders(onFire: (r: Reminder) => void) {
  fire = onFire;
  try {
    if (existsSync(file())) list = JSON.parse(readFileSync(file(), 'utf8'));
  } catch {
    list = [];
  }
  list.forEach(arm);
}

export function addReminder(text: string, at: number): Reminder {
  const r = { id: Math.random().toString(36).slice(2, 10), text: text.trim(), at };
  list.push(r);
  save();
  arm(r);
  return r;
}

export function listReminders(): Reminder[] {
  return [...list].sort((a, b) => a.at - b.at);
}

export function cancelReminder(idOrText: string): Reminder | null {
  const q = idOrText.toLowerCase();
  const r = list.find((x) => x.id === idOrText) ?? list.find((x) => x.text.toLowerCase().includes(q));
  if (!r) return null;
  clearTimeout(timers.get(r.id));
  timers.delete(r.id);
  list = list.filter((x) => x.id !== r.id);
  save();
  return r;
}

/** Al restaurar una copia: los recordatorios de la copia (solo los que aún no han pasado) sustituyen a los de ahora. */
export function replaceReminders(next: unknown): number {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  const now = Date.now();
  list = (Array.isArray(next) ? next : [])
    .filter((r): r is Reminder => !!r && typeof r.id === 'string' && typeof r.text === 'string' && typeof r.at === 'number' && r.at > now)
    .map((r) => ({ id: r.id.slice(0, 20), text: r.text.slice(0, 500), at: r.at }))
    .slice(0, 500);
  save();
  list.forEach(arm);
  return list.length;
}
