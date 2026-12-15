// Estado de KROO: todo se guarda en este equipo (localStorage de la app). Solo lo que hablas con KROO viaja a OpenAI.
import { useSyncExternalStore } from 'react';
import { findCatalog, type BodyLog, type Workout } from './gym';
import type { Routine } from './routines';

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

/* Entrenos y cuerpo: el mismo formato que la página Gym de KROOPY (ver gym.ts). Sin KROOPY se guardan aquí;
   con KROOPY conectado viven en tu cuenta y se sincronizan con el móvil. */
export type { BodyLog, Workout, WorkoutEntry, WorkoutSet } from './gym';

/** Tu reflexión de una semana (clave: el lunes, AAAA-MM-DD). */
export interface WeekNote {
  good: string;
  improve: string;
  focus: string;
  noteId?: string;
  taskId?: string;
  savedAt?: number;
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
  /** Tras una respuesta por voz, seguir escuchando unos segundos: solo si KROO pregunta algo, siempre, o nunca. */
  followUp: 'question' | 'always' | 'off';
  /** Durante el enfoque, avisar si tienes delante una app o web de la lista. */
  focusGuard: boolean;
  distractions: string;
  distractionsExcept: string;
  /** Dónde se comprueba que de verdad dijiste «KROO»: en este PC (gratis, sin internet) o con OpenAI. */
  wakeVerify: 'local' | 'openai';
  /** «KROO» en pausa hasta esta hora (ms); 0 = sin pausa. */
  wakePausedUntil: number;
  /** Al terminar una sesión de enfoque, apuntarla en KROOPY como esta actividad ('off' = no apuntar). */
  focusActivity: 'off' | 'planning' | 'scripting' | 'recording' | 'editing' | 'publishing' | 'admin' | 'learning';
  /** Proyecto de KROOPY al que se suma el tiempo ('' = ninguno). */
  focusProject: string;
  /** Descanso entre series en segundos (0 = el de KROOPY, o 2 min). */
  restSec: number;
  /** Al acabar el descanso, KROO lo dice en voz alta (si no, solo un aviso). */
  restVoice: boolean;
  /** Empezar el descanso solo al guardar una serie en Entrenos. */
  restAuto: boolean;
}

export interface Data {
  version: 1;
  tasks: Task[];
  habits: Habit[];
  notes: Note[];
  sessions: FocusSession[];
  workouts: Workout[];
  /** Peso, agua y sueño (sin KROOPY conectado). */
  bodyLogs: BodyLog[];
  /** Cuenta de KROOPY a la que ya se subieron los entrenos de este PC. */
  gymUploadedTo?: string;
  reviews: Record<string, WeekNote>;
  /** Métricas importadas cuando no hay KROOPY conectado (con KROOPY van a sus «Analíticas»). */
  metrics: KroopyMetric[];
  chat: ChatMsg[];
  memories: Memory[];
  /** Rutinas por frase («modo grabar»). Sin definir = aún son las plantillas. */
  routines?: Routine[];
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
  followUp: 'question',
  focusGuard: true,
  distractions: 'YouTube, Instagram, TikTok, Twitter, / X, Facebook, Netflix, Twitch, Reddit, Prime Video, Disney+, Steam',
  distractionsExcept: 'Studio, Creator, Business Suite, Analytics',
  wakeVerify: 'local',
  wakePausedUntil: 0,
  focusActivity: 'editing',
  focusProject: '',
  restSec: 0,
  restVoice: true,
  restAuto: true,
};

function fresh(): Data {
  return { version: 1, tasks: [], habits: [], notes: [], sessions: [], workouts: [], bodyLogs: [], reviews: {}, metrics: [], chat: [], memories: [], settings: { ...defaultSettings }, onboarded: false };
}

/** Entrenos de KROO 1.4 o anterior ({ day, at }) al formato de KROOPY ({ date, startedAt, endedAt }). */
function upgradeWorkout(w: Workout & { day?: string; at?: number }): Workout {
  if (w.date) return w;
  const at = w.at ?? Date.now();
  const iso = new Date(at).toISOString();
  return {
    id: w.id,
    createdAt: iso,
    updatedAt: iso,
    date: w.day ?? `${new Date(at).getFullYear()}-${String(new Date(at).getMonth() + 1).padStart(2, '0')}-${String(new Date(at).getDate()).padStart(2, '0')}`,
    startedAt: at,
    endedAt: at,
    note: '',
    entries: (w.entries ?? []).map((e) => {
      const c = findCatalog(e.exercise);
      return { exercise: e.exercise, ...(c ? { exerciseId: c.id } : {}), sets: (e.sets ?? []).map((x) => ({ reps: x.reps, kg: x.kg })) };
    }),
  };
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
    workouts: Array.isArray(r.workouts) ? r.workouts.map(upgradeWorkout) : [],
    bodyLogs: Array.isArray(r.bodyLogs) ? r.bodyLogs : [],
    gymUploadedTo: typeof r.gymUploadedTo === 'string' ? r.gymUploadedTo : undefined,
    reviews: r.reviews && typeof r.reviews === 'object' && !Array.isArray(r.reviews) ? r.reviews : {},
    metrics: Array.isArray(r.metrics) ? r.metrics : [],
    chat: Array.isArray(r.chat) ? r.chat.slice(-120) : [],
    memories: Array.isArray(r.memories) ? r.memories : [],
    routines: Array.isArray(r.routines) ? r.routines : undefined,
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

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useData(): Data {
  return useSyncExternalStore(subscribe, () => state);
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

  setRoutines(routines: Routine[]) {
    update((d) => ({ ...d, routines }));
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
