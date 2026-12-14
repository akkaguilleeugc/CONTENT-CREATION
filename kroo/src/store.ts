// Estado de KROO: todo se guarda en este equipo (localStorage de la app). Solo lo que hablas con KROO viaja a OpenAI.
import { useSyncExternalStore } from 'react';

export type Priority = 'alta' | 'media' | 'baja';

export interface Task {
  id: string;
  title: string;
  done: boolean;
  priority: Priority;
  due?: string; // AAAA-MM-DD
  createdAt: number;
  doneAt?: number;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  days: string[]; // días cumplidos, AAAA-MM-DD
  createdAt: number;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updatedAt: number;
}

export interface FocusSession {
  day: string;
  minutes: number;
  at: number;
}

export interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  tools?: string[];
  error?: boolean;
}

export interface Memory {
  id: string;
  text: string;
  at: number;
}

export interface Settings {
  name: string;
  /** Cómo te llama KROO (p. ej. «señor», «jefe» o tu nombre). */
  address: string;
  city: string;
  theme: 'dark' | 'light';
  /** Leer en voz alta también las respuestas a lo que escribes. */
  speakReplies: boolean;
  /** Quién pone la voz: ElevenLabs, OpenAI o las voces de Windows. */
  ttsEngine: 'openai' | 'elevenlabs' | 'windows';
  /** Voz de OpenAI. */
  voice: string;
  /** Voz de ElevenLabs (id y nombre) y modelo. */
  elevenVoice: string;
  elevenVoiceName: string;
  elevenModel: string;
  /** Modelo de OpenAI fijo; vacío = el más nuevo automáticamente. */
  model: string;
  focusMin: number;
  breakMin: number;
  longBreakMin: number;
  sound: boolean;
  notifications: boolean;
  /** Forma de la isla: píldora flotante o pegada al borde como un notch. */
  islandStyle: 'island' | 'notch';
  /** Escuchar «KROO» en segundo plano. */
  wakeWord: boolean;
  wakeSensitivity: 'baja' | 'normal' | 'alta';
  /** Sonido al detectar «KROO». */
  wakeChime: boolean;
  /** «KROO» en pausa hasta esta hora (ms); 0 = sin pausa. */
  wakePausedUntil: number;
}

export interface Data {
  version: 1;
  tasks: Task[];
  habits: Habit[];
  notes: Note[];
  sessions: FocusSession[];
  chat: ChatMsg[];
  memories: Memory[];
  settings: Settings;
  onboarded: boolean;
}

const KEY = 'kroo.data.v1';

export const defaultSettings: Settings = {
  name: '',
  address: '',
  city: '',
  theme: 'dark',
  speakReplies: false,
  ttsEngine: 'openai',
  voice: 'onyx',
  elevenVoice: '',
  elevenVoiceName: '',
  elevenModel: 'eleven_multilingual_v2',
  model: '',
  focusMin: 25,
  breakMin: 5,
  longBreakMin: 15,
  sound: true,
  notifications: true,
  islandStyle: 'island',
  wakeWord: false,
  wakeSensitivity: 'normal',
  wakeChime: true,
  wakePausedUntil: 0,
};

function fresh(): Data {
  return { version: 1, tasks: [], habits: [], notes: [], sessions: [], chat: [], memories: [], settings: { ...defaultSettings }, onboarded: false };
}

function normalize(raw: unknown): Data {
  const base = fresh();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Data>;
  return {
    version: 1,
    tasks: Array.isArray(r.tasks) ? r.tasks : [],
    habits: Array.isArray(r.habits) ? r.habits : [],
    notes: Array.isArray(r.notes) ? r.notes : [],
    sessions: Array.isArray(r.sessions) ? r.sessions : [],
    chat: Array.isArray(r.chat) ? r.chat.slice(-120) : [],
    memories: Array.isArray(r.memories) ? r.memories : [],
    settings: { ...defaultSettings, ...(r.settings ?? {}) },
    onboarded: Boolean(r.onboarded),
  };
}

function load(): Data {
  try {
    const txt = localStorage.getItem(KEY);
    return txt ? normalize(JSON.parse(txt)) : fresh();
  } catch {
    return fresh();
  }
}

let state: Data = load();
const listeners = new Set<() => void>();

// KROO tiene dos ventanas (principal e isla): si una cambia los datos, la otra se pone al día.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    state = load();
    listeners.forEach((l) => l());
  });
}

function emit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* sin espacio: se conserva en memoria */
  }
  listeners.forEach((l) => l());
}

export function getData(): Data {
  return state;
}

export function update(fn: (d: Data) => Data) {
  state = fn(state);
  emit();
}

export function useData(): Data {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function replaceAll(raw: unknown) {
  state = normalize(raw);
  emit();
}

export function resetAll() {
  state = fresh();
  emit();
}

// ---------- utilidades ----------

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

/** Racha de días seguidos cumplidos hasta hoy (si hoy aún no, cuenta hasta ayer). */
export function streak(days: string[]): number {
  const set = new Set(days);
  let d = new Date();
  if (!set.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (set.has(dayKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

// ---------- acciones ----------

export const actions = {
  addTask(title: string, priority: Priority = 'media', due?: string) {
    const t = title.trim();
    if (!t) return;
    update((d) => ({ ...d, tasks: [{ id: uid(), title: t, done: false, priority, due: due || undefined, createdAt: Date.now() }, ...d.tasks] }));
  },
  toggleTask(id: string) {
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? { ...t, done: !t.done, doneAt: !t.done ? Date.now() : undefined } : t)),
    }));
  },
  editTask(id: string, patch: Partial<Task>) {
    update((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  },
  removeTask(id: string) {
    update((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }));
  },
  clearDone() {
    update((d) => ({ ...d, tasks: d.tasks.filter((t) => !t.done) }));
  },

  addHabit(name: string, emoji: string) {
    const n = name.trim();
    if (!n) return;
    update((d) => ({ ...d, habits: [...d.habits, { id: uid(), name: n, emoji: emoji || '✨', days: [], createdAt: Date.now() }] }));
  },
  toggleHabitDay(id: string, day: string = dayKey()) {
    update((d) => ({
      ...d,
      habits: d.habits.map((h) =>
        h.id === id ? { ...h, days: h.days.includes(day) ? h.days.filter((x) => x !== day) : [...h.days, day] } : h,
      ),
    }));
  },
  removeHabit(id: string) {
    update((d) => ({ ...d, habits: d.habits.filter((h) => h.id !== id) }));
  },

  addNote(): string {
    const id = uid();
    update((d) => ({ ...d, notes: [{ id, title: '', body: '', pinned: false, updatedAt: Date.now() }, ...d.notes] }));
    return id;
  },
  editNote(id: string, patch: Partial<Note>) {
    update((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)) }));
  },
  removeNote(id: string) {
    update((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
  },

  logSession(minutes: number) {
    update((d) => ({ ...d, sessions: [...d.sessions, { day: dayKey(), minutes, at: Date.now() }] }));
  },

  setSettings(patch: Partial<Settings>) {
    update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  },
  finishOnboarding(patch: Partial<Settings>) {
    update((d) => ({ ...d, onboarded: true, settings: { ...d.settings, ...patch } }));
  },

  pushChat(msg: Omit<ChatMsg, 'id' | 'at'>): string {
    const id = uid();
    update((d) => ({ ...d, chat: [...d.chat, { ...msg, id, at: Date.now() }].slice(-120) }));
    return id;
  },
  clearChat() {
    update((d) => ({ ...d, chat: [] }));
  },
  remember(text: string) {
    const t = text.trim();
    if (!t) return;
    update((d) => ({ ...d, memories: [...d.memories.filter((m) => m.text.toLowerCase() !== t.toLowerCase()), { id: uid(), text: t, at: Date.now() }].slice(-60) }));
  },
  forget(idOrText: string): boolean {
    const q = idOrText.toLowerCase();
    const before = getData().memories.length;
    update((d) => ({ ...d, memories: d.memories.filter((m) => m.id !== idOrText && !m.text.toLowerCase().includes(q)) }));
    return getData().memories.length < before;
  },
};
