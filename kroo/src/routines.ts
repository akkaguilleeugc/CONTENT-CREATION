// Rutinas: dices una frase («modo grabar») y KROO hace varias cosas seguidas.
// Se reconocen aquí mismo, sin pasar por la IA: van al instante y no gastan nada.
import { useSyncExternalStore } from 'react';
import { focus } from './focus';
import { getKroopy, kroopyOn } from './kroopy';
import { control, getMusic } from './music';
import { recording } from './recording';
import { makePlan, hm } from './dayplan';
import { actions, dayKey, getData, subscribe, uid } from './store';

export type StepType = 'open_app' | 'open_web' | 'close_app' | 'music' | 'volume' | 'focus' | 'recording' | 'plan_day' | 'lock' | 'reminder' | 'say' | 'summary';

/** Un paso. Según el tipo usa `text` (app, web, frase), `n` (volumen, minutos) o `action`. */
export interface Step {
  type: StepType;
  text?: string;
  n?: number;
  action?: string;
}

export interface Routine {
  id: string;
  name: string;
  /** Frases que la lanzan (además del nombre). */
  phrases: string[];
  steps: Step[];
  on: boolean;
  createdAt: number;
  lastRun?: number;
  /** De qué plantilla viene (para no ofrecerla otra vez). */
  template?: string;
}

export const STEP_TYPES: { type: StepType; label: string; field?: 'text' | 'n'; placeholder?: string; actions?: { id: string; label: string }[] }[] = [
  { type: 'open_app', label: 'Abrir una app', field: 'text', placeholder: 'OBS Studio, Spotify, CapCut…' },
  { type: 'open_web', label: 'Abrir una web', field: 'text', placeholder: 'kroopy.es, studio.youtube.com…' },
  { type: 'close_app', label: 'Cerrar una app', field: 'text', placeholder: 'Discord, WhatsApp…' },
  {
    type: 'music',
    label: 'Música',
    actions: [
      { id: 'pause', label: 'Pausar' },
      { id: 'play', label: 'Reproducir' },
      { id: 'next', label: 'Siguiente' },
    ],
  },
  { type: 'volume', label: 'Volumen', field: 'n', placeholder: '0–100' },
  {
    type: 'focus',
    label: 'Enfoque',
    actions: [
      { id: 'start', label: 'Empezar' },
      { id: 'stop', label: 'Parar' },
    ],
  },
  {
    type: 'recording',
    label: 'Modo grabación',
    actions: [
      { id: 'start', label: 'Empezar' },
      { id: 'stop', label: 'Terminar' },
    ],
  },
  { type: 'plan_day', label: 'Organizar el día' },
  { type: 'lock', label: 'Bloquear el PC' },
  { type: 'reminder', label: 'Aviso dentro de…', field: 'text', placeholder: '¿Qué tal el entreno? Apúntalo' },
  { type: 'say', label: 'Decir una frase', field: 'text', placeholder: '¡A por ello, {nombre}!' },
  { type: 'summary', label: 'Resumen del día' },
];
export const stepMeta = (t: StepType) => STEP_TYPES.find((x) => x.type === t) ?? STEP_TYPES[0];

/** Pasos con sus valores por defecto al añadirlos en el editor. */
export function newStep(type: StepType): Step {
  if (type === 'music') return { type, action: 'pause' };
  if (type === 'volume') return { type, n: 30 };
  if (type === 'focus') return { type, action: 'start', n: 50 };
  if (type === 'recording') return { type, action: 'start' };
  if (type === 'reminder') return { type, text: '', n: 60 };
  return { type, text: '' };
}

const host = (u: string) =>
  u
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/.*$/, '');
const q = (s?: string) => `«${(s ?? '').trim()}»`;

/** «Abrir OBS Studio», «Volumen al 30 %», «Aviso en 90 min: …». */
export function describeStep(s: Step): string {
  switch (s.type) {
    case 'open_app':
      return `Abrir ${s.text?.trim() || 'una app'}`;
    case 'open_web':
      return `Abrir ${host(s.text ?? '') || 'una web'}`;
    case 'close_app':
      return `Cerrar ${s.text?.trim() || 'una app'}`;
    case 'music':
      return s.action === 'play' ? 'Poner la música' : s.action === 'next' ? 'Siguiente canción' : 'Pausar la música';
    case 'volume':
      return `Volumen al ${clampVol(s.n)} %`;
    case 'focus':
      return s.action === 'stop' ? 'Parar el enfoque' : `Enfoque de ${clampMin(s.n, 50)} min`;
    case 'recording':
      return s.action === 'stop' ? 'Terminar de grabar' : 'Empezar a grabar';
    case 'plan_day':
      return 'Organizar el día';
    case 'lock':
      return 'Bloquear el PC';
    case 'reminder':
      return `Aviso en ${clampMin(s.n, 60)} min${s.text?.trim() ? `: ${q(s.text)}` : ''}`;
    case 'say':
      return `Decir ${q(s.text)}`;
    case 'summary':
      return 'Resumen del día';
  }
}

const clampVol = (n?: number) => Math.max(0, Math.min(100, Math.round(Number(n ?? 30) || 0)));
const clampMin = (n: number | undefined, d: number) => Math.max(1, Math.min(600, Math.round(Number(n ?? d) || d)));

// ---------- plantillas ----------

export const TEMPLATES: (Omit<Routine, 'id' | 'createdAt' | 'on'> & { about: string })[] = [
  {
    template: 'grabar',
    name: 'Modo grabar',
    about: 'Pausa la música, baja el volumen y empieza el modo grabación (KROO se calla y cuenta los minutos).',
    phrases: ['a grabar', 'vamos a grabar'],
    steps: [
      { type: 'music', action: 'pause' },
      { type: 'volume', n: 20 },
      { type: 'say', text: 'Silencio, se rueda. Te aviso al terminar.' },
      { type: 'recording', action: 'start' },
    ],
  },
  {
    template: 'gym',
    name: 'Me voy al gym',
    about: 'Para el enfoque, pausa la música, bloquea el PC y te pregunta a la vuelta cómo fue para apuntarlo.',
    phrases: ['me voy al gimnasio', 'modo gym'],
    steps: [
      { type: 'focus', action: 'stop' },
      { type: 'music', action: 'pause' },
      { type: 'reminder', text: '¿Qué tal el entreno? Dímelo y lo apunto', n: 90 },
      { type: 'say', text: '¡A por ello, {nombre}! A la vuelta me cuentas.' },
      { type: 'lock' },
    ],
  },
  {
    template: 'trabajo',
    name: 'Empezar a trabajar',
    about: 'Te organiza el día y arranca una sesión de enfoque de 50 minutos.',
    phrases: ['a trabajar', 'modo trabajo'],
    steps: [{ type: 'plan_day' }, { type: 'focus', action: 'start', n: 50 }],
  },
  {
    template: 'fin',
    name: 'Fin del día',
    about: 'Para el enfoque y la música y te dice lo que has hecho hoy.',
    phrases: ['he terminado por hoy', 'buenas noches'],
    steps: [{ type: 'focus', action: 'stop' }, { type: 'recording', action: 'stop' }, { type: 'music', action: 'pause' }, { type: 'summary' }],
  },
];

export const fromTemplate = (t: (typeof TEMPLATES)[number]): Routine => ({
  id: uid(),
  name: t.name,
  phrases: [...t.phrases],
  steps: t.steps.map((s) => ({ ...s })),
  on: true,
  createdAt: Date.now(),
  template: t.template,
});

// ---------- guardar ----------

let seeded: Routine[] | null = null;
/** Tus rutinas. La primera vez son las plantillas (y se guardan en cuanto cambias algo). */
export function getRoutines(): Routine[] {
  const r = getData().routines;
  if (r) return r;
  return (seeded ??= TEMPLATES.map(fromTemplate));
}
export function useRoutines(): Routine[] {
  return useSyncExternalStore(subscribe, getRoutines);
}
const save = (list: Routine[]) => actions.setRoutines(list);

export function saveRoutine(r: Routine) {
  const list = getRoutines();
  save(list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r]);
}
export function removeRoutine(id: string) {
  save(getRoutines().filter((x) => x.id !== id));
}
export function toggleRoutine(id: string, on: boolean) {
  save(getRoutines().map((x) => (x.id === id ? { ...x, on } : x)));
}

/** Limpia lo que llega del editor o de la IA: textos cortos, números en rango, tipos conocidos. */
export function cleanRoutine(r: { name?: string; phrases?: string[]; steps?: Step[] }): { name: string; phrases: string[]; steps: Step[] } {
  const name = String(r.name ?? '')
    .trim()
    .slice(0, 40);
  const phrases = [...new Set((r.phrases ?? []).map((p) => String(p).trim().slice(0, 60)).filter((p) => p && norm(p) !== norm(name)))].slice(0, 6);
  const steps = (r.steps ?? [])
    .filter((s) => s && STEP_TYPES.some((t) => t.type === s.type))
    .slice(0, 12)
    .map((s): Step => {
      const m = stepMeta(s.type);
      const out: Step = { type: s.type };
      if (m.field === 'text' || s.type === 'reminder') out.text = String(s.text ?? '').slice(0, s.type === 'open_web' ? 300 : 160);
      if (s.type === 'volume') out.n = clampVol(s.n);
      if (s.type === 'focus' || s.type === 'reminder') out.n = clampMin(s.n, s.type === 'focus' ? 50 : 60);
      if (m.actions) out.action = m.actions.some((a) => a.id === s.action) ? s.action : m.actions[0].id;
      return out;
    })
    .filter((s) => !['open_app', 'open_web', 'close_app', 'say'].includes(s.type) || !!s.text?.trim());
  return { name, phrases, steps };
}

// ---------- reconocer la frase ----------

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const LEAD = /^(?:(?:oye|hey|eh|vale|venga|ok|okay|bueno|kroo|crew|por favor)\s+)+/;
const TAIL = /(?:\s+(?:por favor|kroo|ya|ahora|gracias))+$/;
const VERB = /^(?:activa(?:r)?|pon(?:me)?|empieza|empezar|lanza|ejecuta|inicia|arranca|haz)\s+(?:la\s+rutina\s+|el\s+modo\s+|rutina\s+)?/;

/**
 * ¿Lo que has dicho es la frase de una rutina? Solo si coincide (sin contar «oye KROO», «por favor», «ya»…):
 * «vamos a grabar el viernes» no lanza «vamos a grabar».
 */
export function matchRoutine(text: string, list = getRoutines()): Routine | null {
  const t = norm(text).replace(LEAD, '').replace(TAIL, '').trim();
  if (!t || t.length > 80) return null;
  const tries = new Set([t, t.replace(VERB, ''), t.replace(/^rutina\s+/, '')]);
  for (const r of list) {
    if (!r.on || !r.steps.length) continue;
    const keys = [r.name, ...r.phrases].map(norm).filter(Boolean);
    if (keys.some((k) => tries.has(k))) return r;
  }
  return null;
}

/** Para la IA: la rutina por nombre o frase, aunque no sea exacta. */
export function findRoutine(name: string, list = getRoutines()): Routine | null {
  const n = norm(name);
  if (!n) return null;
  return (
    matchRoutine(name, list) ??
    list.find((r) => norm(r.name) === n) ??
    list.find((r) => norm(r.name).includes(n) || r.phrases.some((p) => norm(p).includes(n))) ??
    list.find((r) => n.includes(norm(r.name))) ??
    null
  );
}

// ---------- ejecutar ----------

export interface StepResult {
  step: Step;
  ok: boolean;
  text: string;
}
export interface RunResult {
  ok: boolean;
  results: StepResult[];
  /** Lo que KROO dice en voz alta. */
  say: string;
  /** Lo que queda escrito en el chat. */
  reply: string;
}

const who = () => {
  const s = getData().settings;
  return s.address || s.name || 'jefe';
};
const fill = (t: string) => t.replace(/\{nombre\}/gi, who());

/** Lo que has hecho hoy, en una frase: tareas, minutos creando y el gym. */
export function daySummary(): string {
  const d = getData();
  const today = dayKey();
  const kp = kroopyOn() ? getKroopy().snap : null;
  const done = kp
    ? kp.tasks.filter((t) => t.status === 'done' && (t.completedAt ?? '').slice(0, 10) === today).length
    : d.tasks.filter((t) => t.done && t.doneAt && dayKey(new Date(t.doneAt)) === today).length;
  const minutes = Math.max(
    kp?.minutesToday ?? 0,
    d.sessions.filter((x) => x.day === today).reduce((a, x) => a + x.minutes, 0),
  );
  const gym = kp ? kp.habits.some((h) => h.gym && h.recent.includes(today)) : d.habits.some((h) => /gym|gimnasio|entren/i.test(h.name) && h.days.includes(today));
  const parts = [done ? `${done} ${done === 1 ? 'tarea hecha' : 'tareas hechas'}` : '', minutes ? `${minutes} min creando` : '', gym ? 'gym hecho' : ''].filter(Boolean);
  if (!parts.length) return 'Hoy no he visto tareas hechas ni tiempo apuntado. Mañana más y mejor.';
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : parts[0];
  return `Hoy: ${list}. Buen trabajo, ${who()}.`;
}

const pcAct = async (name: Parameters<NonNullable<typeof window.kroo>['pc']['action']>[0], arg?: unknown): Promise<KrooPcResult> => {
  const r = await window.kroo?.pc.action(name, arg);
  return r ?? { ok: false, error: 'No disponible.' };
};
const err = (r: { error?: unknown } | null | undefined, d = 'No se pudo.') => String(r?.error ?? d);

export async function runStep(s: Step): Promise<StepResult> {
  const done = (ok: boolean, text: string): StepResult => ({ step: s, ok, text });
  try {
    switch (s.type) {
      case 'open_app': {
        const r = await pcAct('open_app', { name: s.text ?? '', by: 'kroo' });
        return r.ok ? done(true, `Abierto ${String(r.opened ?? s.text)}`) : done(false, `${s.text}: ${err(r)}`);
      }
      case 'open_web': {
        const r = await pcAct('open_web', { url: s.text ?? '', by: 'kroo' });
        return r.ok ? done(true, `Abierto ${host(String(r.opened ?? s.text))}`) : done(false, `${s.text}: ${err(r)}`);
      }
      case 'close_app': {
        const r = await pcAct('close', s.text ?? '');
        return r.ok ? done(true, `Cerrado ${String(r.closed ?? s.text)}`) : done(false, `Cerrar ${s.text}: ${err(r)}`);
      }
      case 'music': {
        const np = getMusic().np;
        if (s.action === 'next') {
          const ok = np ? await control('next') : (await pcAct('media', 'next')).ok;
          return done(ok, ok ? 'Siguiente canción' : 'No pude pasar de canción');
        }
        const want = s.action === 'play' ? 'playing' : 'paused';
        if (np && (np.status === 'playing') === (want === 'playing')) return done(true, want === 'playing' ? 'La música ya sonaba' : 'Música en pausa');
        if (!np && want === 'paused') return done(true, 'No sonaba nada');
        const ok = np ? await control('toggle') : (await pcAct('media', 'play_pause')).ok;
        return done(ok, ok ? (want === 'playing' ? 'Música en marcha' : 'Música en pausa') : 'No pude controlar la música');
      }
      case 'volume': {
        const r = await pcAct('volume', { action: 'set', level: clampVol(s.n) });
        return r.ok ? done(true, `Volumen al ${clampVol(s.n)} %`) : done(false, `Volumen: ${err(r)}`);
      }
      case 'focus': {
        const f = focus.get();
        if (s.action === 'stop') {
          if (!f.running && f.remaining === f.total && f.phase === 'focus') return done(true, 'El enfoque ya estaba parado');
          if (f.phase === 'focus' && f.running) focus.skip(); // si llevabas 5 min o más, cuentan
          focus.setPhase('focus');
          return done(true, 'Enfoque parado');
        }
        const min = clampMin(s.n, 50);
        if (f.running && f.phase === 'focus') return done(true, 'El enfoque ya estaba en marcha');
        actions.setSettings({ focusMin: min });
        focus.setPhase('focus');
        focus.start();
        return done(true, `Enfoque de ${min} min en marcha`);
      }
      case 'recording': {
        if (s.action === 'stop') {
          const e = await recording.stop();
          return done(true, e ? `Grabación terminada (${e.minutes} min)` : 'No estabas grabando');
        }
        if (recording.isOn()) return done(true, 'Ya estabas grabando');
        await recording.start({});
        return done(true, 'Modo grabación en marcha');
      }
      case 'plan_day': {
        const p = makePlan();
        const first = p.blocks.find((b) => !b.fixed && b.kind !== 'meal');
        return done(true, first ? `Día organizado: empiezas con «${first.title}» a las ${hm(first.start)}` : p.note || 'Hoy no queda nada pendiente');
      }
      case 'lock': {
        // Al final de todo (si bloqueas antes, no oyes lo que dice KROO).
        const r = await pcAct('lock');
        return r.ok ? done(true, 'PC bloqueado') : done(false, `Bloquear: ${err(r)}`);
      }
      case 'reminder': {
        const min = clampMin(s.n, 60);
        const text = fill(s.text?.trim() || 'Aviso de tu rutina');
        const r = await window.kroo?.addReminder(text, Date.now() + min * 60_000);
        return r?.ok ? done(true, `Aviso en ${min} min`) : done(false, `Aviso: ${err(r)}`);
      }
      case 'say':
        return done(true, fill(s.text ?? ''));
      case 'summary':
        return done(true, daySummary());
    }
  } catch (e) {
    return done(false, `${describeStep(s)}: ${String((e as Error)?.message ?? e).slice(0, 100)}`);
  }
  return done(false, 'Paso desconocido');
}

let running = false;
/**
 * Hace los pasos en orden. Si uno falla, sigue con los demás (y lo cuenta). Bloquear el PC va siempre al final.
 * Con `onSay`, lo que KROO tiene que decir se dice en su momento (antes de empezar a grabar, por ejemplo).
 */
export async function runRoutine(r: Routine, o: { onSay?: (text: string) => void; onStep?: (index: number, res: StepResult | null) => void } = {}): Promise<RunResult> {
  if (running) return { ok: false, results: [], say: 'Espera, aún estoy con otra rutina.', reply: 'Espera, aún estoy con otra rutina.' };
  running = true;
  const results: StepResult[] = [];
  let said = false;
  try {
    const steps = [...r.steps.filter((s) => s.type !== 'lock'), ...r.steps.filter((s) => s.type === 'lock')];
    for (const s of steps) {
      const i = r.steps.indexOf(s);
      o.onStep?.(i, null);
      if (s.type === 'lock' && said) await new Promise((res) => setTimeout(res, 2500)); // que dé tiempo a oír a KROO
      const x = await runStep(s);
      results.push(x);
      o.onStep?.(i, x);
      if (x.ok && (s.type === 'say' || s.type === 'summary') && x.text && o.onSay) {
        o.onSay(x.text);
        said = true;
      }
    }
  } finally {
    running = false;
  }
  saveRoutine({ ...(getRoutines().find((x) => x.id === r.id) ?? r), lastRun: Date.now() });
  const failed = results.filter((x) => !x.ok);
  const spoken = results.filter((x) => x.ok && (x.step.type === 'say' || x.step.type === 'summary')).map((x) => x.text);
  const actionsDone = results.filter((x) => x.step.type !== 'say' && x.step.type !== 'summary');
  const fails = failed.length ? `No pude ${failed.length === 1 ? 'hacer una cosa' : `hacer ${failed.length} cosas`}: ${failed.map((x) => x.text).join('; ')}.` : '';
  const say = [said ? '' : spoken.length ? spoken.join(' ') : `${r.name}: listo.`, fails].filter(Boolean).join(' ');
  const reply = [
    `**${r.name}** ${failed.length ? `· ${results.length - failed.length} de ${results.length} hechos` : '✓'}`,
    ...actionsDone.map((x) => `- ${x.ok ? '' : '✗ '}${x.text}`),
    ...spoken,
  ].join('\n');
  return { ok: failed.length === 0, results, say, reply };
}

/** Para el contexto de la IA: qué rutinas hay y con qué frase se lanzan. */
export function routinesForAI(): string {
  const list = getRoutines().filter((r) => r.on);
  if (!list.length) return '';
  return `Rutinas (se lanzan diciendo su frase; con otras palabras usa run_routine): ${list.map((r) => `${r.name} («${r.phrases.slice(0, 2).join('», «') || r.name}»: ${r.steps.map(describeStep).join(', ')})`).join('; ')}.`;
}
