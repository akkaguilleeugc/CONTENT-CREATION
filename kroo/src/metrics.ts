// «Métricas»: lo que funciona en tus redes. Las publicaciones vienen de las Analíticas de KROOPY
// (o, sin KROOPY, de lo importado en este PC) y aquí se resumen: lo más visto, cuándo publicar y por plataforma.
import { getKroopy, kroopyOn } from './kroopy';
import { metricId, type MetricRow } from './metrics-import';
import { addDays, dayKey, getData, update } from './store';
import { mondayOf, parseDay } from './workouts';
import { currentWhatWorks, whatWorksForAI } from './content';

export type Post = KroopyMetric;

const DEFAULT_PLATFORMS = [
  { id: 'tiktok', name: 'TikTok', color: '#FF0055' },
  { id: 'ig_reels', name: 'Instagram Reels', color: '#D4F53C' },
  { id: 'ig_stories', name: 'Instagram Stories', color: '#EFF8FF' },
  { id: 'yt_shorts', name: 'YouTube Shorts', color: '#2F5BFF' },
  { id: 'yt_long', name: 'YouTube', color: '#8EA6FF' },
];
export const platformList = (): { id: string; name: string; color: string }[] => {
  const snap = kroopyOn() ? getKroopy().snap : null;
  return snap?.platforms?.length ? snap.platforms : DEFAULT_PLATFORMS;
};
export const platformName = (id: string) => platformList().find((p) => p.id === id)?.name ?? DEFAULT_PLATFORMS.find((p) => p.id === id)?.name ?? id;

export function allPosts(): Post[] {
  const snap = kroopyOn() ? getKroopy().snap : null;
  return snap ? (snap.analytics ?? []) : getData().metrics;
}

export const interactions = (r: Post) => r.likes + r.comments + r.shares + r.saves;
/** Engagement como en KROOPY: interacciones / (alcance o visualizaciones). */
export const engagement = (r: Pick<Post, 'likes' | 'comments' | 'shares' | 'saves' | 'reach' | 'views'>) => {
  const base = r.reach || r.views;
  return base > 0 ? ((r.likes + r.comments + r.shares + r.saves) / base) * 100 : 0;
};
export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

function totals(ps: Post[]) {
  const t = ps.reduce(
    (a, r) => ({ views: a.views + r.views, likes: a.likes + r.likes, comments: a.comments + r.comments, shares: a.shares + r.shares, saves: a.saves + r.saves, reach: a.reach + r.reach, followers: a.followers + r.followersGained }),
    { views: 0, likes: 0, comments: 0, shares: 0, saves: 0, reach: 0, followers: 0 },
  );
  // Cada publicación con su propia base (alcance si lo trae, si no visualizaciones): mezclar redes no infla el resultado.
  // Las que no traen ni un «me gusta» (p. ej. la exportación básica de YouTube) no cuentan: no es 0 %, es que no hay dato.
  const withData = ps.filter((r) => interactions(r) > 0 && (r.reach || r.views) > 0);
  const base = withData.reduce((a, r) => a + (r.reach || r.views), 0);
  const inter = withData.reduce((a, r) => a + interactions(r), 0);
  return { ...t, posts: ps.length, engagement: base ? (inter / base) * 100 : 0, medianViews: median(ps.map((p) => p.views)) };
}
export type Totals = ReturnType<typeof totals>;

export const DOW = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DOW_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const SLOTS = [
  { id: 'madrugada', label: 'Madrugada', range: '0–6 h', from: 0, to: 6 },
  { id: 'manana', label: 'Mañana', range: '6–12 h', from: 6, to: 12 },
  { id: 'mediodia', label: 'Mediodía', range: '12–16 h', from: 12, to: 16 },
  { id: 'tarde', label: 'Tarde', range: '16–20 h', from: 16, to: 20 },
  { id: 'noche', label: 'Noche', range: '20–24 h', from: 20, to: 24 },
];
const dowOf = (k: string) => (parseDay(k).getDay() + 6) % 7;

export interface Insights {
  days: number | null;
  platform: string | null;
  from: string | null;
  posts: Post[];
  now: Totals;
  prev: Totals | null;
  top: Post[];
  weekly: { week: string; views: number; posts: number }[];
  byDay: { i: number; median: number; n: number }[];
  bestDay: { i: number; ratio: number; n: number } | null;
  bySlot: { i: number; median: number; n: number }[];
  bestSlot: { i: number; ratio: number; n: number } | null;
  timed: number;
  byPlatform: { id: string; posts: number; views: number; medianViews: number; engagement: number }[];
}

/** Para comparar días o franjas hacen falta al menos 6 publicaciones y 2 en el grupo ganador. */
function best(groups: { i: number; median: number; n: number }[], overall: number) {
  const ok = groups.filter((g) => g.n >= 2);
  if (ok.reduce((a, g) => a + g.n, 0) < 6 || overall <= 0) return null;
  const top = ok.reduce((a, g) => (g.median > a.median ? g : a), ok[0]);
  const ratio = top.median / overall;
  return ratio >= 1.15 ? { i: top.i, ratio, n: top.n } : null;
}

export function insights(all: Post[], days: number | null, platform: string | null, now = new Date()): Insights {
  const today = dayKey(now);
  const mine = all.filter((p) => !platform || p.platformId === platform);
  const from = days ? dayKey(addDays(now, -(days - 1))) : null;
  const posts = mine.filter((p) => (!from || p.publishedDate >= from) && p.publishedDate <= today);
  const prevFrom = days ? dayKey(addDays(now, -(2 * days - 1))) : null;
  const prev = days ? mine.filter((p) => p.publishedDate >= prevFrom! && p.publishedDate < from!) : null;
  const overall = median(posts.map((p) => p.views));

  const byDay = DOW.map((_, i) => {
    const vs = posts.filter((p) => dowOf(p.publishedDate) === i).map((p) => p.views);
    return { i, median: median(vs), n: vs.length };
  });
  const timed = posts.filter((p) => /^\d{2}:\d{2}$/.test(p.publishedTime ?? ''));
  const bySlot = SLOTS.map((s, i) => {
    const vs = timed.filter((p) => {
      const h = Number(p.publishedTime!.slice(0, 2));
      return h >= s.from && h < s.to;
    }).map((p) => p.views);
    return { i, median: median(vs), n: vs.length };
  });

  const mon = mondayOf(now);
  const weekly = Array.from({ length: 12 }, (_, k) => {
    const a = addDays(mon, -7 * (11 - k));
    const s = dayKey(a);
    const e = dayKey(addDays(a, 6));
    const ws = mine.filter((p) => p.publishedDate >= s && p.publishedDate <= e);
    return { week: s, views: ws.reduce((x, p) => x + p.views, 0), posts: ws.length };
  });

  const ids = [...new Set(posts.map((p) => p.platformId))];
  const byPlatform = ids
    .map((id) => {
      const ps = posts.filter((p) => p.platformId === id);
      const t = totals(ps);
      return { id, posts: ps.length, views: t.views, medianViews: t.medianViews, engagement: t.engagement };
    })
    .sort((a, b) => b.views - a.views);

  return {
    days,
    platform,
    from,
    posts,
    now: totals(posts),
    prev: prev ? totals(prev) : null,
    top: [...posts].sort((a, b) => b.views - a.views || engagement(b) - engagement(a)).slice(0, 5),
    weekly,
    byDay,
    bestDay: best(byDay, overall),
    bySlot,
    bestSlot: best(bySlot, median(timed.map((p) => p.views))),
    timed: timed.length,
    byPlatform,
  };
}

// ---------- guardar lo importado ----------

export interface SaveResult {
  ok: boolean;
  where: 'kroopy' | 'local';
  created: number;
  updated: number;
  linked: number;
  skipped: number;
  error?: string;
}

export async function saveMetrics(rows: MetricRow[]): Promise<SaveResult> {
  if (kroopyOn()) {
    const r = await window.kroo?.kroopy.op('analytics.import', { rows });
    if (!r?.ok) return { ok: false, where: 'kroopy', created: 0, updated: 0, linked: 0, skipped: 0, error: r?.error ?? 'No se pudo guardar en KROOPY.' };
    return { ok: true, where: 'kroopy', ...(r.result as { created: number; updated: number; linked: number; skipped: number }) };
  }
  let created = 0;
  let updated = 0;
  update((d) => {
    const byId = new Map(d.metrics.map((m) => [m.id, m]));
    for (const r of rows) {
      if (!r.platformId) continue;
      const id = metricId(r);
      const prev = byId.get(id);
      if (prev) updated++;
      else created++;
      byId.set(id, { ...(prev ?? { category: '', source: 'manual' }), ...r, id, format: r.format ?? 'vertical', category: prev?.category ?? '', source: 'manual' });
    }
    return { ...d, metrics: [...byId.values()].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate)).slice(0, 3000) };
  });
  return { ok: true, where: 'local', created, updated, linked: 0, skipped: rows.filter((r) => !r.platformId).length };
}

// ---------- para el cerebro ----------

const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
/** 0 = el archivo no traía interacciones: mejor null que un 0 % falso. */
const eng1 = (n: number) => (n > 0 ? Math.round(n * 10) / 10 : null);

export function metricsForAI(a: { days?: number; platform?: string }) {
  const all = allPosts();
  if (!all.length)
    return { ok: false, error: 'Todavía no hay métricas. Se importan en «Métricas» con el archivo que exportas de TikTok Studio, YouTube Studio o Meta Business Suite (CSV o Excel).' };
  const days = a.days && a.days > 0 ? Math.min(365, Math.round(a.days)) : 30;
  const want = a.platform?.trim().toLowerCase();
  const plat = want ? (platformList().find((p) => p.id === want || p.name.toLowerCase().includes(want))?.id ?? null) : null;
  const r = insights(all, days, plat);
  return {
    ok: true,
    period: `últimos ${days} días`,
    platform: plat ? platformName(plat) : 'todas',
    posts: r.now.posts,
    views: r.now.views,
    medianViews: Math.round(r.now.medianViews),
    engagementPct: eng1(r.now.engagement),
    followersGained: r.now.followers,
    vsPrevious: r.prev ? { posts: r.prev.posts, viewsChangePct: pct(r.now.views, r.prev.views), followersChangePct: pct(r.now.followers, r.prev.followers) } : null,
    /** Lo que rinde por encima (o por debajo) de su mediana: día, hora, formato, tema y red. */
    whatWorks: whatWorksForAI(currentWhatWorks(days, plat)),
    top: r.top.map((p) => ({ title: p.title, platform: platformName(p.platformId), date: p.publishedDate, views: p.views, likes: p.likes, comments: p.comments, shares: p.shares, saves: p.saves, engagementPct: interactions(p) > 0 ? eng1(engagement(p)) : null })),
    bestDay: r.bestDay ? { day: DOW[r.bestDay.i], timesMedian: Math.round(r.bestDay.ratio * 10) / 10, posts: r.bestDay.n } : null,
    bestTime: r.bestSlot ? { slot: `${SLOTS[r.bestSlot.i].label} (${SLOTS[r.bestSlot.i].range})`, timesMedian: Math.round(r.bestSlot.ratio * 10) / 10, posts: r.bestSlot.n } : null,
    byPlatform: r.byPlatform.map((p) => ({ platform: platformName(p.id), posts: p.posts, views: p.views, medianViews: Math.round(p.medianViews), engagementPct: eng1(p.engagement) })),
    note: r.now.posts < 6 ? 'Hay pocas publicaciones en este periodo: las comparaciones de día y hora aún no son fiables.' : undefined,
    totalImported: all.length,
  };
}
