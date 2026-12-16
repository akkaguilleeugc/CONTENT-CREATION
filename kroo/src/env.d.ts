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

interface KrooCalEvent {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  endDate?: string;
  allDay: boolean;
  location?: string;
  at: number;
}

interface KrooCalStatus {
  configured: boolean;
  name: string;
  count: number;
  lastSync: number | null;
  error: string;
  syncing: boolean;
}

/** Algo que copiaste (solo en memoria). */
interface KrooClipItem {
  id: string;
  text: string;
  at: number;
  kind: 'link' | 'email' | 'code' | 'text';
  cut?: boolean;
  chars: number;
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
  ideaHotkey: string;
  ideaAI: boolean;
  review: 'voz' | 'texto' | 'off';
  reviewTime: string;
  gcalRemind: number;
  updateRepo: string;
  updateAuto: boolean;
  exportsDir: string;
  exportsNotify: boolean;
  music: boolean;
  musicSource: 'any' | 'spotify';
  lyrics: boolean;
  lyricsIsland: boolean;
  clipHistory: boolean;
  clipHotkey: string;
  spendLimit: number;
  spendStop: boolean;
  prices: KrooPrices;
  backupAuto: boolean;
  lastBackup: string;
  platform?: string;
}

/** Precios de la estimación de gasto (dólares). */
interface KrooPrices {
  chatIn: number;
  chatOut: number;
  sttMin: number;
  whisperMin: number;
  ttsMChars: number;
  web: number;
}
interface KrooUsageMonth {
  chatIn: number;
  chatOut: number;
  chatCalls: number;
  web: number;
  sttSec: number;
  whisperSec: number;
  ttsChars: number;
  elevenChars: number;
  byDay: Record<string, number>;
}
interface KrooUsage {
  month: string;
  est: number;
  limit: number;
  stop: boolean;
  blocked: boolean;
  counters: KrooUsageMonth;
  /** $ por día con los precios de ahora. */
  byDay: Record<string, number>;
  history: { month: string; est: number; elevenChars: number }[];
  prices: KrooPrices;
  defaults: KrooPrices;
}
interface KrooBackupInfo {
  name: string;
  at: number;
  size: number;
  reason: 'auto' | 'manual' | 'restore';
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
  link?: string;
  at: number;
}

interface KrooPrompterScript {
  title: string;
  sections: { label: string; text: string }[];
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
  /** Id de tu cuenta (para no subir dos veces lo de este PC). */
  userId?: string;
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
  /** Días hechos en las últimas 3 semanas (AAAA-MM-DD). */
  recent: string[];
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
  minutesByDay: Record<string, number>;
  analytics: KroopyMetric[];
  /** Gym de KROOPY: sesiones, peso/agua/sueño y ajustes (descanso, metas). */
  workouts: import('./gym').Workout[];
  bodyLogs: import('./gym').BodyLog[];
  gym: Partial<import('./gym').GymSettings> | null;
}

/** Comprobación de «KROO» en este PC (sin internet). */
interface KrooExport {
  id: string;
  path: string;
  name: string;
  size: number;
  at: number;
  srt?: string;
}
/** Lo que suena en el PC (Spotify u otra app), según Windows. */
interface KrooNowPlaying {
  appId: string;
  app: string;
  title: string;
  artist: string;
  album: string;
  status: 'playing' | 'paused' | 'stopped' | 'changing';
  /** Posición (ms) en el instante `at`. */
  pos: number;
  dur: number;
  at: number;
  timeline: boolean;
  canNext: boolean;
  canPrev: boolean;
  canSeek: boolean;
  canToggle: boolean;
  art: string;
  key: string;
}
interface KrooLyricsResult {
  ok: boolean;
  synced?: string;
  plain?: string;
  instrumental?: boolean;
  error?: string;
}
interface KrooTimedWord {
  text: string;
  start: number;
  end: number;
}
interface KrooWakeLocalStatus {
  ready: boolean;
  training: boolean;
  /** 0–1 mientras se prepara. */
  progress: number;
  trainedAt: number | null;
  samples: number;
  /** Aciertos y falsas alarmas de los que ha aprendido. */
  learnedPos: number;
  learnedNeg: number;
  error?: string;
}

interface KrooUpdateStatus {
  state: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  current: string;
  repo: string;
  hasToken: boolean;
  latest?: string;
  notes?: string;
  publishedAt?: string;
  size?: number;
  progress?: number;
  error?: string;
  checkedAt?: number;
}

/** Una publicación con sus números (las «Analíticas» de KROOPY). */
interface KroopyMetric {
  id: string;
  title: string;
  platformId: string;
  format: string;
  category: string;
  publishedDate: string;
  publishedTime?: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  followersGained: number;
  source: string;
  projectId?: string;
  url?: string;
}

interface KrooBridge {
  platform: string;
  /** Notificación de Windows; con `page`, al pulsarla se abre esa sección. */
  notify(title: string, body: string, page?: string): void;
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
  addReminder(text: string, at: number): Promise<{ ok: boolean; id?: string; error?: string }>;
  clip: {
    list(): Promise<{ items: KrooClipItem[]; on: boolean; skipped: number; hotkey: string; hotkeyOk: boolean }>;
    copy(id: string): Promise<{ ok: boolean; error?: string }>;
    remove(id: string): Promise<void>;
    clear(): Promise<void>;
    onChange(cb: () => void): () => void;
  };
  usage: {
    get(): Promise<KrooUsage>;
    eleven(): Promise<{ ok: boolean; used?: number; limit?: number; resetAt?: number; tier?: string; error?: string }>;
    onChange(cb: () => void): () => void;
  };
  backup: {
    list(): Promise<{ dir: string; items: KrooBackupInfo[]; auto: boolean; last: string }>;
    now(): Promise<{ ok: boolean; info?: KrooBackupInfo; error?: string }>;
    open(): Promise<{ ok: boolean; error?: string }>;
    restore(name: string): Promise<{ ok: boolean; error?: string; reminders?: number }>;
    onChange(cb: () => void): () => void;
  };
  fg: {
    watch(on: boolean): void;
    onChange(cb: (fg: { app: string; title: string } | null) => void): () => void;
  };
  onReminder(cb: (r: KrooReminder) => void): () => void;
  mainSettings(): Promise<KrooMainSettings>;
  onMainSettings(cb: (s: KrooMainSettings) => void): () => void;
  setMainSettings(patch: Partial<KrooMainSettings>): Promise<{ settings: KrooMainSettings; hotkey: { ok: boolean; error?: string }; ideaHotkey?: { ok: boolean; error?: string } }>;
  prompter: {
    open(script: KrooPrompterScript): Promise<{ ok: boolean; error?: string }>;
    get(): Promise<KrooPrompterScript | null>;
    close(): void;
    onLoad(cb: (s: KrooPrompterScript) => void): () => void;
  };
  idea: {
    capture(screen?: boolean): Promise<{ ok: boolean; where?: 'kroopy' | 'notes'; title?: string; kind?: string; file?: string; error?: string }>;
    onNote(cb: (n: { title: string; body: string }) => void): () => void;
  };
  summon(): void;
  /** Estado del asistente de esta ventana (para que el oído de «KROO» descanse si hay otra ocupada). */
  reportStatus(status: string): void;
  onKeysChanged(cb: () => void): () => void;
  /** Desde el menú de la isla: abrir Ajustes en una sección. */
  onOpenSettings(cb: (section: string) => void): () => void;
  pc: {
    action(name: 'media' | 'volume' | 'brightness' | 'lock' | 'screenshot' | 'settings' | 'apps' | 'close' | 'power' | 'recent' | 'open' | 'search' | 'open_app' | 'open_web', arg?: unknown): Promise<KrooPcResult>;
    activity(): Promise<KrooActivity[]>;
    clearActivity(): Promise<void>;
    onActivity(cb: () => void): () => void;
  };
  notifs: {
    list(): Promise<KrooNotifState>;
    clear(): Promise<void>;
    open(appId: string, name: string): Promise<KrooPcResult>;
    mute(app: string, mute: boolean): Promise<string[]>;
    suggest(id: string): Promise<{ ok: boolean; replies: string[]; ai: boolean; error?: string }>;
    reply(id: string, text: string): Promise<{ ok: boolean; opened?: 'chat' | 'app' | false; note?: string; error?: string }>;
    onChange(cb: () => void): () => void;
    onNew(cb: (list: KrooNotification[]) => void): () => void;
  };
  kroopy: {
    status(): Promise<KroopyStatus>;
    signIn(email: string, password: string): Promise<{ ok: boolean; error?: string; status: KroopyStatus }>;
    signOut(): Promise<KroopyStatus>;
    sync(): Promise<KroopyStatus>;
    snapshot(): Promise<KroopySnapshot | null>;
    op(name: string, args: Record<string, unknown>): Promise<{ ok: boolean; error?: string; id?: string; result?: unknown }>;
    /** Abre KROOPY en el navegador (ruta como /tasks o /studio/<id>). */
    open(path: string): Promise<boolean>;
    onChange(cb: () => void): () => void;
  };
  /** Es la hora del resumen del día. */
  /** Google Calendar (u otro calendario iCal), solo lectura. */
  gcal: {
    status(): Promise<KrooCalStatus>;
    connect(url: string): Promise<KrooCalStatus & { ok: boolean }>;
    disconnect(): Promise<KrooCalStatus>;
    sync(): Promise<KrooCalStatus>;
    events(from: string, to: string): Promise<KrooCalEvent[]>;
    /** Abre Google Calendar con el evento relleno (el usuario pulsa «Guardar»). */
    add(ev: { title: string; date: string; startTime?: string; endTime?: string; details?: string; location?: string }): Promise<{ ok: boolean; error?: string }>;
    onChange(cb: () => void): () => void;
  };
  update: {
    status(): Promise<KrooUpdateStatus>;
    check(): Promise<KrooUpdateStatus>;
    download(): Promise<KrooUpdateStatus>;
    cancel(): Promise<void>;
    /** Abre el instalador en silencio y cierra KROO (el instalador lo vuelve a abrir). */
    install(): Promise<{ ok: boolean; error?: string }>;
    setRepo(repo: string): Promise<{ ok: boolean; error?: string; status: KrooUpdateStatus }>;
    setToken(token: string): Promise<{ ok: boolean; error?: string; status: KrooUpdateStatus }>;
    onChange(cb: (s: KrooUpdateStatus) => void): () => void;
  };
  wakeLocal: {
    status(): Promise<KrooWakeLocalStatus>;
    /** Entrena con tus muestras de «KROO» (audio Float32 de 16 kHz). Tarda unos segundos. */
    train(samples: ArrayBuffer[]): Promise<{ ok: boolean; error?: string }>;
    /** ¿Ese trozo (WAV de 16 kHz) es «KROO»? Sin internet. */
    verify(wav: ArrayBuffer, sensitivity?: string): Promise<{ ok: true; score: number; threshold: number; match: boolean } | { ok: false; error: string }>;
    /** Lo último aceptado era «KROO» (pos) o una falsa alarma (neg): aprende de ello. */
    learn(kind: 'pos' | 'neg'): Promise<boolean>;
    clear(): Promise<void>;
    onChange(cb: (s: KrooWakeLocalStatus) => void): () => void;
  };
  music: {
    get(): Promise<{ np: KrooNowPlaying | null; status: { supported: boolean; running: boolean; error?: string } }>;
    /** Devuelve si la app lo aceptó. `value`: a qué ms saltar (seek). */
    control(action: 'toggle' | 'play' | 'pause' | 'next' | 'prev' | 'seek', value?: number): Promise<boolean>;
    lyrics(q: { title: string; artist: string; album?: string; dur?: number }): Promise<KrooLyricsResult>;
    onState(cb: (np: KrooNowPlaying | null) => void): () => void;
    onStatus(cb: (s: { supported: boolean; running: boolean; error?: string }) => void): () => void;
  };
  studio: {
    list(): Promise<{ dir: string; watching: boolean; notify: boolean; files: KrooExport[] }>;
    /** Elegir un vídeo a mano. */
    pick(): Promise<KrooExport | null>;
    /** Elegir (o quitar) la carpeta de exportados. */
    folder(mode: 'pick' | 'clear'): Promise<{ ok: boolean; dir: string; canceled?: boolean; error?: string }>;
    forget(id: string): Promise<void>;
    saveSrt(id: string, srt: string): Promise<{ ok: boolean; path?: string; error?: string }>;
    reveal(id: string, srt?: boolean): Promise<{ ok: boolean }>;
    /** WAV de 16 kHz mono (≤ 25 MB): palabras y frases con sus tiempos. */
    transcribe(wav: Uint8Array, lang?: string, prompt?: string): Promise<{ ok: boolean; words: KrooTimedWord[]; segments: KrooTimedWord[]; text: string; error?: string }>;
    caption(input: { title: string; projectId?: string; transcript?: string; notes?: string }): Promise<{ ok: boolean; caption?: string; hashtags?: string; error?: string }>;
    /** `notify`: la isla debe enseñar el aviso. */
    onNew(cb: (f: KrooExport, notify: boolean) => void): () => void;
  };
  onBriefing(cb: (o: { speak: boolean }) => void): () => void;
  /** El domingo a la hora elegida: toca la revisión semanal. */
  onReview(cb: (o: { speak: boolean }) => void): () => void;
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
    focus(on: boolean): void;
    onSummon(cb: () => void): () => void;
    onSay(cb: (m: { text: string; kicker: string; speak: boolean; key?: string }) => void): () => void;
    onBusy(cb: (busy: boolean) => void): () => void;
  };
  main: {
    /** Vuelve a la isla (oculta la ventana principal con animación). */
    collapse(): void;
    onReveal(cb: () => void): () => void;
    onCollapse(cb: () => void): () => void;
    /** Abre la ventana principal en una sección. */
    go(page: string): void;
    onGo(cb: (page: string) => void): () => void;
  };
}

interface Window {
  kroo?: KrooBridge;
}
