/* Analytics per network — Instagram, YouTube and TikTok, each on its own.
   Every number here is computed from the person's own posts and follower history; nothing is estimated
   without saying so (the follower forecast is a straight line through the last 4 weeks, labelled as such).
   Pure on purpose (no imports): the app and KROOPY AI on the server use this same file. */

export type Net = 'instagram' | 'youtube' | 'tiktok';
export const NETS: readonly Net[] = ['instagram', 'youtube', 'tiktok'];

export interface NetPost {
  id: string;
  title: string;
  platformId: string;
  format: string;
  category: string;
  /** YYYY-MM-DD */
  publishedDate: string;
  /** HH:MM local time, when known (imported posts, metrics files or the time planned in Content Studio). */
  time?: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  followersGained: number;
  url?: string;
  projectId?: string;
}

/** Which network a post belongs to: the connected account it came from, else its platform. */
export function netOf(platformId: string, source?: string, platformName?: string): Net | null {
  if (source === 'instagram' || source === 'youtube' || source === 'tiktok') return source;
  const id = String(platformId || '').toLowerCase();
  if (id === 'tiktok') return 'tiktok';
  if (id === 'instagram' || id.startsWith('ig_')) return 'instagram';
  if (id === 'youtube' || id.startsWith('yt_')) return 'youtube';
  const n = String(platformName || '').toLowerCase();
  if (/tik\s?tok/.test(n)) return 'tiktok';
  if (/insta|\breels?\b/.test(n)) return 'instagram';
  if (/you\s?tube|\bshorts?\b/.test(n)) return 'youtube';
  return null;
}

/* ── small helpers ── */
const DAY = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const addDays = (d: string, n: number) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
/** Monday = 0 … Sunday = 6 */
export const weekdayOf = (d: string) => (new Date(ms(d)).getUTCDay() + 6) % 7;
const weekStart = (d: string) => addDays(d, -weekdayOf(d));

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
const pct = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : null);
const per1k = (n: number, views: number) => (views > 0 ? (n / views) * 1000 : 0);

export const interactionsOf = (p: NetPost) => p.likes + p.comments + p.shares + p.saves;
/** Interactions ÷ reach (or ÷ views when the network gives no reach), in %. */
export const erOf = (p: NetPost) => {
  const base = p.reach || p.views;
  return base > 0 ? (interactionsOf(p) / base) * 100 : 0;
};

/* ── one set of posts, summed ── */
export interface NetSummary {
  posts: number;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  interactions: number;
  followersGained: number;
  /** % — all interactions ÷ all reach (views where a post has no reach) */
  engagement: number;
  avgViews: number;
  medianViews: number;
  /** per 1,000 views */
  shareRate: number;
  saveRate: number;
  commentRate: number;
  followRate: number;
  /** the network gives reach / saves for at least one post */
  hasReach: boolean;
  hasSaves: boolean;
}

export function summarize(posts: NetPost[]): NetSummary {
  let views = 0, reach = 0, likes = 0, comments = 0, shares = 0, saves = 0, followersGained = 0, base = 0;
  for (const p of posts) {
    views += p.views;
    reach += p.reach;
    likes += p.likes;
    comments += p.comments;
    shares += p.shares;
    saves += p.saves;
    followersGained += p.followersGained;
    base += p.reach || p.views;
  }
  const interactions = likes + comments + shares + saves;
  return {
    posts: posts.length,
    views,
    reach,
    likes,
    comments,
    shares,
    saves,
    interactions,
    followersGained,
    engagement: base > 0 ? (interactions / base) * 100 : 0,
    avgViews: posts.length ? views / posts.length : 0,
    medianViews: median(posts.map((p) => p.views)),
    shareRate: per1k(shares, views),
    saveRate: per1k(saves, views),
    commentRate: per1k(comments, views),
    followRate: per1k(followersGained, views),
    hasReach: posts.some((p) => p.reach > 0),
    hasSaves: posts.some((p) => p.saves > 0),
  };
}

/* ── the report for one network and one period ── */
export type Standout = 'shares' | 'saves' | 'comments' | 'follows' | 'engagement';
export interface TopPost {
  post: NetPost;
  /** its views ÷ the median views of the period */
  ratio: number;
  er: number;
  /** what it did clearly better than the person's other posts (≥ 1.25×), strongest first */
  standouts: { metric: Standout; ratio: number }[];
}
export interface Group {
  key: string;
  n: number;
  median: number;
  /** median of the group ÷ median of all posts in the period */
  ratio: number;
  er: number;
}
export interface Bucket {
  /** first day of the week (or month) */
  start: string;
  views: number;
  reach: number;
  posts: number;
  interactions: number;
  er: number;
}
export interface NetReport {
  net: Net;
  today: string;
  /** null = all time */
  days: number | null;
  since: string | null;
  cur: NetSummary;
  /** the period just before, same length (null for all time) */
  prev: NetSummary | null;
  delta: {
    views: number | null;
    reach: number | null;
    interactions: number | null;
    followersGained: number | null;
    posts: number | null;
    avgViews: number | null;
    /** percentage points */
    engagement: number | null;
  };
  top: TopPost | null;
  /** posts of the period, most viewed first */
  ranked: NetPost[];
  /** Monday = key 0 … only days with posts */
  weekdays: Group[];
  /** time-of-day slots (only posts with a known time) */
  slots: Group[];
  formats: Group[];
  topics: Group[];
  cadence: { perWeek: number; activeWeeks: number; weeks: number; daysSinceLast: number | null; longestGap: number };
  timeline: Bucket[];
  monthly: boolean;
  /** enough posts for medians and «best» claims */
  enough: boolean;
}

export const MIN_POSTS = 5;
export const SLOTS = [
  { id: 'morning', from: 6, to: 12, at: '09:00' },
  { id: 'midday', from: 12, to: 16, at: '13:30' },
  { id: 'afternoon', from: 16, to: 20, at: '18:30' },
  { id: 'evening', from: 20, to: 24, at: '21:00' },
  { id: 'night', from: 0, to: 6, at: '' },
] as const;
const slotOf = (time?: string) => {
  const h = time ? Number(time.slice(0, 2)) : NaN;
  if (!Number.isFinite(h)) return null;
  return SLOTS.find((s) => h >= s.from && h < s.to)?.id ?? null;
};

function groups(posts: NetPost[], keyOf: (p: NetPost) => string | null, base: number): Group[] {
  const by = new Map<string, NetPost[]>();
  for (const p of posts) {
    const k = keyOf(p);
    if (k === null || k === '') continue;
    by.set(k, [...(by.get(k) ?? []), p]);
  }
  return [...by.entries()]
    .map(([key, ps]) => {
      const m = median(ps.map((p) => p.views));
      return { key, n: ps.length, median: m, ratio: base > 0 ? m / base : 0, er: summarize(ps).engagement };
    })
    .sort((a, b) => b.ratio - a.ratio || b.n - a.n);
}

function topOf(period: NetPost[], all: NetPost[]): TopPost | null {
  if (!period.length) return null;
  const post = [...period].sort((a, b) => b.views - a.views || erOf(b) - erOf(a))[0]!;
  const med = median(period.map((p) => p.views));
  // Its rates against the person's other posts (the period's, or all of them when the period is too short).
  const others = (period.length >= 3 ? period : all).filter((p) => p.id !== post.id);
  const base = summarize(others);
  const mine = summarize([post]);
  const cmp: [Standout, number, number][] = [
    ['shares', mine.shareRate, base.shareRate],
    ['saves', mine.saveRate, base.saveRate],
    ['comments', mine.commentRate, base.commentRate],
    ['follows', mine.followRate, base.followRate],
    ['engagement', mine.engagement, base.engagement],
  ];
  const standouts = others.length
    ? cmp
        .filter(([, a, b]) => b > 0 && a / b >= 1.25)
        .map(([metric, a, b]) => ({ metric, ratio: a / b }))
        .sort((x, y) => y.ratio - x.ratio)
        .slice(0, 3)
    : [];
  return { post, ratio: med > 0 ? post.views / med : 1, er: erOf(post), standouts };
}

function timeline(posts: NetPost[], since: string, today: string, monthly: boolean): Bucket[] {
  const keyOf = (d: string) => (monthly ? `${d.slice(0, 7)}-01` : weekStart(d));
  const out: Bucket[] = [];
  let cur = keyOf(since);
  const end = keyOf(today);
  while (cur <= end && out.length < 60) {
    out.push({ start: cur, views: 0, reach: 0, posts: 0, interactions: 0, er: 0 });
    if (monthly) {
      const [y, m] = cur.split('-').map(Number) as [number, number];
      cur = new Date(Date.UTC(y, m, 1, 12)).toISOString().slice(0, 10);
    } else cur = addDays(cur, 7);
  }
  const idx = new Map(out.map((b, i) => [b.start, i]));
  const base = out.map(() => 0);
  for (const p of posts) {
    const i = idx.get(keyOf(p.publishedDate));
    if (i === undefined) continue;
    out[i]!.views += p.views;
    out[i]!.reach += p.reach;
    out[i]!.posts += 1;
    out[i]!.interactions += interactionsOf(p);
    base[i]! += p.reach || p.views;
  }
  out.forEach((b, i) => (b.er = base[i]! > 0 ? (b.interactions / base[i]!) * 100 : 0));
  return out;
}

/**
 * `posts` = every post of ONE network (any date). `days` = the period length (7, 30, 90, 365) or null for all time.
 */
export function netReport(net: Net, posts: NetPost[], today: string, days: number | null): NetReport {
  const sorted = [...posts].sort((a, b) => a.publishedDate.localeCompare(b.publishedDate));
  const since = days ? addDays(today, -(days - 1)) : null;
  const prevSince = days ? addDays(today, -(days * 2 - 1)) : null;
  const period = sorted.filter((p) => p.publishedDate <= today && (!since || p.publishedDate >= since));
  const prevPosts = since && prevSince ? sorted.filter((p) => p.publishedDate >= prevSince && p.publishedDate < since) : [];
  const cur = summarize(period);
  const prev = days ? summarize(prevPosts) : null;
  const hasPrev = !!prev && prev.posts > 0;

  // Cadence over the period (or since the first post, for all time).
  const first = since ?? sorted[0]?.publishedDate ?? today;
  const weeks = Math.max(1, Math.ceil((daysBetween(first, today) + 1) / 7));
  const active = new Set(period.map((p) => weekStart(p.publishedDate))).size;
  const dates = [...new Set(period.map((p) => p.publishedDate))].sort();
  let longestGap = 0;
  for (let i = 1; i < dates.length; i++) longestGap = Math.max(longestGap, daysBetween(dates[i - 1]!, dates[i]!));
  const last = sorted.filter((p) => p.publishedDate <= today).pop();

  const monthly = !days || days > 120;
  const tlStart = since ?? (sorted[0]?.publishedDate ?? today);
  const base = cur.medianViews;
  return {
    net,
    today,
    days,
    since,
    cur,
    prev,
    delta: {
      views: hasPrev ? pct(cur.views, prev!.views) : null,
      reach: hasPrev && prev!.reach > 0 ? pct(cur.reach, prev!.reach) : null,
      interactions: hasPrev ? pct(cur.interactions, prev!.interactions) : null,
      followersGained: hasPrev && prev!.followersGained > 0 ? pct(cur.followersGained, prev!.followersGained) : null,
      posts: hasPrev ? pct(cur.posts, prev!.posts) : null,
      avgViews: hasPrev ? pct(cur.avgViews, prev!.avgViews) : null,
      engagement: hasPrev ? cur.engagement - prev!.engagement : null,
    },
    top: topOf(period, sorted),
    ranked: [...period].sort((a, b) => b.views - a.views),
    weekdays: groups(period, (p) => String(weekdayOf(p.publishedDate)), base),
    slots: groups(period, (p) => slotOf(p.time), base),
    formats: groups(period, (p) => p.format || null, base),
    topics: groups(period, (p) => p.category || null, base),
    cadence: { perWeek: period.length / weeks, activeWeeks: active, weeks, daysSinceLast: last ? daysBetween(last.publishedDate, today) : null, longestGap },
    timeline: timeline(period, tlStart, today, monthly),
    monthly,
    enough: period.length >= MIN_POSTS,
  };
}

/* ── followers / subscribers from a connected account (one count per day) ── */
export interface FollowerTrend {
  current: number;
  /** last 90 days, oldest first */
  series: { date: string; value: number }[];
  /** change over the chosen period (null when there is no count that old) */
  gained: number | null;
  /** `gained` covers fewer days than the period (the account was connected later) */
  partial: boolean;
  /** change over the period before, same length (null when there are no counts that old) */
  prevGained: number | null;
  /** straight line through the last 28 days: followers per day */
  perDay: number | null;
  /** where that line lands in 30 days (a projection, not a promise) */
  in30: number | null;
  milestone: { target: number; days: number } | null;
}
const MILESTONES = [100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000];

export function followerTrend(history: Record<string, number> | undefined, today: string, days: number | null): FollowerTrend | null {
  const keys = Object.keys(history ?? {})
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= today && Number.isFinite(history![k]))
    .sort();
  if (!keys.length) return null;
  const current = history![keys[keys.length - 1]!]!;
  const series = keys.filter((k) => k >= addDays(today, -89)).map((date) => ({ date, value: history![date]! }));
  const at = (d: string) => {
    const k = keys.filter((x) => x <= d).pop();
    return k === undefined ? null : history![k]!;
  };
  let gained: number | null = null;
  let partial = false;
  let prevGained: number | null = null;
  if (days) {
    const base = at(addDays(today, -days));
    if (base !== null) {
      gained = current - base;
      const before = at(addDays(today, -days * 2));
      if (before !== null) prevGained = base - before;
    } else if (keys.length >= 2 && daysBetween(keys[0]!, keys[keys.length - 1]!) >= Math.min(7, days)) {
      gained = current - history![keys[0]!]!;
      partial = true;
    }
  } else if (keys.length >= 2) gained = current - history![keys[0]!]!;

  // Least squares through the last 28 days (needs ≥ 3 counts over ≥ 5 days).
  const recent = keys.filter((k) => k >= addDays(today, -27));
  let perDay: number | null = null;
  if (recent.length >= 3 && daysBetween(recent[0]!, recent[recent.length - 1]!) >= 5) {
    const xs = recent.map((k) => daysBetween(recent[0]!, k));
    const ys = recent.map((k) => history![k]!);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, den = 0;
    xs.forEach((x, i) => {
      num += (x - mx) * (ys[i]! - my);
      den += (x - mx) ** 2;
    });
    perDay = den > 0 ? num / den : null;
  }
  const in30 = perDay === null ? null : Math.max(0, Math.round(current + perDay * 30));
  const target = MILESTONES.find((m) => m > current);
  const milestone = perDay && perDay > 0 && target ? { target, days: Math.ceil((target - current) / perDay) } : null;
  return { current, series, gained, partial, prevGained, perDay, in30, milestone: milestone && milestone.days <= 730 ? milestone : null };
}

/* ── «Post it there too»: a hit on one network that never went out on another ── */
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/#\w+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const words = (s: string) => new Set(norm(s).split(' ').filter((w) => w.length > 2));
export function sameVideo(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb || (na.length > 12 && nb.includes(na)) || (nb.length > 12 && na.includes(nb))) return true;
  const wa = words(a);
  const wb = words(b);
  if (wa.size < 2 || wb.size < 2) return false;
  let both = 0;
  wa.forEach((w) => wb.has(w) && both++);
  return both / Math.min(wa.size, wb.size) >= 0.7;
}

export interface Repurpose {
  from: Net;
  to: Net;
  post: NetPost;
  ratio: number;
}
/** Posts of the last 120 days at ≥ 1.5× their network's median that have no twin on `to` (one of the person's networks). */
export function repurposeFor(to: Net, byNet: Record<Net, NetPost[]>, today: string, alsoPlanned: string[] = []): Repurpose[] {
  const since = addDays(today, -119);
  const there = [...byNet[to].map((p) => p.title), ...alsoPlanned];
  const out: Repurpose[] = [];
  for (const from of NETS) {
    if (from === to) continue;
    const recent = byNet[from].filter((p) => p.publishedDate >= since && p.publishedDate <= today);
    if (recent.length < MIN_POSTS) continue;
    const med = median(recent.map((p) => p.views));
    for (const p of recent) {
      const ratio = med > 0 ? p.views / med : 0;
      if (ratio >= 1.5 && !there.some((t) => sameVideo(t, p.title))) out.push({ from, to, post: p, ratio });
    }
  }
  // The same video can be a hit on two networks: suggest it once, from where it did best.
  const unique: Repurpose[] = [];
  for (const r of out.sort((a, b) => b.ratio - a.ratio)) if (!unique.some((u) => sameVideo(u.post.title, r.post.title))) unique.push(r);
  return unique.slice(0, 4);
}

/* ── a compact brief of a report, for Kroo (server prompts) ── */
const n0 = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const sign = (n: number | null, unit = '%') => (n === null ? '' : ` (${n >= 0 ? '+' : ''}${n.toFixed(unit === '%' ? 0 : 1)}${unit} vs previous period)`);
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function reportBrief(r: NetReport, names: { net: string; format: (id: string) => string }, followers?: FollowerTrend | null): string {
  const c = r.cur;
  const L: string[] = [];
  L.push(`Network: ${names.net}. Period: ${r.days ? `last ${r.days} days` : 'all time'} (today ${r.today}).`);
  if (!c.posts) {
    L.push('No posts in this period.');
    return L.join('\n');
  }
  L.push(`Posts: ${c.posts}${sign(r.delta.posts)}. Views: ${n0(c.views)}${sign(r.delta.views)}. Median views per post: ${n0(c.medianViews)}. Average: ${n0(c.avgViews)}${sign(r.delta.avgViews)}.`);
  L.push(`${c.hasReach ? `Reach: ${n0(c.reach)}${sign(r.delta.reach)}. ` : 'This network gives no reach (engagement uses views). '}Interactions: ${n0(c.interactions)}${sign(r.delta.interactions)}. Engagement rate: ${c.engagement.toFixed(1)}%${sign(r.delta.engagement, ' pts')}.${c.followersGained > 0 ? ` Followers gained from these posts: ${n0(c.followersGained)}.` : ''}`);
  L.push(`Per 1,000 views — shares ${c.shareRate.toFixed(1)}, ${c.hasSaves ? `saves ${c.saveRate.toFixed(1)}, ` : ''}comments ${c.commentRate.toFixed(1)}${c.followersGained > 0 ? `, new followers ${c.followRate.toFixed(1)}` : ''}.`);
  const top = r.ranked.slice(0, 3).map((p) => `«${p.title}» (${p.publishedDate}, ${names.format(p.format) || 'format unknown'}${p.category ? `, ${p.category}` : ''}: ${n0(p.views)} views, ${erOf(p).toFixed(1)}% eng.)`);
  if (top.length) L.push(`Most viewed: ${top.join('; ')}.`);
  if (r.top && r.top.standouts.length) L.push(`The top post beat their usual ${r.top.standouts.map((s) => `${s.metric} ×${s.ratio.toFixed(1)}`).join(', ')}.`);
  if (r.enough) {
    const good = (gs: Group[], label: (k: string) => string) => gs.filter((g) => g.n >= 2 && g.ratio >= 1.15).slice(0, 2).map((g) => `${label(g.key)} ×${g.ratio.toFixed(1)}`);
    const bits = [
      ...good(r.formats, (k) => names.format(k) || k).map((s) => `format ${s}`),
      ...good(r.topics, (k) => k).map((s) => `topic ${s}`),
      ...good(r.weekdays, (k) => WEEKDAYS[Number(k)] ?? k).map((s) => `day ${s}`),
      ...good(r.slots, (k) => k).map((s) => `time ${s}`),
    ];
    if (bits.length) L.push(`Above their median: ${bits.join('; ')}.`);
    const weak = [...r.formats, ...r.topics].filter((g) => g.n >= 2 && g.ratio <= 0.75).sort((a, b) => a.ratio - b.ratio)[0];
    if (weak) L.push(`Below their median: ${names.format(weak.key) || weak.key} ×${weak.ratio.toFixed(1)}.`);
  } else L.push(`Only ${c.posts} post(s): too few to say what works best yet.`);
  L.push(`Cadence: ${r.cadence.perWeek.toFixed(1)} posts/week, active ${r.cadence.activeWeeks} of ${r.cadence.weeks} weeks${r.cadence.daysSinceLast !== null ? `, last post ${r.cadence.daysSinceLast} days ago` : ''}.`);
  if (followers) L.push(`Followers now: ${n0(followers.current)}${followers.gained !== null ? `, ${followers.gained >= 0 ? '+' : ''}${n0(followers.gained)} in the period` : ''}${followers.perDay !== null ? `, trend ${followers.perDay >= 0 ? '+' : ''}${followers.perDay.toFixed(1)}/day` : ''}.`);
  return L.join('\n');
}
