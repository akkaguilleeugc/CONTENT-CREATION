/* Routines: say a phrase («recording mode») and KROO does several things in a row.
   They are recognised here, on the device, before anything is sent to the AI: instant and free.
   Kept in Settings (so they sync between your devices). Until you change them, the templates apply. */
import { addMinutes } from 'date-fns';
import { newTask } from '@/lib/factories';
import { startFocus, stopFocus, useFocusTimer } from '@/lib/focusTimer';
import { $t } from '@/lib/i18n';
import { habitScheduledOn } from '@/lib/metrics';
import { modePhrase } from '@/lib/modes';
import { findMode, getModes, playMode, ready, togglePlay, useMusic } from '@/lib/music';
import { useStore } from '@/lib/store';
import type { MusicMode, Routine, RoutineStep, RoutineStepType, WorkActivity } from '@/lib/types';
import { fmtMinutes, toDateStr, todayStr, uid } from '@/lib/utils';
import { daySummary } from './briefing';

export const PAGES: { to: string; label: () => string }[] = [
  { to: '/', label: () => $t('Overview') },
  { to: '/ideas', label: () => $t('My Ideas') },
  { to: '/studio', label: () => $t('Content Studio') },
  { to: '/calendar', label: () => $t('Calendar') },
  { to: '/tasks', label: () => $t('Tasks') },
  { to: '/trackers', label: () => $t('Trackers') },
  { to: '/gym', label: () => $t('Gym') },
  { to: '/analytics', label: () => $t('Analytics') },
  { to: '/ai', label: () => 'KROOPY AI' },
];
const pageLabel = (to?: string) => PAGES.find((p) => p.to === to)?.label() ?? to ?? '';

export const STEP_TYPES: { type: RoutineStepType; label: () => string; field?: 'text' | 'page' | 'n'; actions?: boolean }[] = [
  { type: 'open_page', label: () => $t('Open a KROOPY section'), field: 'page' },
  { type: 'open_web', label: () => $t('Open a website'), field: 'text' },
  { type: 'focus', label: () => $t('Focus timer'), actions: true },
  { type: 'workout', label: () => $t('Start a workout') },
  { type: 'task', label: () => $t('Create a task'), field: 'text' },
  { type: 'habit', label: () => $t('Tick a habit'), field: 'text' },
  { type: 'reminder', label: () => $t('Remind me in…'), field: 'text' },
  { type: 'plan_day', label: () => $t('Organise my day') },
  { type: 'summary', label: () => $t('Summary of my day') },
  { type: 'say', label: () => $t('Say a phrase'), field: 'text' },
  { type: 'music', label: () => $t('Music'), actions: true },
];
export const stepMeta = (t: RoutineStepType) => STEP_TYPES.find((x) => x.type === t) ?? STEP_TYPES[0]!;

export function newStep(type: RoutineStepType): RoutineStep {
  if (type === 'open_page') return { type, text: '/studio' };
  if (type === 'focus') return { type, action: 'start', n: 50 };
  if (type === 'reminder') return { type, text: '', n: 60 };
  if (type === 'workout' || type === 'plan_day' || type === 'summary') return { type };
  if (type === 'music') return { type, action: 'start', text: (getModes().find(ready) ?? getModes()[0])?.id ?? 'm-focus' };
  return { type, text: '' };
}

const clampMin = (n: number | undefined, d: number) => Math.max(1, Math.min(600, Math.round(Number(n ?? d) || d)));
const host = (u: string) =>
  u
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/.*$/, '');

export function describeStep(s: RoutineStep): string {
  switch (s.type) {
    case 'open_page':
      return $t('Open {page}', { page: pageLabel(s.text) });
    case 'open_web':
      return $t('Open {page}', { page: host(s.text ?? '') || $t('a website') });
    case 'focus':
      return s.action === 'stop' ? $t('Stop the focus timer') : $t('Focus for {n} min', { n: clampMin(s.n, 50) });
    case 'workout':
      return $t('Start a workout');
    case 'task':
      return $t('Task: «{t}»', { t: s.text?.trim() ?? '' });
    case 'habit':
      return $t('Tick «{t}»', { t: s.text?.trim() ?? '' });
    case 'reminder':
      return s.text?.trim() ? $t('Reminder in {n} min: «{t}»', { n: clampMin(s.n, 60), t: s.text.trim() }) : $t('Reminder in {n} min', { n: clampMin(s.n, 60) });
    case 'plan_day':
      return $t('Organise my day');
    case 'summary':
      return $t('Summary of my day');
    case 'say':
      return $t('Say «{t}»', { t: s.text?.trim() ?? '' });
    case 'music':
      return s.action === 'stop' ? $t('Pause the music') : $t('Play «{m}»', { m: findMode(s.text)?.name ?? $t('Music') });
  }
}

/* ── templates ── */
export const templates = (): (Omit<Routine, 'id' | 'on'> & { about: string })[] => [
  {
    template: 'record',
    name: $t('Recording mode'),
    about: $t('Starts the focus timer as «Recording» (it counts as minutes creating) and opens the Studio.'),
    phrases: [$t('let’s record'), $t('time to record')],
    steps: [{ type: 'music', action: 'stop' }, { type: 'focus', action: 'start', n: 60, text: 'recording' }, { type: 'open_page', text: '/studio' }, { type: 'say', text: $t('Quiet on set. I’m counting the minutes; say «end of the day» when you finish.') }],
  },
  {
    template: 'gym',
    name: $t('Off to the gym'),
    about: $t('Stops the focus timer, opens today’s workout and reminds you to log it in 90 minutes.'),
    phrases: [$t('gym mode'), $t('I’m going to the gym')],
    steps: [{ type: 'focus', action: 'stop' }, { type: 'workout' }, { type: 'reminder', n: 90, text: $t('How was the workout? Tell KROO and it logs it') }, { type: 'say', text: $t('Go for it, {name}! Tell me how it went.') }],
  },
  {
    template: 'work',
    name: $t('Start working'),
    about: $t('Organises your day and starts a 50-minute focus session.'),
    phrases: [$t('work mode'), $t('let’s get to work')],
    steps: [{ type: 'focus', action: 'start', n: 50 }, { type: 'plan_day' }],
  },
  {
    template: 'end',
    name: $t('End of the day'),
    about: $t('Stops the focus timer and tells you what you did today.'),
    phrases: [$t('I’m done for today'), $t('good night')],
    steps: [{ type: 'focus', action: 'stop' }, { type: 'music', action: 'stop' }, { type: 'summary' }],
  },
];
export const fromTemplate = (t: ReturnType<typeof templates>[number]): Routine => ({
  id: uid(),
  name: t.name,
  phrases: [...t.phrases],
  steps: t.steps.map((s) => ({ ...s })),
  on: true,
  template: t.template,
});

let seeded: { lang: string; list: Routine[] } | null = null;
/** Your routines (the templates until you change something). */
export function getRoutines(): Routine[] {
  const r = useStore.getState().settings.kroo?.routines;
  if (r) return r;
  const lang = document.documentElement.lang || 'x';
  if (!seeded || seeded.lang !== lang) seeded = { lang, list: templates().map(fromTemplate) };
  return seeded.list;
}
export function saveRoutines(list: Routine[]) {
  const s = useStore.getState();
  s.setSettings({ kroo: { ...s.settings.kroo, routines: list } });
}

/** Tidies what comes from the editor: short texts, numbers in range, known step types. */
export function cleanRoutine(r: Routine): Routine {
  const name = r.name.trim().slice(0, 40);
  const phrases = [...new Set(r.phrases.map((p) => p.trim().slice(0, 60)).filter((p) => p && norm(p) !== norm(name)))].slice(0, 6);
  const steps = r.steps
    .filter((s) => STEP_TYPES.some((t) => t.type === s.type))
    .slice(0, 10)
    .map((s): RoutineStep => {
      const out: RoutineStep = { type: s.type };
      if (s.text !== undefined) out.text = String(s.text).slice(0, s.type === 'open_web' ? 300 : 160);
      if (s.type === 'focus' || s.type === 'reminder') out.n = clampMin(s.n, s.type === 'focus' ? 50 : 60);
      if (s.type === 'focus' || s.type === 'music') out.action = s.action === 'stop' ? 'stop' : 'start';
      return out;
    })
    .filter((s) => !['open_web', 'task', 'habit', 'say'].includes(s.type) || !!s.text?.trim())
    .filter((s) => s.type !== 'music' || s.action === 'stop' || !!s.text);
  return { ...r, name, phrases, steps };
}

/* ── recognising the phrase ── */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const LEAD = /^(?:(?:oye|hey|eh|vale|venga|ok|okay|bueno|kroo|crew|cru|por favor|please|ei|olha)\s+)+/;
const TAIL = /(?:\s+(?:por favor|please|kroo|ya|ahora|now|gracias|thanks|obrigad[oa]|agora))+$/;
const VERB = /^(?:activa(?:r)?|pon(?:me)?|empieza|empezar|lanza|ejecuta|inicia|arranca|haz|start|run|activate|ativa(?:r)?|come[cç]a(?:r)?)\s+(?:la\s+rutina\s+|el\s+modo\s+|rutina\s+|the\s+routine\s+|routine\s+|a\s+rotina\s+|o\s+modo\s+)?/;

/** Is what you said a routine's phrase? Only if it matches as a whole (ignoring «hey KROO», «please»…):
    «let’s record on Friday» doesn't start «let’s record». */
export function matchRoutine(text: string, list = getRoutines()): Routine | null {
  const t = norm(text).replace(LEAD, '').replace(TAIL, '').trim();
  if (!t || t.length > 80) return null;
  const tries = new Set([t, t.replace(VERB, ''), t.replace(/^(?:rutina|routine|rotina)\s+/, '')]);
  for (const r of list) {
    if (!r.on || !r.steps.length) continue;
    const keys = [r.name, ...r.phrases].map(norm).filter(Boolean);
    if (keys.some((k) => tries.has(k))) return r;
  }
  return null;
}

/* ── music modes: «KROO, study mode» switches a mode on (timer + playlist), «stop the mode» off ── */
const STOP_VERB = '(?:termina(?:r)?|acaba(?:r)?|para(?:r)?|deten(?:er)?|desactiva(?:r)?|quita(?:r)?|sal(?:ir)?|finaliza(?:r)?|cierra(?:r)?|fin|stop|end|exit|finish|close|quit|turn off|encerra(?:r)?|sai(?:r)?|fecha(?:r)?|desliga(?:r)?|fim)';
const STOP_THE = '(?:(?:el|del|de|este|ese|o|do|desse|deste|the|this|my)\\s+)?';
const STOP_MODE = new RegExp(`^${STOP_VERB}\\s+${STOP_THE}(?:modo|mode)\\b\\s*(?:(?:de|do|da)\\s+)?(.*)$`);
/** «end study mode», «stop the workout mode»: the name before the word. */
const STOP_NAMED = new RegExp(`^${STOP_VERB}\\s+${STOP_THE}(.+)$`);

/** Everything a mode answers to: its name, «<name> mode» in any of the app's languages, your phrases. */
export function modeKeys(m: MusicMode): string[] {
  const n = norm(m.name);
  if (!n) return [];
  return [...new Set([n, `modo ${n}`, `modo de ${n}`, `modo do ${n}`, `${n} mode`, `mode ${n}`, norm(modePhrase(m)), ...(m.phrases ?? []).map(norm)].filter(Boolean))];
}

export type ModeCommand = { kind: 'start'; mode: MusicMode; minutes?: number } | { kind: 'stop'; mode?: MusicMode };

/** «… 25 minutos», «… de una hora», «… for half an hour» at the end → minutes (and what's left). */
const WORD_MIN: [RegExp, number][] = [
  [/\b(?:media hora|half an hour|meia hora)$/, 30],
  [/\b(?:una hora|an hour|one hour|uma hora)$/, 60],
  [/\b(?:hora y media|an hour and a half|uma hora e meia)$/, 90],
  [/\b(?:dos horas|two hours|duas horas)$/, 120],
];
function takeMinutes(t: string): { rest: string; minutes?: number } {
  const strip = (x: string) => x.replace(/\s+(?:de|durante|por|para|for|during|com|con)$/, '').trim();
  const num = /\s+(\d{1,3})\s*(min|mins|minuto|minutos|minute|minutes|m|h|hora|horas|hour|hours)$/.exec(t);
  if (num) {
    const n = Number(num[1]) * (/^h/.test(num[2]!) ? 60 : 1);
    if (n >= 5 && n <= 240) return { rest: strip(t.slice(0, num.index)), minutes: n };
  }
  for (const [re, n] of WORD_MIN) {
    const m = re.exec(t);
    if (m && m.index > 0) return { rest: strip(t.slice(0, m.index).trim()), minutes: n };
  }
  return { rest: t };
}

/** «modo estudio», «activa el modo estudio», «hora de estudiar» (your phrase) → start; «termina el modo» → stop.
    Whole phrases only, like routines. */
export function matchModeCommand(text: string, modes: MusicMode[] = getModes()): ModeCommand | null {
  const t = norm(text).replace(LEAD, '').replace(TAIL, '').trim();
  if (!t || t.length > 80) return null;
  const stop = STOP_MODE.exec(t);
  if (stop) {
    const rest = (stop[1] ?? '').trim();
    if (!rest) return { kind: 'stop' };
    const mode = modes.find((m) => modeKeys(m).includes(rest));
    return mode ? { kind: 'stop', mode } : null;
  }
  const named = STOP_NAMED.exec(t);
  if (named) {
    const rest = named[1].trim();
    const mode = modes.find((m) => modeKeys(m).includes(rest));
    if (mode) return { kind: 'stop', mode };
  }
  const { rest, minutes } = takeMinutes(t);
  for (const x of minutes ? [rest, t] : [t]) {
    const tries = new Set([x, x.replace(VERB, '')]);
    for (const m of modes) if (modeKeys(m).some((k) => tries.has(k))) return { kind: 'start', mode: m, minutes: x === rest ? minutes : undefined };
  }
  return null;
}

/* ── running it ── */
export interface RunContext {
  navigate: (to: string) => void;
}
export interface RunResult {
  /** What KROO says (and shows) when it's done. */
  reply: string;
  /** Ask the AI this afterwards («Organise my day»). */
  thenAsk?: string;
  /** Websites the browser didn't let KROO open by itself (no tap): shown as links. */
  links: string[];
}

const who = () => useStore.getState().settings.profile.name.split(' ')[0] || '';
const fill = (t: string) => t.replace(/\{(?:name|nombre|nome)\}/gi, who()).replace(/\s+([,!.?])/g, '$1').replace(/,\s*!/g, '!');
const ACTIVITIES: WorkActivity[] = ['planning', 'scripting', 'recording', 'editing', 'publishing', 'admin', 'learning'];

function runStep(s: RoutineStep, out: { said: string[]; done: string[]; links: string[]; thenAsk?: string; navigated?: string }) {
  switch (s.type) {
    case 'open_page':
      if (s.text?.startsWith('/')) out.navigated = s.text;
      return;
    case 'open_web': {
      let url = (s.text ?? '').trim();
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      try {
        const u = new URL(url);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') return;
        const w = window.open(u.href, '_blank', 'noopener');
        if (!w) out.links.push(u.href);
        else out.done.push($t('opened {page}', { page: host(u.href) }));
      } catch {
        /* not an address */
      }
      return;
    }
    case 'focus': {
      if (s.action === 'stop') {
        const was = useFocusTimer.getState().timer;
        const m = stopFocus();
        if (was && m) out.done.push($t('{m} logged', { m: fmtMinutes(m) }));
        return;
      }
      const act = ACTIVITIES.includes(s.text as WorkActivity) ? (s.text as WorkActivity) : 'editing';
      const already = !!useFocusTimer.getState().timer;
      startFocus(act, undefined, clampMin(s.n, 50));
      out.done.push(already ? $t('the focus timer was already running') : $t('focus timer on'));
      return;
    }
    case 'workout':
      out.navigated = '/gym?start=1';
      return;
    case 'task': {
      const title = (s.text ?? '').trim();
      if (!title) return;
      useStore.getState().insert('tasks', newTask({ title, dueDate: todayStr() }));
      out.done.push($t('task created'));
      return;
    }
    case 'habit': {
      const st = useStore.getState();
      const n = norm(s.text ?? '');
      const today = todayStr();
      const h =
        st.habits.find((x) => !x.archived && norm(x.name) === n) ??
        st.habits.find((x) => !x.archived && n && (norm(x.name).includes(n) || n.includes(norm(x.name))) && habitScheduledOn(x, new Date()));
      if (!h) {
        out.done.push($t('I didn’t find the habit «{h}»', { h: s.text ?? '' }));
        return;
      }
      if (!st.habitLogs.some((l) => l.habitId === h.id && l.date === today)) st.toggleHabit(h.id, today);
      out.done.push($t('«{h}» ticked', { h: h.name }));
      return;
    }
    case 'reminder': {
      // A task due in N minutes with a reminder: it reaches your phone even with KROOPY closed.
      const at = addMinutes(new Date(), clampMin(s.n, 60));
      const title = fill(s.text?.trim() || $t('Reminder from KROO'));
      useStore.getState().insert('tasks', newTask({ title, dueDate: toDateStr(at), dueTime: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, reminder: 0 }));
      out.done.push($t('I’ll remind you in {m}', { m: fmtMinutes(clampMin(s.n, 60)) }));
      return;
    }
    case 'plan_day':
      out.thenAsk = $t('Organise my day');
      return;
    case 'summary':
      out.said.push(daySummary());
      return;
    case 'say':
      if (s.text?.trim()) out.said.push(fill(s.text.trim()));
      return;
    case 'music': {
      const st = useMusic.getState();
      if (s.action === 'stop') {
        if (st.open && !st.paused && st.status !== 'idle') {
          togglePlay();
          out.done.push($t('music paused'));
        }
        return;
      }
      // A mode without a playlist is skipped quietly: the templates name modes you may not use.
      const mode = findMode(s.text) ?? getModes().find((m) => norm(m.name) === norm(s.text ?? ''));
      if (mode && playMode(mode.id, { from: 'cue' })) out.done.push($t('«{m}» music on', { m: mode.name }));
      return;
    }
  }
}

export function runRoutine(r: Routine, ctx: RunContext): RunResult {
  const out: { said: string[]; done: string[]; links: string[]; thenAsk?: string; navigated?: string } = { said: [], done: [], links: [] };
  for (const s of r.steps) {
    try {
      runStep(s, out);
    } catch (e) {
      console.warn('[kroo] routine step failed', s.type, e);
    }
  }
  if (out.navigated) ctx.navigate(out.navigated);
  const saved = useStore.getState().settings.kroo?.routines;
  if (saved) saveRoutines(saved.map((x) => (x.id === r.id ? { ...x, lastRun: new Date().toISOString() } : x)));
  const head = out.done.length ? `${r.name}: ${out.done.join(', ')}.` : `${r.name}.`;
  const links = out.links.length ? ` ${$t('Tap the link to open it.')}` : '';
  return { reply: [head + links, ...out.said].join(' ').trim(), thenAsk: out.thenAsk, links: out.links };
}
