// «Avisarme si me distraigo»: durante una sesión de enfoque, si la ventana que tienes delante es una de tu lista
// (YouTube, Instagram, TikTok…) durante más de unos segundos, la isla te pregunta si vuelves a lo tuyo.
// Sin castigos: un aviso, y «5 min» si de verdad lo necesitas. Las de creador (YouTube Studio, TikTok Studio,
// Meta Business Suite…) no cuentan. Al terminar la sesión, un resumen honesto: cuántas veces y cuánto rato.
import { getData } from './store';

export const DEFAULT_DISTRACTIONS = 'YouTube, Instagram, TikTok, Twitter, / X, Facebook, Netflix, Twitch, Reddit, Prime Video, Disney+, Steam';
export const DEFAULT_EXCEPT = 'Studio, Creator, Business Suite, Analytics';

/** Tiempo delante de una distracción antes de avisar. */
export const GRACE_MS = 20_000;
/** Tras un aviso, la misma distracción no vuelve a avisar en este rato. */
export const REPEAT_MS = 5 * 60_000;
export const SNOOZE_MS = 5 * 60_000;

const split = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** ¿Es una distracción? Devuelve el nombre que coincide (p. ej. «YouTube») o null. */
export function matchDistraction(
  fg: { app: string; title: string } | null,
  list = getData().settings.distractions ?? DEFAULT_DISTRACTIONS,
  except = getData().settings.distractionsExcept ?? DEFAULT_EXCEPT,
): string | null {
  if (!fg) return null;
  const hay = `${fg.app} ${fg.title}`.toLowerCase();
  // KROO no se distrae a sí mismo.
  if (/\bkroo\b/i.test(fg.app)) return null;
  if (split(except).some((x) => hay.includes(x.toLowerCase()))) return null;
  for (const raw of split(list)) {
    const x = raw.toLowerCase();
    // Palabras cortas («X»): con bordes, para no confundir «X» con cualquier título con una x.
    const hit = x.length <= 3 ? new RegExp(`(^|[^\\p{L}\\p{N}])${x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(hay) : hay.includes(x);
    if (hit) return raw.replace(/^\/\s*/, '');
  }
  return null;
}

export interface GuardTally {
  count: number;
  ms: number;
  /** nombre → ms */
  by: Record<string, number>;
}
export const emptyTally = (): GuardTally => ({ count: 0, ms: 0, by: {} });

/** «2 veces · 3 min fuera (sobre todo YouTube)» */
export function tallyText(t: GuardTally): string {
  const min = Math.round(t.ms / 60_000);
  const top = Object.entries(t.by).sort((a, b) => b[1] - a[1])[0]?.[0];
  return `${t.count === 1 ? '1 aviso' : `${t.count} avisos`} de distracción${min >= 1 ? ` · ${min} min fuera` : ''}${top ? ` (sobre todo ${top})` : ''}`;
}
