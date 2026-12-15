/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

type KrooChatEvent =
  | { id: string; type: 'model'; model: string }
  | { id: string; type: 'delta'; text: string }
  | { id: string; type: 'tool'; name: string; phase: 'start' | 'end' | 'error' }
  | { id: string; type: 'done'; text: string }
  | { id: string; type: 'error'; message: string };

interface KrooReminder {
  id: string;
  text: string;
  at: number;
}

interface KrooMainSettings {
  hotkey: string;
  autostart: boolean;
  keepInTray: boolean;
  island: boolean;
  briefing: 'voz' | 'texto' | 'off';
  briefingTime: string;
  nudges: 'voz' | 'texto' | 'off';
  islandPos?: { display: number; cx: number; y: number } | null;
  perms: KrooPerms;
  notifsIsland: boolean;
  notifsMuted: string[];
  platform?: string;
}

type KrooPermKey = 'notifications' | 'control' | 'files' | 'power';
type KrooPerms = Record<KrooPermKey, boolean>;

interface KrooPcResult {
  ok: boolean;
  error?: string;
  [k: string]: unknown;
}

interface KrooActivity {
  at: number;
  action: string;
  detail: string;
  ok: boolean;
  by: 'kroo' | 'tú';
}

interface KrooNotification {
  id: string;
  app: string;
  appId: string;
  title: string;
  body: string;
  via?: string;
  at: number;
}

interface KrooNotifState {
  status: { supported: boolean; running: boolean; error?: string };
  list: KrooNotification[];
  muted: string[];
}

interface KroopyStatus {
  connected: boolean;
  /** Había sesión pero caducó: hay que volver a entrar. */
  expired: boolean;
  email: string;
  lastSync: number | null;
  syncing: boolean;
  error: string;
  pending: number;
  site: string;
}

type KroopyPriority = 'low' | 'medium' | 'high' | 'urgent';
type KroopyStage = 'idea' | 'planning' | 'script' | 'ready' | 'recording' | 'editing' | 'review' | 'scheduled' | 'published';

interface KroopyTask {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: KroopyPriority;
  category: string;
  dueDate?: string;
  dueTime?: string;
  myDay?: string;
  recurrence?: string;
  projectId?: string;
  completedAt?: string;
  order: number;
  subtasks: number;
  subtasksDone: number;
}

interface KroopyHabit {
  id: string;
  name: string;
  description: string;
  frequency: 'daily' | 'weekdays' | 'custom' | 'weekly';
  days: number[];
  target: number;
  color: string;
  reminderTime?: string;
  gym: boolean;
  stats: {
    streak: number;
    rate: number;
    total: number;
    todayDone: boolean;
    thisWeek: number;
    plannedThisWeek: number;
    scheduledToday: boolean;
    week: { date: string; done: boolean; scheduled: boolean }[];
    last: string[];
  };
}

interface KroopyIdea {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: KroopyPriority;
  category: string;
  platformIds: string[];
  favorite: boolean;
  createdAt: string;
  projectId?: string;
}

interface KroopyProject {
  id: string;
  title: string;
  description: string;
  stage: KroopyStage;
  priority: KroopyPriority;
  platformIds: string[];
  format: string;
  category: string;
  recordDate?: string;
  editDate?: string;
  publishDate?: string;
  publishTime?: string;
  publishedAt?: string;
  updatedAt: string;
  script: Partial<Record<'hook' | 'intro' | 'body' | 'keyPoints' | 'cta' | 'closing', string>>;
  publication: { caption?: string; hashtags?: string; link?: string };
  production: { label: string; done: boolean }[];
  editing: { label: string; done: boolean }[];
  tags: string[];
}

interface KroopySnapshot {
  status: KroopyStatus;
  today: string;
  weekStartsOn: 0 | 1;
  platforms: { id: string; name: string; color: string }[];
  tasks: KroopyTask[];
  habits: KroopyHabit[];
  ideas: KroopyIdea[];
  projects: KroopyProject[];
  events: { id: string; title: string; type: string; date: string; startTime?: string; endTime?: string; notes: string }[];
  goals: { id: string; title: string; metric: string; target: number; unit: string; dueDate: string; value: number; pct: number }[];
  minutesToday: number;
}

interface KrooBridge {
  platform: string;
  notify(title: string, body: string): void;
  key: {
    status(): Promise<{ configured: boolean; hint: string }>;
    set(key: string): Promise<{ configured: boolean; hint: string }>;
    test(model?: string): Promise<{ ok: boolean; model?: string; error?: string }>;
  };
  chat(req: { id: string; messages: { role: 'user' | 'assistant'; content: string }[]; context: string; voice: boolean; city: string; model?: string }): Promise<{ text: string; error?: string }>;
  cancelChat(id: string): void;
  onChatEvent(cb: (ev: KrooChatEvent) => void): () => void;
  onToolRequest(handler: (name: string, args: any) => Promise<unknown>): () => void;
  transcribe(data: ArrayBuffer, hint?: string): Promise<{ text: string; error?: string }>;
  speak(
    text: string,
    opts: { engine: 'openai' | 'elevenlabs' | 'windows'; voice: string; elevenVoice: string; elevenModel: string },
  ): Promise<{ audio: ArrayBuffer | null; engine: 'openai' | 'elevenlabs' | 'windows'; error?: string }>;
  eleven: {
    status(): Promise<{ configured: boolean; hint: string }>;
    set(key: string): Promise<{ configured: boolean; hint: string }>;
    test(): Promise<{ ok: boolean; voices?: number; error?: string }>;
    voices(): Promise<{ voices: { id: string; name: string; desc: string }[]; error?: string }>;
    models(): Promise<{ id: string; name: string; spanish: boolean }[]>;
  };
  system(): Promise<Record<string, unknown>>;
  openUrl(url: string): Promise<{ ok: boolean }>;
  openApp(name: string): Promise<{ ok: boolean; error?: string }>;
  reminders(): Promise<KrooReminder[]>;
  cancelReminder(id: string): Promise<boolean>;
  onReminder(cb: (r: KrooReminder) => void): () => void;
  mainSettings(): Promise<KrooMainSettings>;
  onMainSettings(cb: (s: KrooMainSettings) => void): () => void;
  setMainSettings(patch: Partial<KrooMainSettings>): Promise<{ settings: KrooMainSettings; hotkey: { ok: boolean; error?: string } }>;
  summon(): void;
  /** Estado del asistente de esta ventana (para que el oído de «KROO» descanse si hay otra ocupada). */
  reportStatus(status: string): void;
  onKeysChanged(cb: () => void): () => void;
  /** Desde el menú de la isla: abrir Ajustes en una sección. */
  onOpenSettings(cb: (section: string) => void): () => void;
  pc: {
    action(name: 'media' | 'volume' | 'brightness' | 'lock' | 'screenshot' | 'settings' | 'apps' | 'close' | 'power' | 'recent' | 'open' | 'search', arg?: unknown): Promise<KrooPcResult>;
    activity(): Promise<KrooActivity[]>;
    clearActivity(): Promise<void>;
    onActivity(cb: () => void): () => void;
  };
  notifs: {
    list(): Promise<KrooNotifState>;
    clear(): Promise<void>;
    open(appId: string, name: string): Promise<KrooPcResult>;
    mute(app: string, mute: boolean): Promise<string[]>;
    onChange(cb: () => void): () => void;
    onNew(cb: (list: KrooNotification[]) => void): () => void;
  };
  kroopy: {
    status(): Promise<KroopyStatus>;
    signIn(email: string, password: string): Promise<{ ok: boolean; error?: string; status: KroopyStatus }>;
    signOut(): Promise<KroopyStatus>;
    sync(): Promise<KroopyStatus>;
    snapshot(): Promise<KroopySnapshot | null>;
    op(name: string, args: Record<string, unknown>): Promise<{ ok: boolean; error?: string; id?: string }>;
    /** Abre KROOPY en el navegador (ruta como /tasks o /studio/<id>). */
    open(path: string): Promise<boolean>;
    onChange(cb: () => void): () => void;
  };
  /** Es la hora del resumen del día. */
  onBriefing(cb: (o: { speak: boolean }) => void): () => void;
  wake: {
    /** La isla informa del estado de «KROO» (para los menús). */
    report(state: 'on' | 'paused' | 'off' | 'none'): void;
    /** Desde el menú: pausar 1 hora, desactivar o activar. */
    onSet(cb: (action: 'pause' | 'off' | 'on') => void): () => void;
  };
  island: {
    /** El ratón entra o sale de la isla (fuera de ella los clics pasan a las ventanas de debajo). */
    hover(over: boolean): void;
    /** Abre la interfaz completa desde la isla. */
    open(): void;
    menu(): void;
    /** Arrastrar la isla: desplazamiento (px) desde donde empezó. */
    drag(phase: 'start' | 'move' | 'end', dx?: number, dy?: number): void;
    /** Forma actual (notch pegado arriba o isla flotante). */
    layout(notch: boolean): void;
    /** Vuelve a ponerla arriba en el centro. */
    center(): void;
    onSummon(cb: () => void): () => void;
    onSay(cb: (m: { text: string; kicker: string; speak: boolean }) => void): () => void;
    onBusy(cb: (busy: boolean) => void): () => void;
  };
  main: {
    /** Vuelve a la isla (oculta la ventana principal con animación). */
    collapse(): void;
    onReveal(cb: () => void): () => void;
    onCollapse(cb: () => void): () => void;
  };
}

interface Window {
  kroo?: KrooBridge;
}
