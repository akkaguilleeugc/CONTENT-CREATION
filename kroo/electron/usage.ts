// Gasto del mes: lo que KROO usa de OpenAI (tokens, minutos de audio, voz) contado en tu PC.
// Solo cuentas, nunca contenido. El importe es una estimación con precios que puedes cambiar en Ajustes;
// lo que te cobran de verdad está en platform.openai.com/usage.
import { app } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Prices {
  /** $ por millón de tokens de entrada / salida del modelo de conversación. */
  chatIn: number;
  chatOut: number;
  /** $ por minuto: voz a texto (comandos) y subtítulos (whisper). */
  sttMin: number;
  whisperMin: number;
  /** $ por millón de caracteres de la voz de OpenAI. */
  ttsMChars: number;
  /** $ por búsqueda web. */
  web: number;
}
/** Precios aproximados (dólares). Los del modelo de conversación cambian con cada modelo: revísalos. */
export const DEFAULT_PRICES: Prices = { chatIn: 1.25, chatOut: 10, sttMin: 0.003, whisperMin: 0.006, ttsMChars: 18, web: 0.01 };

export interface Month {
  chatIn: number;
  chatOut: number;
  chatCalls: number;
  web: number;
  sttSec: number;
  whisperSec: number;
  ttsChars: number;
  elevenChars: number;
  /** $ estimados por día (AAAA-MM-DD). */
  byDay: Record<string, number>;
}
interface Store {
  months: Record<string, Month>;
  /** Avisos ya dados («2026-12:80», «2026-12:100»). */
  warned: string[];
}

const empty = (): Month => ({ chatIn: 0, chatOut: 0, chatCalls: 0, web: 0, sttSec: 0, whisperSec: 0, ttsChars: 0, elevenChars: 0, byDay: {} });
const file = () => join(app.getPath('userData'), 'usage.json');
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d = new Date()) => dayKey(d).slice(0, 7);

let store: Store | null = null;
let opts: { prices: () => Prices; limit: () => number; stop: () => boolean; onAlert: (level: 80 | 100, est: number, limit: number) => void } = {
  prices: () => DEFAULT_PRICES,
  limit: () => 0,
  stop: () => false,
  onAlert: () => {},
};
export function initUsage(o: typeof opts) {
  opts = o;
}
export const limit = () => opts.limit();

function load(): Store {
  if (store) return store;
  try {
    if (existsSync(file())) {
      const raw = JSON.parse(readFileSync(file(), 'utf8'));
      store = { months: raw?.months && typeof raw.months === 'object' ? raw.months : {}, warned: Array.isArray(raw?.warned) ? raw.warned.map(String).slice(-24) : [] };
      return store;
    }
  } catch {
    /* archivo roto: se empieza de cero */
  }
  store = { months: {}, warned: [] };
  return store;
}
let saveTimer: NodeJS.Timeout | null = null;
function write() {
  saveTimer = null;
  try {
    const s = load();
    // Se guardan los 12 últimos meses.
    const keep = Object.keys(s.months).sort().slice(-12);
    s.months = Object.fromEntries(keep.map((k) => [k, s.months[k]]));
    writeFileSync(file(), JSON.stringify(s));
  } catch {
    /* sin disco: se queda en memoria */
  }
}
function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 400);
}
/** Al cerrar KROO: guarda lo pendiente. */
export function flushUsage() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  write();
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);

/** $ estimados de un mes con unos precios. */
export function estimate(m: Month, p = opts.prices()): number {
  const pr = { ...DEFAULT_PRICES, ...p };
  return (m.chatIn / 1e6) * pr.chatIn + (m.chatOut / 1e6) * pr.chatOut + (m.sttSec / 60) * pr.sttMin + (m.whisperSec / 60) * pr.whisperMin + (m.ttsChars / 1e6) * pr.ttsMChars + m.web * pr.web;
}

export type UsageEvent =
  | { kind: 'chat'; inputTokens?: number; outputTokens?: number; web?: number }
  | { kind: 'stt'; seconds: number }
  | { kind: 'whisper'; seconds: number }
  | { kind: 'tts'; chars: number }
  | { kind: 'eleven'; chars: number };

/** Apunta lo que se ha usado (y avisa al 80 % y al 100 % del límite). */
export function track(e: UsageEvent, now = new Date()) {
  const s = load();
  const key = monthKey(now);
  const m = (s.months[key] = { ...empty(), ...(s.months[key] ?? {}) });
  const before = estimate(m);
  if (e.kind === 'chat') {
    m.chatIn += num(e.inputTokens);
    m.chatOut += num(e.outputTokens);
    m.web += num(e.web);
    m.chatCalls++;
  } else if (e.kind === 'stt') m.sttSec += num(e.seconds);
  else if (e.kind === 'whisper') m.whisperSec += num(e.seconds);
  else if (e.kind === 'tts') m.ttsChars += num(e.chars);
  else if (e.kind === 'eleven') m.elevenChars += num(e.chars);
  const after = estimate(m);
  const day = dayKey(now);
  m.byDay = { ...m.byDay, [day]: Math.round(((m.byDay?.[day] ?? 0) + (after - before)) * 1e6) / 1e6 };
  save();
  const limit = opts.limit();
  if (limit > 0) {
    for (const level of [100, 80] as const) {
      const tag = `${key}:${level}`;
      if (after >= (limit * level) / 100 && !s.warned.includes(tag)) {
        s.warned.push(tag);
        if (level === 100) s.warned.push(`${key}:80`);
        save();
        opts.onAlert(level, after, limit);
        break;
      }
    }
  }
}

export function month(key = monthKey()): Month {
  return { ...empty(), ...(load().months[key] ?? {}) };
}

/** ¿Se ha llegado al límite y has pedido parar? Entonces KROO no usa OpenAI hasta el mes que viene. */
export function blocked(): boolean {
  const limit = opts.limit();
  return limit > 0 && opts.stop() && estimate(month()) >= limit;
}
export const BLOCKED_MSG = (limit: number) =>
  `Has llegado a tu límite de ${limit.toLocaleString('es-ES', { maximumFractionDigits: 2 })} $ de OpenAI este mes, así que KROO no lo usa hasta el día 1. Puedes subirlo en Ajustes → Gasto del mes.`;

/** Resumen para Ajustes: este mes, por día, y los meses anteriores. */
export function usageSummary() {
  const s = load();
  const key = monthKey();
  const m = month(key);
  const p = opts.prices();
  // Lo de cada día se apuntó con los precios de entonces: si los cambias, se reparte con los de ahora.
  const est = estimate(m, p);
  const sum = Object.values(m.byDay ?? {}).reduce((a, b) => a + b, 0);
  const k = sum > 0 ? est / sum : 1;
  return {
    month: key,
    est,
    byDay: Object.fromEntries(Object.entries(m.byDay ?? {}).map(([d, v]) => [d, v * k])),
    limit: opts.limit(),
    stop: opts.stop(),
    blocked: blocked(),
    counters: m,
    history: Object.keys(s.months)
      .filter((k) => k !== key)
      .sort()
      .reverse()
      .slice(0, 6)
      .map((k) => ({ month: k, est: estimate({ ...empty(), ...s.months[k] }, p), elevenChars: s.months[k].elevenChars ?? 0 })),
  };
}

/** Si cambias el límite, los avisos de este mes se vuelven a poder dar. */
export function resetWarnings() {
  const s = load();
  const key = monthKey();
  s.warned = s.warned.filter((w) => !w.startsWith(key));
  save();
}
