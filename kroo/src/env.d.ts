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
  platform?: string;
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
  setMainSettings(patch: Partial<KrooMainSettings>): Promise<{ settings: KrooMainSettings; hotkey: { ok: boolean; error?: string } }>;
  summon(): void;
  /** Estado del asistente de esta ventana (para que el oído de «KROO» descanse si hay otra ocupada). */
  reportStatus(status: string): void;
  onKeysChanged(cb: () => void): () => void;
  /** Desde el menú de la isla: abrir Ajustes en una sección. */
  onOpenSettings(cb: (section: string) => void): () => void;
  island: {
    /** El ratón entra o sale de la isla (fuera de ella los clics pasan a las ventanas de debajo). */
    hover(over: boolean): void;
    /** Abre la interfaz completa desde la isla. */
    open(): void;
    menu(): void;
    onSummon(cb: () => void): () => void;
    onSay(cb: (text: string) => void): () => void;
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
