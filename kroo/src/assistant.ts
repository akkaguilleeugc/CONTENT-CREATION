// El asistente: conversación con el cerebro (proceso principal), voz y estado para animar a KROO.
import { useSyncExternalStore } from 'react';
import { focus, fmt, phaseLabel } from './focus';
import { kroopyOn } from './kroopy';
import { recording as recMode } from './recording';
import { matchRoutine, routinesForAI, runRoutine, type Routine, type StepResult } from './routines';
import { actions, dayKey, getData, streak, uid } from './store';
import { runTool } from './tools';
import { forSpeech, playAudio, record, speakLocal, speechEpoch, stopSpeaking, type Recording } from './voice';
import { matchWake } from './wake/engine';

export type Status = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'answering' | 'speaking' | 'error';

export interface AssistantState {
  status: Status;
  /** Texto de la respuesta mientras llega. */
  live: string;
  /** Lo último que te ha oído. */
  heard: string;
  /** Herramienta en uso, en palabras. */
  tool: string;
  error: string;
  model: string;
  /** Escucha de seguimiento: KROO acaba de responder y espera unos segundos por si sigues hablando. */
  followUp: boolean;
}

let st: AssistantState = { status: 'idle', live: '', heard: '', tool: '', error: '', model: '', followUp: false };
const subs = new Set<() => void>();
function set(p: Partial<AssistantState>) {
  const prev = st.status;
  st = { ...st, ...p };
  // El oído de «KROO» (en la isla) descansa mientras cualquier ventana está ocupada.
  if (st.status !== prev) window.kroo?.reportStatus?.(st.status);
  subs.forEach((s) => s());
}
export function useAssistant(): AssistantState {
  return useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => st,
  );
}
export const getAssistant = () => st;

export const toolLabel: Record<string, string> = {
  list_tasks: 'Revisando tus tareas',
  add_tasks: 'Creando tareas',
  complete_task: 'Completando la tarea',
  delete_task: 'Borrando la tarea',
  list_habits: 'Revisando tus hábitos',
  check_habit: 'Marcando el hábito',
  add_note: 'Guardando la nota',
  search_notes: 'Buscando en tus notas',
  focus: 'Ajustando el enfoque',
  remember: 'Guardando en mi memoria',
  forget: 'Olvidando',
  set_reminder: 'Programando el recordatorio',
  list_reminders: 'Revisando recordatorios',
  cancel_reminder: 'Cancelando el recordatorio',
  open_website: 'Abriendo el navegador',
  open_app: 'Abriendo la aplicación',
  system_status: 'Comprobando el sistema',
  get_weather: 'Consultando el tiempo',
  web_search: 'Buscando en internet',
  read_clipboard: 'Leyendo lo que has copiado',
  write_clipboard: 'Copiando al portapapeles',
  pc_media: 'Controlando la música',
  now_playing: 'Mirando qué suena',
  plan_day: 'Organizando tu día',
  run_routine: 'Haciendo la rutina',
  save_routine: 'Guardando la rutina',
  clipboard_history: 'Mirando lo que has copiado',
  spend_month: 'Mirando el gasto del mes',
  music_seek: 'Moviendo la canción',
  pc_volume: 'Ajustando el volumen',
  pc_brightness: 'Ajustando el brillo',
  pc_lock: 'Bloqueando el PC',
  pc_screenshot: 'Haciendo una captura',
  pc_settings: 'Abriendo la configuración',
  pc_apps: 'Mirando tus apps abiertas',
  pc_close_app: 'Cerrando la app',
  pc_power: 'Gestionando el apagado',
  files_search: 'Buscando en tus archivos',
  files_recent: 'Mirando tus archivos recientes',
  files_open: 'Abriendo el archivo',
  files_read: 'Leyendo el documento',
  read_notifications: 'Leyendo tus notificaciones',
  kroopy_today: 'Mirando tu día en KROOPY',
  kroopy_tasks: 'Revisando tus tareas de KROOPY',
  kroopy_add_tasks: 'Creando tareas en KROOPY',
  kroopy_update_task: 'Actualizando la tarea',
  kroopy_delete_task: 'Borrando la tarea',
  kroopy_habits: 'Revisando tus hábitos',
  kroopy_check_habit: 'Marcando el hábito',
  kroopy_create_habit: 'Creando el hábito',
  kroopy_update_habit: 'Ajustando el hábito',
  kroopy_ideas: 'Repasando tus ideas',
  kroopy_add_idea: 'Apuntando la idea',
  kroopy_idea_to_project: 'Creando el proyecto',
  kroopy_projects: 'Revisando tus proyectos',
  kroopy_project: 'Leyendo el proyecto',
  kroopy_create_project: 'Creando el proyecto',
  kroopy_update_project: 'Guardando en el proyecto',
  kroopy_calendar: 'Mirando tu calendario',
  kroopy_add_event: 'Añadiendo al calendario',
  kroopy_goals: 'Mirando tus objetivos',
  kroopy_log_time: 'Registrando el tiempo',
  save_idea: 'Guardando la idea',
  reply_notification: 'Preparando la respuesta',
  open_teleprompter: 'Abriendo el teleprompter',
  log_workout: 'Apuntando el entreno',
  workout_stats: 'Mirando tus entrenos',
  weekly_review: 'Repasando tu semana',
  google_calendar: 'Mirando tu Google Calendar',
  google_calendar_add: 'Preparando el evento',
  social_metrics: 'Mirando tus métricas',
  plan_publications: 'Buscando tus mejores huecos',
  recording_mode: 'Modo grabación',
  video_subtitles: 'Haciendo los subtítulos',
  video_caption: 'Escribiendo el copy',
  rest_timer: 'Poniendo el descanso',
  log_body: 'Apuntándolo',
  kroopy_style_samples: 'Leyendo cómo escribes',
};

export const toolDone: Record<string, string> = {
  list_tasks: 'Tareas revisadas',
  add_tasks: 'Tarea creada',
  complete_task: 'Tarea completada',
  delete_task: 'Tarea borrada',
  list_habits: 'Hábitos revisados',
  check_habit: 'Hábito marcado',
  add_note: 'Nota guardada',
  search_notes: 'Notas consultadas',
  focus: 'Enfoque',
  remember: 'Memorizado',
  forget: 'Olvidado',
  set_reminder: 'Recordatorio',
  list_reminders: 'Recordatorios',
  cancel_reminder: 'Recordatorio cancelado',
  open_website: 'Web abierta',
  open_app: 'App abierta',
  system_status: 'Sistema',
  get_weather: 'El tiempo',
  web_search: 'Búsqueda web',
  read_clipboard: 'Portapapeles',
  write_clipboard: 'Portapapeles',
  pc_media: 'Música',
  now_playing: 'Ahora suena',
  plan_day: 'Tu día',
  run_routine: 'Rutina',
  save_routine: 'Rutina',
  clipboard_history: 'Portapapeles',
  spend_month: 'Gasto del mes',
  music_seek: 'Música',
  pc_volume: 'Volumen',
  pc_brightness: 'Brillo',
  pc_lock: 'Bloquear',
  pc_screenshot: 'Captura',
  pc_settings: 'Configuración',
  pc_apps: 'Apps abiertas',
  pc_close_app: 'Cerrar app',
  pc_power: 'Energía',
  files_search: 'Archivos',
  files_recent: 'Archivos',
  files_open: 'Abrir archivo',
  files_read: 'Leer documento',
  read_notifications: 'Notificaciones',
  kroopy_today: 'Tu día',
  kroopy_tasks: 'Tareas',
  kroopy_add_tasks: 'Tarea creada',
  kroopy_update_task: 'Tarea actualizada',
  kroopy_delete_task: 'Tarea borrada',
  kroopy_habits: 'Hábitos',
  kroopy_check_habit: 'Hábito marcado',
  kroopy_create_habit: 'Hábito creado',
  kroopy_update_habit: 'Hábito ajustado',
  kroopy_ideas: 'Ideas',
  kroopy_add_idea: 'Idea guardada',
  kroopy_idea_to_project: 'Proyecto creado',
  kroopy_projects: 'Proyectos',
  kroopy_project: 'Proyecto',
  kroopy_create_project: 'Proyecto creado',
  kroopy_update_project: 'Proyecto actualizado',
  kroopy_calendar: 'Calendario',
  kroopy_add_event: 'Evento añadido',
  kroopy_goals: 'Objetivos',
  kroopy_log_time: 'Tiempo registrado',
  save_idea: 'Idea guardada',
  reply_notification: 'Respuesta copiada',
  open_teleprompter: 'Teleprompter',
  log_workout: 'Entreno apuntado',
  workout_stats: 'Entrenos',
  weekly_review: 'Tu semana',
  google_calendar: 'Google Calendar',
  google_calendar_add: 'Evento preparado',
  social_metrics: 'Métricas',
  plan_publications: 'Publicaciones planificadas',
  recording_mode: 'Modo grabación',
  video_subtitles: 'Subtítulos',
  video_caption: 'Copy',
  rest_timer: 'Descanso',
  log_body: 'Apuntado',
  kroopy_style_samples: 'Tu estilo',
};

// Cada ventana atiende las herramientas de sus propias peticiones.
if (typeof window !== 'undefined' && window.kroo) window.kroo.onToolRequest((name, args) => runTool(name, args ?? {}));

// ---------- contexto para el cerebro ----------

function context(): string {
  const d = getData();
  const s = d.settings;
  const now = new Date();
  const today = dayKey();
  const pending = d.tasks.filter((t) => !t.done);
  const rank = { alta: 0, media: 1, baja: 2 } as const;
  const top = [...pending]
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || rank[a.priority] - rank[b.priority])
    .slice(0, 10)
    .map((t) => `  - [${t.id}] ${t.title} (prioridad ${t.priority}${t.due ? `, para ${t.due}${t.due < today ? ' — VENCIDA' : ''}` : ''})`)
    .join('\n');
  const habits = d.habits.map((h) => `${h.emoji} ${h.name}: ${h.days.includes(today) ? 'hecho' : 'pendiente'}, racha ${streak(h.days)}`).join('; ');
  const f = focus.get();
  const focusToday = d.sessions.filter((x) => x.day === today).reduce((a, x) => a + x.minutes, 0);
  return [
    `Fecha y hora: ${now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${now.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })} (hoy es ${today}).`,
    `Usuario: ${s.name || 'sin nombre'}. Llámalo «${s.address || s.name || 'jefe'}».`,
    s.city ? `Ciudad: ${s.city}.` : 'Ciudad: desconocida.',
    d.memories.length ? `Memoria (lo que sabes del usuario):\n${d.memories.map((m) => `  - ${m.text}`).join('\n')}` : 'Memoria: vacía.',
    // Con KROOPY conectado, las tareas y hábitos de verdad son los de KROOPY (los añade el proceso principal).
    ...(kroopyOn()
      ? []
      : [`Tareas pendientes: ${pending.length}.${top ? '\n' + top : ''}`, `Hábitos de hoy: ${habits || 'ninguno creado'}.`]),
    `Enfoque: ${f.running ? `${phaseLabel[f.phase]} en marcha, quedan ${fmt(f.remaining)}` : 'parado'}; ${focusToday} min de enfoque hoy.`,
    routinesForAI(),
  ]
    .filter(Boolean)
    .join('\n');
}

// ---------- conversación ----------

let currentId: string | null = null;
let recording: Recording | null = null;

export async function ask(text: string, opts: { voice: boolean } = { voice: false }): Promise<string> {
  const q = text.trim();
  if (!q || !window.kroo) return '';
  stopSpeaking();
  if (recording) {
    // Escribir mientras escucha: gana lo escrito.
    recording.cancel();
    recording = null;
  }
  if (currentId) window.kroo.cancelChat(currentId);
  currentId = null;
  // ¿Es la frase de una rutina? Se hace aquí mismo, sin IA (al instante y gratis).
  const routine = matchRoutine(q);
  if (routine) return launchRoutine(routine, { text: q, voice: opts.voice });
  const id = uid();
  currentId = id;
  const history = getData()
    .chat.filter((m) => !m.error)
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.text }));
  actions.pushChat({ role: 'user', text: q });
  set({ status: 'thinking', live: '', tool: '', error: '', heard: opts.voice ? q : st.heard });

  const used = new Set<string>();
  // Con voz, KROO empieza a hablar en cuanto tiene la primera frase (no espera a la respuesta entera).
  const speak = opts.voice || getData().settings.speakReplies ? new Speaker() : null;
  let pending = '';
  const off = window.kroo.onChatEvent((ev) => {
    if (ev.id !== id) return;
    if (ev.type === 'model') set({ model: ev.model });
    if (ev.type === 'delta') {
      set({ status: st.status === 'speaking' ? 'speaking' : 'answering', live: st.live + ev.text, tool: '' });
      if (speak) {
        pending += ev.text;
        const [ready, rest] = splitSentences(pending);
        pending = rest;
        for (const x of ready) speak.push(x);
      }
    }
    // Lo dicho antes de usar una herramienta («Voy a mirarlo…») no se repite después.
    if (ev.type === 'tool' && ev.phase === 'start' && speak && pending.trim()) {
      speak.push(pending);
      pending = '';
    }
    if (ev.type === 'tool' && ev.phase === 'start') {
      used.add(ev.name);
      set({ tool: toolLabel[ev.name] ?? 'Trabajando' });
    }
    if (ev.type === 'tool' && ev.phase !== 'start') set({ tool: '' });
  });

  const s = getData().settings;
  const res = await window.kroo.chat({ id, messages: [...history, { role: 'user', content: q }], context: context(), voice: opts.voice, city: s.city, model: s.model || undefined });
  off();
  if (currentId !== id) {
    speak?.cancel();
    return res.text; // otra pregunta la sustituyó
  }
  currentId = null;

  if (res.error) {
    speak?.cancel();
    actions.pushChat({ role: 'assistant', text: res.error, error: true });
    set({ status: 'error', error: res.error, live: '', tool: '' });
    return '';
  }
  const answer = res.text.trim() || 'Hecho.';
  actions.pushChat({ role: 'assistant', text: answer, tools: [...used] });
  set({ live: '', tool: '' });
  if (speak) {
    // Lo que falte por decir (o la respuesta entera si no llegó por trozos).
    if (pending.trim()) speak.push(pending);
    if (!speak.count) speak.push(answer);
    await speak.done();
    if (st.status === 'speaking' || st.status === 'answering') set({ status: 'idle' });
    if (opts.voice && st.status === 'idle' && speak.finished) void followUp(answer);
  } else set({ status: 'idle' });
  return answer;
}

/** Una rutina (por su frase o con «Probar»): hace los pasos, lo deja escrito en el chat y dice lo que toca. */
export async function launchRoutine(r: Routine, o: { text?: string; voice?: boolean; onStep?: (index: number, res: StepResult | null) => void } = {}): Promise<string> {
  const q = o.text ?? `«${r.phrases[0] ?? r.name}»`;
  actions.pushChat({ role: 'user', text: q });
  set({ status: 'thinking', live: '', tool: `Rutina «${r.name}»`, error: '', heard: o.voice ? q : st.heard });
  const speak = o.voice || getData().settings.speakReplies ? new Speaker() : null;
  const res = await runRoutine(r, { onSay: speak ? (t) => speak.push(t) : undefined, onStep: o.onStep });
  actions.pushChat({ role: 'assistant', text: res.reply, tools: ['run_routine'] });
  set({ live: '', tool: '', ...(speak ? {} : { status: 'idle' as const }) });
  if (speak) {
    if (res.say) speak.push(res.say);
    await speak.done();
    if (st.status === 'thinking' || st.status === 'speaking' || st.status === 'answering') set({ status: 'idle' });
  }
  return res.reply;
}

// ---------- voz frase a frase ----------

/**
 * Corta el texto en frases completas (para empezar a hablar antes). Devuelve [frases listas, resto].
 * No corta en números («3.5»), abreviaturas cortas («p. ej.») ni frases de menos de 25 caracteres (se juntan).
 */
export function splitSentences(text: string): [string[], string] {
  const out: string[] = [];
  let start = 0;
  const re = /([.!?…]+["»”')\]]*)(\s+)|(\n+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const end = m.index + (m[1]?.length ?? 0);
    const piece = text.slice(start, m[3] ? m.index : end);
    const prev = text[m.index - 1] ?? '';
    const next = text[m.index + m[0].length] ?? '';
    // «3.5», «p. ej.», «Sr.»: no es fin de frase.
    if (m[1] === '.' && (/\d/.test(prev) && /\d/.test(next))) continue;
    if (m[1] === '.' && /(^|\s)(p|ej|sr|sra|dr|dra|etc|aprox|vs|núm|pág)$/i.test(text.slice(Math.max(start, m.index - 6), m.index))) continue;
    if (piece.trim().length < 25 && !m[3]) continue;
    if (piece.trim()) out.push(piece.trim());
    start = m.index + m[0].length;
  }
  return [out, text.slice(start)];
}

/**
 * Cola de voz: pide el audio de cada frase mientras suena la anterior y las dice en orden.
 * Solo va una frase por delante: si le cortas, no se ha gastado voz (créditos) en lo que ya no dirá.
 */
class Speaker {
  private epoch = speechEpoch();
  private fetching: Promise<unknown> = Promise.resolve();
  private playing: Promise<void> = Promise.resolve();
  private lastStart: Promise<void> = Promise.resolve();
  private stopped = false;
  count = 0;
  finished = false;
  private get alive() {
    return !this.stopped && this.epoch === speechEpoch();
  }
  push(text: string) {
    const clean = forSpeech(text);
    // Grabando, KROO no habla (se colaría en el vídeo): la respuesta se ve, pero no se oye.
    if (!clean || recMode.isOn() || !window.kroo) return;
    this.count++;
    const s = getData().settings;
    const prevStart = this.lastStart;
    let started = () => {};
    this.lastStart = new Promise<void>((r) => (started = r));
    const audio = (this.fetching = this.fetching.then(async () => {
      await prevStart; // la anterior ya suena (o se saltó)
      return this.alive
        ? window.kroo!.speak(clean, { engine: s.ttsEngine, voice: s.voice, elevenVoice: s.elevenVoice, elevenModel: s.elevenModel }).catch(() => ({ audio: null, engine: 'windows' as const }))
        : null;
    })) as Promise<{ audio: ArrayBuffer | null } | null>;
    this.playing = this.playing.then(async () => {
      const r = await audio;
      started();
      if (!r || !this.alive) return;
      if (st.status !== 'speaking') set({ status: 'speaking' });
      if (r.audio) await playAudio(r.audio);
      else await speakLocal(clean);
    });
  }
  async done() {
    await this.playing;
    this.finished = this.alive && this.count > 0;
  }
  cancel() {
    this.stopped = true;
  }
}

// ---------- escucha de seguimiento ----------

/** Frases que Whisper «oye» en el silencio o el ruido: no cuentan como una pregunta. */
const PHANTOM = /^(gracias( por ver)?|subt[ií]tulos.*|¡?suscr[ií]bete.*|amara\.org.*|m[uú]sica|\.+|…)[.!¡]*$/i;

/** Tras responder por voz, KROO sigue escuchando unos segundos (si preguntó algo, o siempre, según Ajustes). */
async function followUp(answer: string) {
  const mode = getData().settings.followUp ?? 'question';
  if (mode === 'off' || (mode === 'question' && !/\?\s*$/.test(answer.trim())) || recMode.isOn() || recording) return;
  await new Promise((r) => setTimeout(r, 260)); // que se apague el eco del altavoz
  if (getAssistant().status !== 'idle' || recording) return;
  try {
    recording = await record({ waitMs: mode === 'question' ? 6000 : 4500, minVoiceMs: 260 });
  } catch {
    return;
  }
  set({ status: 'listening', error: '', heard: '', live: '', followUp: true });
  const audio = await recording.result;
  recording = null;
  if (getAssistant().status !== 'listening') return;
  if (!audio) return set({ status: 'idle', followUp: false });
  set({ status: 'transcribing', followUp: false });
  const t = await window.kroo!.transcribe(audio);
  if (getAssistant().status !== 'transcribing') return;
  if (t.error || !t.text || PHANTOM.test(t.text.trim())) return set({ status: 'idle', heard: '' });
  set({ heard: t.text });
  void ask(t.text, { voice: true });
}

export function cancel() {
  st.followUp = false;
  if (currentId && window.kroo) window.kroo.cancelChat(currentId);
  currentId = null;
  recording?.cancel();
  recording = null;
  stopSpeaking();
  set({ status: 'idle', live: '', tool: '' });
}

/** Lee un texto en voz alta con la voz elegida (ElevenLabs u OpenAI) o, si no se puede, con Windows. */
export async function say(text: string): Promise<{ engine: string; error?: string }> {
  const clean = forSpeech(text);
  // Grabando, KROO no habla (se colaría en el vídeo): la respuesta se ve, pero no se oye.
  if (!clean || recMode.isOn()) return { engine: 'none' };
  set({ status: 'speaking' });
  const s = getData().settings;
  let out: { engine: string; error?: string } = { engine: 'windows' };
  try {
    const r = window.kroo
      ? await window.kroo.speak(clean, { engine: s.ttsEngine, voice: s.voice, elevenVoice: s.elevenVoice, elevenModel: s.elevenModel })
      : { audio: null, engine: 'windows' as const };
    out = { engine: r.engine, error: 'error' in r ? r.error : undefined };
    if (st.status !== 'speaking') return out; // cancelado mientras se generaba
    if (r.audio) await playAudio(r.audio);
    else await speakLocal(clean);
  } finally {
    if (st.status === 'speaking') set({ status: 'idle' });
  }
  return out;
}

/** Escucha por el micrófono, transcribe y pregunta. Devuelve la respuesta. */
export async function listen(): Promise<string> {
  if (!window.kroo) return '';
  if (recording) {
    recording.stop();
    return '';
  }
  stopSpeaking();
  try {
    recording = await record();
  } catch {
    set({ status: 'error', error: 'No puedo usar el micrófono. Revisa en Windows: Configuración → Privacidad → Micrófono.' });
    return '';
  }
  set({ status: 'listening', error: '', heard: '', live: '', followUp: false });
  const audio = await recording.result;
  recording = null;
  if (!audio) {
    if (st.status === 'listening') set({ status: 'idle' });
    return '';
  }
  set({ status: 'transcribing' });
  const t = await window.kroo.transcribe(audio);
  if (t.error) {
    set({ status: 'error', error: t.error });
    return '';
  }
  if (!t.text) {
    set({ status: 'idle', heard: '' });
    return '';
  }
  set({ heard: t.text });
  return ask(t.text, { voice: true });
}

export const isRecording = () => !!recording;

// ---------- «KROO» por voz ----------

/** Pista para la transcripción: la frase empieza por el nombre del asistente. */
const WAKE_HINT = 'KROO es el nombre del asistente. Ejemplos: «KROO, ¿qué tiempo hace?», «KROO, añade una tarea».';

/** Pista corta para confirmar el «KROO» (vocabulario, sin ejemplos que empujen a «oírlo» donde no está). */
const VERIFY_HINT = 'Nombres propios: KROO, KROOPY.';

/**
 * El oído cree haber oído «KROO»: se confirma en silencio transcribiendo solo ese trozo.
 * Hasta que no se confirma, no suena nada ni cambia nada en pantalla.
 */
export async function verifyWake(wav: ArrayBuffer): Promise<boolean> {
  if (!window.kroo || st.status !== 'idle') return false;
  const s = getData().settings;
  wakeLocal = false;
  // En este PC, sin internet ni coste. Si aún no está preparado (o falla), se comprueba con OpenAI como antes.
  if (s.wakeVerify !== 'openai') {
    const r = await window.kroo.wakeLocal.verify(wav, s.wakeSensitivity).catch(() => null);
    if (r?.ok) {
      wakeLocal = r.match;
      return r.match && st.status === 'idle';
    }
  }
  const t = await window.kroo.transcribe(wav, VERIFY_HINT);
  if (t.error || !t.text) return false;
  return !!matchWake(t.text);
}

/** El último «KROO» se confirmó en este PC (y no con OpenAI): la transcripción de la frase hace de segunda comprobación. */
let wakeLocal = false;

/** ¿La primera palabra se parece a «KROO» aunque la transcripción la escriba rara («Pru», «Grou»…)? */
function nearWake(text: string) {
  const w = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^[^a-z]+/, '')
    .split(/[^a-z]+/)[0];
  return !!w && w.length <= 5 && /^[kcgqpt]?[rl]?[ouw]+[uwh]?$/.test(w) && /[rl]|^k/.test(w);
}

/** Se ha oído «KROO»: KROO te escucha (la grabación la hace el oído). */
export function wakeHeard() {
  stopSpeaking();
  if (currentId && window.kroo) window.kroo.cancelChat(currentId);
  currentId = null;
  set({ status: 'listening', heard: '', live: '', error: '', tool: '', followUp: false });
}

/**
 * Lo que dijiste tras «KROO». Se transcribe y, si de verdad empezaba por «KROO», se responde con tu voz.
 * Si no lo era (falsa alarma), KROO vuelve a esperar sin decir nada.
 */
export async function wakeUtterance(wav: ArrayBuffer | null): Promise<string> {
  if (!wav || !window.kroo) {
    if (st.status === 'listening' && !recording) set({ status: 'idle' });
    return '';
  }
  set({ status: 'transcribing' });
  const t = await window.kroo.transcribe(wav, WAKE_HINT);
  if (st.status !== 'transcribing') return ''; // cancelado mientras tanto
  if (t.error) {
    set({ status: 'error', error: t.error });
    return '';
  }
  let m = matchWake(t.text);
  if (wakeLocal) {
    // Confirmado en este PC: si la frase no empieza por «KROO» (ni algo parecido), era una falsa alarma.
    // No se contesta y el modelo local aprende de ella; si sí lo era, aprende también del acierto.
    wakeLocal = false;
    if (!m && nearWake(t.text)) m = { rest: t.text.trim().replace(/^[^\s,.:;!?]+[\s,.:;!¡?¿-]*/, '') };
    if (t.text.trim()) void window.kroo.wakeLocal.learn(m ? 'pos' : 'neg');
  } else if (!m && t.text.trim()) {
    // Ya se confirmó con OpenAI que empezaba por «KROO»: si la transcripción larga lo escribe raro, se usa la frase entera.
    m = { rest: t.text.trim() };
  }
  if (!m) {
    set({ status: 'idle', heard: '' });
    return '';
  }
  if (m.rest.replace(/[^\p{L}\p{N}]/gu, '').length < 2) {
    // Solo «KROO»: contesta y escucha la orden.
    const s = getData().settings;
    const who = s.address || s.name;
    await say(who ? `¿Sí, ${who}?` : '¿Sí?');
    if (getAssistant().status !== 'idle') return '';
    return listen();
  }
  set({ heard: m.rest });
  return ask(m.rest, { voice: true });
}
