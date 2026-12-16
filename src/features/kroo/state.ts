/* KROO's shared state: what the /kroo page, the island and the reminders read and change.
   Light on purpose (no AI or audio code here) so any part of the app can import it. */
import type { UIMessage } from 'ai';
import { useCallback, useRef } from 'react';
import { create } from 'zustand';
import type { ToolPart } from '@/features/aiActions';
import type { Sensitivity } from '@/features/kroo/wake/local';
import { aiStatus, aiToken, type AiStatus } from '@/lib/ai';
import { $t } from '@/lib/i18n';

export type Phase = 'idle' | 'listening' | 'hearing' | 'transcribing' | 'thinking' | 'speaking';
export interface Prefs {
  followUp: boolean;
  handsFree: boolean;
  sensitivity: Sensitivity;
}
/** Why KROO can't run here (null = it can). */
export type Gate = 'unsupported' | 'unconfigured' | 'signin' | 'noai' | 'unreachable' | null;
export interface Undo {
  undo: () => void;
  undone: boolean;
}
/** Something KROO brings up by itself on the island: the morning summary, «Your week», a link. */
export interface Notice {
  id: string;
  kind: 'briefing' | 'review' | 'links';
  title: string;
  text: string;
  links?: { href: string; label: string }[];
  to?: { href: string; label: string };
}

const PREFS = 'kroopy:kroo-voice';
const readPrefs = (): Prefs => {
  try {
    return { followUp: true, handsFree: false, sensitivity: 'normal', ...(JSON.parse(localStorage.getItem(PREFS) || '{}') as Partial<Prefs>) };
  } catch {
    return { followUp: true, handsFree: false, sensitivity: 'normal' };
  }
};
export const newId = () => crypto.randomUUID();
export const textOf = (m: UIMessage) =>
  m.parts
    .filter((p) => p.type === 'text')
    .map((p) => (p as { text: string }).text)
    .join(' ')
    .trim();
export const toolParts = (m: UIMessage) => m.parts.filter((p) => p.type.startsWith('tool-')) as unknown as ToolPart[];

interface KrooState {
  gate: Gate;
  gateMsg: string;
  status: AiStatus | null;
  /** The engine is running (signed in, AI reachable, voice supported). */
  live: boolean;
  phase: Phase;
  err: string;
  messages: UIMessage[];
  busy: boolean;
  /** Reading your KROOPY (a read tool is running). */
  looking: boolean;
  undos: Record<string, Undo>;
  prefs: Prefs;
  conv: string;
  wakeVersion: number;
  notice: Notice | null;
  /** Last time something happened (the island stays open a little after). */
  activity: number;
  /* actions (no-ops until the engine runs) */
  tap: () => void;
  listen: (followUp?: boolean) => void;
  ask: (text: string) => void;
  speak: (text: string) => void;
  stopTalking: () => void;
  answer: (toolCallId: string, name: string, output: unknown) => void;
}
export const NOOPS = { tap: () => undefined, listen: () => undefined, ask: () => undefined, speak: () => undefined, stopTalking: () => undefined, answer: () => undefined };

export const useKroo = create<KrooState>(() => ({
  gate: null,
  gateMsg: '',
  status: null,
  live: false,
  phase: 'idle',
  err: '',
  messages: [],
  busy: false,
  looking: false,
  undos: {},
  prefs: readPrefs(),
  conv: newId(),
  wakeVersion: 0,
  notice: null,
  activity: 0,
  ...NOOPS,
}));

export function setPrefs(p: Partial<Prefs>) {
  const next = { ...useKroo.getState().prefs, ...p };
  try {
    localStorage.setItem(PREFS, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  useKroo.setState({ prefs: next });
}
export const newConversation = () => useKroo.setState({ conv: newId(), undos: {}, err: '', notice: null });
export const markUndone = (id: string) => useKroo.setState((s) => (s.undos[id] ? { undos: { ...s.undos, [id]: { ...s.undos[id]!, undone: true } } } : {}));
export const retrainedWake = () => useKroo.setState((s) => ({ wakeVersion: s.wakeVersion + 1 }));
export const showNotice = (n: Notice) => useKroo.setState({ notice: n, activity: Date.now() });
export const dismissNotice = () => useKroo.setState({ notice: null });
export const refreshKrooStatus = () =>
  aiToken()
    ? aiStatus()
        .then((st) => useKroo.setState({ status: st }))
        .catch(() => undefined)
    : Promise.resolve();

/* The voice level (0–1) drives the orb's animation on every element that asks for it, without re-rendering. */
const levelEls = new Set<HTMLElement>();
export const setLevel = (l: number) => levelEls.forEach((el) => el.style.setProperty('--lvl', l.toFixed(3)));
export function useLevelRef() {
  const prev = useRef<HTMLElement | null>(null);
  return useCallback((el: HTMLElement | null) => {
    if (prev.current) levelEls.delete(prev.current);
    prev.current = el;
    if (el) levelEls.add(el);
  }, []);
}

/** The mascot's mood and the status line for the current phase. */
export function moodOf(s: Pick<KrooState, 'phase' | 'looking' | 'err' | 'prefs'>) {
  const { phase, looking, err, prefs } = s;
  const mood = phase === 'listening' || phase === 'hearing' ? 'listening' : phase === 'transcribing' ? 'thinking' : phase === 'thinking' ? (looking ? 'searching' : 'thinking') : phase === 'speaking' ? 'streaming' : err ? 'confused' : 'idle';
  const label =
    phase === 'listening'
      ? $t('Listening…')
      : phase === 'hearing'
        ? $t('I’m listening — tap when you finish')
        : phase === 'transcribing'
          ? $t('Got it…')
          : phase === 'thinking'
            ? looking
              ? $t('Looking at your KROOPY…')
              : $t('Thinking…')
            : phase === 'speaking'
              ? $t('Tap to interrupt')
              : prefs.handsFree
                ? $t('Say «KROO» or tap to talk')
                : $t('Tap to talk');
  return { mood: mood as 'idle' | 'listening' | 'thinking' | 'searching' | 'streaming' | 'confused', label };
}

