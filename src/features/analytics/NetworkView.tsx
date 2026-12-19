/* Analytics → Instagram / YouTube / TikTok: one network on its own, measured from the person's own posts.
   KPIs against the previous period, quality per 1,000 views, the top video (and Kroo to improve it), when to
   post, formats and topics, followers with a forecast, «post it there too», a plan with Kroo and every post. */
import { format } from 'date-fns';
import { ArrowDown, ArrowUp, BarChart3, CalendarRange, Camera, Check, ExternalLink, Music2, Pencil, Play, Plus, Recycle, Sparkles, Wand2 } from 'lucide-react';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatedNumber, BarChart, LineChart, RankBars } from '@/components/charts';
import { Mascot } from '@/components/Mascot';
import { EmptyState } from '@/components/overlay';
import { Button, PlatformBadges, Segmented } from '@/components/ui';
import { BRAND, FORMATS } from '@/lib/constants';
import { newIdea } from '@/lib/factories';
import { $t } from '@/lib/i18n';
import { erOf, followerTrend, MIN_POSTS, netReport, repurposeFor, type Group, type Net, type NetPost, type NetReport, type Standout } from '@/lib/networkStats';
import { useStore } from '@/lib/store';
import type { AnalyticsRecord, PlatformDef } from '@/lib/types';
import { openModal, toast } from '@/lib/ui';
import { cn, compact, fmtDate, todayStr } from '@/lib/utils';
import { MetricsImport } from '@/features/metricsImport';
import { useConnectedAccounts } from '@/features/social';
import { slotName, weekdayName } from '@/features/whatWorks';
import { CoachModal } from './coach';
import { NET_META, netPlatforms, postsByNet } from './net';
import { NetPlanModal } from './netPlan';
import '@/styles/netstats.css';

type Range = '7' | '30' | '90' | '365' | 'all';
type SortKey = 'date' | 'views' | 'er' | 'shares' | 'ratio';

export const NET_ICON: Record<Net, ReactNode> = { instagram: <Camera />, youtube: <Play />, tiktok: <Music2 /> };
const formatName = (id: string) => FORMATS.find((f) => f.id === id)?.label ?? id;
const x1 = (n: number) => `×${n.toFixed(1)}`;
const pctChange = (a: number, b: number | null | undefined) => (b ? ((a - b) / b) * 100 : null);
const shortDay = (i: number) => format(new Date(2024, 0, 1 + i, 12), 'EEE');
const slotShort = (id: string) => slotName(id).replace(/\s*\(.*\)$/, '');

function firstRange(posts: NetPost[], today: string): Range {
  const ago = (d: number) => new Date(Date.parse(`${today}T12:00:00Z`) - (d - 1) * 864e5).toISOString().slice(0, 10);
  for (const r of ['30', '90', '365'] as const) if (posts.some((p) => p.publishedDate >= ago(Number(r)) && p.publishedDate <= today)) return r;
  return 'all';
}

function Delta({ d, pts, invert }: { d: number | null; pts?: boolean; invert?: boolean }) {
  if (d === null || !Number.isFinite(d)) return null;
  const up = d >= 0;
  return (
    <span className={cn('delta', up !== !!invert ? 'delta--up' : 'delta--down')}>
      {up ? '▲' : '▼'} {Math.abs(d) >= 1000 ? '999+' : Math.abs(d).toFixed(1)}
      {pts ? $t(' pts') : '%'}
    </span>
  );
}

/** «the best» only when the group has 2+ posts and clearly beats the median */
const best = (gs: Group[], enough: boolean) => (enough ? gs.find((g) => g.n >= 2 && g.ratio >= 1.15) ?? null : null);

export function NetworkView({ net, records, platforms }: { net: Net; records: AnalyticsRecord[]; platforms: PlatformDef[] }) {
  const projects = useStore((s) => s.projects);
  const meta = NET_META[net];
  const today = todayStr();
  const byNet = useMemo(() => postsByNet(records, projects, platforms), [records, projects, platforms]);
  const posts = byNet[net];
  const [range, setRange] = useState<Range>(() => firstRange(posts, today));
  const days = range === 'all' ? null : Number(range);
  const report = useMemo(() => netReport(net, posts, today, days), [net, posts, today, days]);
  const accounts = useConnectedAccounts();
  const account = accounts?.find((a) => a.network === net) ?? null;
  const trend = useMemo(() => (account ? followerTrend(account.followers, today, days) : null), [account, today, days]);
  const [coach, setCoach] = useState<NetPost | null>(null);
  const [plan, setPlan] = useState<null | 'week' | 'month'>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'views', dir: -1 });
  const [adapted, setAdapted] = useState<string[]>([]);

  const myPlatforms = netPlatforms(net, platforms);
  const others = (Object.keys(byNet) as Net[]).filter((n) => n !== net && byNet[n].length > 0);
  const planned = useMemo(() => projects.filter((p) => p.platformIds.some((id) => myPlatforms.some((m) => m.id === id))).map((p) => p.title), [projects, myPlatforms]);
  const repurpose = useMemo(() => repurposeFor(net, byNet, today, planned), [net, byNet, today, planned]);

  const periodLabel = days ? $t('last {n} days', { n: days }) : $t('all time');
  const c = report.cur;
  const p = report.prev;
  const hasPrev = !!p && p.posts > 0;
  const noPrev = range === 'all' ? $t('all time') : $t('no previous data');

  const sorted = useMemo(() => {
    const med = c.medianViews || 1;
    const v = (x: NetPost): number | string =>
      sort.key === 'date' ? `${x.publishedDate} ${x.time ?? ''}` : sort.key === 'views' ? x.views : sort.key === 'er' ? erOf(x) : sort.key === 'shares' ? (x.views ? x.shares / x.views : 0) : x.views / med;
    return [...report.ranked].sort((a, b) => {
      const A = v(a);
      const B = v(b);
      return (A < B ? -1 : A > B ? 1 : 0) * sort.dir;
    });
  }, [report.ranked, sort, c.medianViews]);

  if (!posts.length)
    return (
      <div className="panel net-empty" style={{ '--net': meta.color } as CSSProperties}>
        <EmptyState
          icon={NET_ICON[net]}
          title={$t('No {net} posts yet', { net: meta.name })}
          text={
            account
              ? $t('Your {net} account is connected: your latest posts arrive with the next daily import.', { net: meta.name })
              : $t('Connect your {net} account and KROOPY imports your posts every day, or import the metrics file of the app. Then you’ll see your KPIs, your top video and what works best here.', { net: meta.name })
          }
          actions={
            <>
              {!account && (
                <Link to="/settings#integrations" className="btn btn--primary">
                  {$t('Connect {net}', { net: meta.name })}
                </Link>
              )}
              <MetricsImport label={$t('Import a metrics file')} />
              <Button icon={<Plus />} onClick={() => openModal({ kind: 'stats' })}>
                {$t('Log statistics')}
              </Button>
            </>
          }
        />
      </div>
    );

  /* ── KPIs ── */
  const fromAccount = !!trend && trend.gained !== null;
  const kpis: { label: string; value: number | null; fmt?: (n: number) => string; d: number | null; pts?: boolean; note?: string }[] = [
    { label: $t('Views'), value: c.views, d: report.delta.views },
    { label: $t('Reach'), value: c.hasReach ? c.reach : null, d: report.delta.reach, note: c.hasReach ? undefined : $t('{net} doesn’t share it', { net: meta.name }) },
    { label: $t('Engagement rate'), value: c.engagement, fmt: (n) => `${n.toFixed(1)}%`, d: report.delta.engagement, pts: true },
    {
      label: meta.gained(),
      value: fromAccount ? trend!.gained! : c.followersGained,
      fmt: (n) => `${n > 0 ? '+' : ''}${compact(n)}`,
      d: fromAccount ? (trend!.prevGained && trend!.prevGained > 0 ? pctChange(trend!.gained!, trend!.prevGained) : null) : report.delta.followersGained,
      note: fromAccount ? (trend!.partial ? $t('since you connected') : $t('from your account')) : undefined,
    },
    { label: $t('Interactions'), value: c.interactions, d: report.delta.interactions },
    { label: $t('Posts'), value: c.posts, d: report.delta.posts },
  ];

  /* ── quality per 1,000 views ── */
  const rates: { key: string; label: string; value: number; prev: number | null; fmt: (n: number) => string; tip: string }[] = [
    { key: 'avg', label: $t('Average views per post'), value: c.avgViews, prev: hasPrev ? p!.avgViews : null, fmt: compact, tip: $t('All views ÷ posts') },
    { key: 'median', label: $t('Typical post (median)'), value: c.medianViews, prev: hasPrev ? p!.medianViews : null, fmt: compact, tip: $t('Half your posts get more than this: one viral hit doesn’t distort it') },
    { key: 'shares', label: $t('Shares per 1K views'), value: c.shareRate, prev: hasPrev ? p!.shareRate : null, fmt: (n) => n.toFixed(1), tip: $t('The clearest sign people recommend you') },
    ...(c.hasSaves ? [{ key: 'saves', label: $t('Saves per 1K views'), value: c.saveRate, prev: hasPrev ? p!.saveRate : null, fmt: (n: number) => n.toFixed(1), tip: $t('Content worth coming back to') }] : []),
    { key: 'comments', label: $t('Comments per 1K views'), value: c.commentRate, prev: hasPrev ? p!.commentRate : null, fmt: (n) => n.toFixed(1), tip: $t('Conversation your videos start') },
    ...(c.followersGained > 0
      ? [{ key: 'follows', label: net === 'youtube' ? $t('Subscribers per 1K views') : $t('Followers per 1K views'), value: c.followRate, prev: hasPrev ? p!.followRate : null, fmt: (n: number) => n.toFixed(1), tip: $t('How well views turn into audience') }]
      : []),
  ];

  const top = report.top;
  const standoutName: Record<Standout, string> = { shares: $t('Shares'), saves: $t('Saves'), comments: $t('Comments'), follows: meta.followers(), engagement: $t('Engagement') };

  /* ── when to post ── */
  const dayGroups = new Map(report.weekdays.map((g) => [Number(g.key), g]));
  const bestDay = best(report.weekdays, report.enough);
  const bestSlot = best(report.slots, report.enough && report.slots.reduce((a, g) => a + g.n, 0) >= MIN_POSTS);
  const bestFormat = best(report.formats, report.enough);
  const bestTopic = best(report.topics, report.enough);
  const timed = report.slots.reduce((a, g) => a + g.n, 0);

  const insight = [
    bestFormat && `${formatName(bestFormat.key)} ${x1(bestFormat.ratio)}`,
    bestTopic && `${bestTopic.key} ${x1(bestTopic.ratio)}`,
    bestDay && `${weekdayName(Number(bestDay.key))} ${x1(bestDay.ratio)}`,
    bestSlot && `${slotShort(bestSlot.key).toLowerCase()} ${x1(bestSlot.ratio)}`,
  ].filter(Boolean) as string[];

  // Followers drawn as growth since the first count (from 0, so the change is visible); raw counts if they ever dropped.
  const growth = (() => {
    const s = trend?.series ?? [];
    if (s.length < 2) return null;
    const base = s[0]!.value;
    const cumulative = s.every((x) => x.value >= base);
    return {
      labels: s.map((x) => format(new Date(`${x.date}T12:00`), 'd MMM')),
      values: s.map((x) => (cumulative ? x.value - base : x.value)),
      cumulative,
      label: cumulative ? $t('{followers} gained since {date}', { followers: meta.followers(), date: format(new Date(`${s[0]!.date}T12:00`), 'd MMM') }) : meta.followers(),
    };
  })();
  const timeline = report.timeline;
  const tlLabels = timeline.map((b) => format(new Date(`${b.start}T12:00`), report.monthly ? 'MMM yy' : 'd MMM'));

  const adapt = (r: (typeof repurpose)[number]) => {
    const st = useStore.getState();
    const target = myPlatforms[0];
    st.insert(
      'ideas',
      newIdea({
        title: r.post.title,
        description: $t('It got {x} your median views on {from}. Adapt it for {to}: same idea, native format, a new hook for the first second.', { x: x1(r.ratio), from: NET_META[r.from].name, to: meta.name }),
        platformIds: target ? [target.id] : [],
        format: (r.post.format as never) || '',
        category: r.post.category || 'Other',
        tags: ['kroo', 'repurpose'],
        priority: 'high',
      }),
    );
    setAdapted((a) => [...a, r.post.id]);
    toast($t('Saved to Ideas'), { description: r.post.title });
  };

  const th = (key: SortKey, label: string, cls = '') => (
    <th className={cls}>
      <button onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }))}>
        {label}
        {sort.key === key && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
      </button>
    </th>
  );

  return (
    <div className="net" style={{ '--net': meta.color } as CSSProperties}>
      {/* ── who and when ── */}
      <section className="panel net-hero">
        <div className="net-hero__id">
          {account?.avatar ? <img className="net-hero__avatar" src={account.avatar} alt="" referrerPolicy="no-referrer" loading="lazy" /> : <span className="net-hero__icon">{NET_ICON[net]}</span>}
          <div className="net-hero__who">
            <div className="net-hero__name">
              {meta.name}
              {account && <span className="subtle"> · {account.handle}</span>}
            </div>
            <div className="net-hero__sub">
              {account ? (
                <>
                  <b className="tnum">{compact(trend?.current ?? 0)}</b> {meta.followers().toLowerCase()}
                  {account.posts ? <> · <span className="tnum">{compact(account.posts)}</span> {$t('posts on the profile')}</> : null}
                </>
              ) : (
                <>
                  {$t('From your metrics files and the posts you log.')} <Link to="/settings#integrations" className="link">{$t('Connect {net}', { net: meta.name })}</Link>
                </>
              )}
            </div>
          </div>
        </div>
        <Segmented
          label={$t('Date range')}
          value={range}
          onChange={setRange}
          options={[
            { value: '7', label: '7d' },
            { value: '30', label: '30d' },
            { value: '90', label: '90d' },
            { value: '365', label: '1y' },
            { value: 'all', label: $t('All') },
          ]}
        />
      </section>

      {/* ── KPIs ── */}
      <section className="kpis panel net-kpis" aria-label={$t('Key numbers')}>
        {kpis.map((k) => (
          <div key={k.label} className="kpi">
            <span className="kpi__value display">{k.value === null ? '—' : <AnimatedNumber value={k.value} format={k.fmt ?? compact} />}</span>
            <span className="kpi__label">{k.label}</span>
            <span className="kpi__sub">
              {k.note ? <span className="subtle">{k.note} </span> : null}
              {k.value !== null && k.d !== null ? (
                <>
                  <Delta d={k.d} pts={k.pts} /> <span className="subtle">{$t('vs prev.')}</span>
                </>
              ) : !k.note ? (
                noPrev
              ) : null}
            </span>
          </div>
        ))}
      </section>

      {/* ── quality ── */}
      <section className="panel net-rates" aria-label={$t('Content quality')}>
        {rates.map((r) => (
          <div key={r.key} className="net-rate" data-tip={r.tip}>
            <span className="net-rate__value tnum">{r.fmt(r.value)}</span>
            <span className="net-rate__label">{r.label}</span>
            <Delta d={r.prev !== null ? pctChange(r.value, r.prev) : null} />
          </div>
        ))}
      </section>

      {c.posts === 0 ? (
        <div className="panel">
          <EmptyState compact icon={<BarChart3 />} title={$t('No posts in this range')} text={$t('Try a longer date range.')} />
        </div>
      ) : (
        <>
          {/* ── Kroo: plan with these numbers ── */}
          <section className="panel net-plan">
            <Mascot size={64} state="curious" followPointer />
            <div className="net-plan__text">
              <h3 className="display">{$t('Plan your {net} with these numbers', { net: meta.name })}</h3>
              <p className="subtle">
                {insight.length
                  ? $t('Kroo builds on what works for you here — {list} your median — and plans each video with hook, script, day and time.', { list: insight.join(' · ') })
                  : report.enough
                    ? $t('Nothing stands out clearly yet: Kroo mixes proven formats and tests one new thing a week.')
                    : MIN_POSTS - c.posts <= 1
                      ? $t('With 1 more post Kroo can tell what works best for you here. Meanwhile it plans with proven formats.')
                      : $t('With {n} more posts Kroo can tell what works best for you here. Meanwhile it plans with proven formats.', { n: MIN_POSTS - c.posts })}
              </p>
            </div>
            <div className="net-plan__actions">
              <Button icon={<CalendarRange />} onClick={() => setPlan('week')}>
                {$t('Plan my week')}
              </Button>
              <Button variant="lime" icon={<Wand2 />} onClick={() => setPlan('month')}>
                {$t('Plan my month')}
              </Button>
            </div>
          </section>

          {/* ── top video + views over time ── */}
          <div className="ov-grid net-grid--star">
            {top && (
              <section className="panel net-star">
                <div className="panel__head">
                  <h3 className="panel__title">{$t('Your top video')}</h3>
                  <span className="eyebrow">{periodLabel}</span>
                </div>
                <div className="panel__body">
                  <div className="net-star__title">{top.post.title}</div>
                  <div className="net-star__meta subtle">
                    <PlatformBadges ids={[top.post.platformId]} compact />
                    <span>{fmtDate(top.post.publishedDate, 'EEE d MMM')}{top.post.time ? ` · ${top.post.time}` : ''}</span>
                    {top.post.format && <span>· {formatName(top.post.format)}</span>}
                  </div>
                  <div className="net-star__big">
                    <span className="display tnum">{compact(top.post.views)}</span>
                    <span className="subtle">{$t('views')}</span>
                    {c.posts >= 3 && top.ratio >= 1.1 && <span className="badge badge--accent">{$t('{x} your typical video', { x: x1(top.ratio) })}</span>}
                  </div>
                  <dl className="net-star__stats">
                    <div><dt>{$t('Likes')}</dt><dd className="tnum">{compact(top.post.likes)}</dd></div>
                    <div><dt>{$t('Comments')}</dt><dd className="tnum">{compact(top.post.comments)}</dd></div>
                    <div><dt>{$t('Shares')}</dt><dd className="tnum">{compact(top.post.shares)}</dd></div>
                    {c.hasSaves && <div><dt>{$t('Saves')}</dt><dd className="tnum">{compact(top.post.saves)}</dd></div>}
                    <div><dt>{$t('Engagement')}</dt><dd className="tnum">{top.er.toFixed(1)}%</dd></div>
                  </dl>
                  {top.standouts.length > 0 && (
                    <div className="net-star__why">
                      <span className="subtle">{$t('Beat your usual:')}</span>
                      {top.standouts.map((s) => (
                        <span key={s.metric} className="chip chip--sm" title={$t('Per 1,000 views, compared with your other posts')}>
                          {standoutName[s.metric]} {x1(s.ratio)}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="net-star__actions">
                    <Button variant="lime" icon={<Sparkles />} onClick={() => setCoach(top.post)}>
                      {$t('Improve it with Kroo')}
                    </Button>
                    {top.post.url && (
                      <a className="btn" href={top.post.url} target="_blank" rel="noreferrer">
                        <ExternalLink size={15} aria-hidden /> {$t('Open on {net}', { net: meta.name })}
                      </a>
                    )}
                    <Button variant="ghost" icon={<Pencil />} iconOnly tip={$t('Edit numbers')} aria-label={$t('Edit numbers')} onClick={() => openModal({ kind: 'stats', id: top.post.id })} />
                  </div>
                </div>
              </section>
            )}
            <section className="panel">
              <div className="panel__head">
                <h3 className="panel__title">{$t('Views over time')}</h3>
                <span className="row" style={{ gap: 12, fontSize: 12 }}>
                  <span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: BRAND.lime }} />{$t('Views')}</span>
                  {c.hasReach && <span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: BRAND.royal }} />{$t('Reach')}</span>}
                  <span className="eyebrow">{report.monthly ? $t('monthly') : $t('weekly')}</span>
                </span>
              </div>
              <div className="panel__body">
                <LineChart
                  labels={tlLabels}
                  series={[...(c.hasReach ? [{ label: $t('Reach'), values: timeline.map((b) => b.reach), color: BRAND.royal }] : []), { label: $t('Views'), values: timeline.map((b) => b.views), color: BRAND.lime }]}
                  height={top ? 300 : 240}
                />
                <div className="net-tl-posts" aria-label={$t('Posts per period')}>
                  {timeline.map((b, i) => (
                    <span key={b.start} title={`${tlLabels[i]}: ${b.posts} · ${b.er.toFixed(1)}%`} className={cn(b.posts === 0 && 'is-empty')}>
                      {b.posts || ''}
                    </span>
                  ))}
                </div>
                <p className="net-foot subtle">{$t('Numbers under the chart: posts published in each period.')}</p>
              </div>
            </section>
          </div>

          {/* ── top 5 + when to post ── */}
          <div className="ov-grid">
            <section className="panel">
              <div className="panel__head">
                <h3 className="panel__title">{$t('Most viewed')}</h3>
                <span className="eyebrow">{$t('vs your median')}</span>
              </div>
              <div className="panel__body">
                <ol className="top-posts">
                  {report.ranked.slice(0, 5).map((r, i) => (
                    <li key={r.id}>
                      <span className="top-posts__rank display">{i + 1}</span>
                      <button className="grow" style={{ textAlign: 'left', minWidth: 0 }} onClick={() => openModal({ kind: 'stats', id: r.id })}>
                        <div className="truncate" style={{ fontWeight: 600 }}>{r.title}</div>
                        <div className="row subtle" style={{ fontSize: 12, gap: 8 }}>
                          <PlatformBadges ids={[r.platformId]} compact />
                          {fmtDate(r.publishedDate, 'd MMM')} · {erOf(r).toFixed(1)}%
                        </div>
                      </button>
                      <span className="top-posts__val tnum">
                        {compact(r.views)}
                        {c.medianViews > 0 && <small className="net-ratio">{x1(r.views / c.medianViews)}</small>}
                      </span>
                      <Button variant="ghost" size="sm" iconOnly icon={<Wand2 />} tip={$t('Improve it with Kroo')} aria-label={$t('Improve {title} with Kroo', { title: r.title })} onClick={() => setCoach(r)} />
                    </li>
                  ))}
                </ol>
              </div>
            </section>
            <section className="panel">
              <div className="panel__head">
                <h3 className="panel__title">{$t('When to post')}</h3>
                <span className="eyebrow">{$t('median views')}</span>
              </div>
              <div className="panel__body">
                <BarChart
                  data={Array.from({ length: 7 }, (_, i) => ({ label: shortDay(i), value: dayGroups.get(i)?.median ?? 0, color: bestDay && Number(bestDay.key) === i ? meta.color : undefined }))}
                  height={150}
                  highlight={bestDay ? Number(bestDay.key) : undefined}
                />
                <p className="net-foot">
                  {bestDay
                    ? $t('Best day: {day} — {x} your median ({n} posts).', { day: weekdayName(Number(bestDay.key)), x: x1(bestDay.ratio), n: bestDay.n })
                    : report.enough
                      ? $t('No day clearly beats the others yet.')
                      : $t('At least {n} posts in the period to compare days.', { n: MIN_POSTS })}
                </p>
                {timed >= 2 ? (
                  <div className="net-slots">
                    <RankBars
                      data={report.slots.map((g) => ({ key: g.key, label: slotName(g.key), value: g.median, sub: g.n === 1 ? $t('1 post · {x} your median', { x: x1(g.ratio) }) : $t('{n} posts · {x} your median', { n: g.n, x: x1(g.ratio) }), color: bestSlot?.key === g.key ? meta.color : undefined }))}
                    />
                  </div>
                ) : (
                  <p className="net-foot subtle">{$t('Times appear for posts imported from your account or a metrics file, or with a publish time in Content Studio.')}</p>
                )}
              </div>
            </section>
          </div>

          {/* ── formats & topics + audience & rhythm ── */}
          <div className="ov-grid">
            <section className="panel">
              <div className="panel__head">
                <h3 className="panel__title">{$t('Formats and topics')}</h3>
                <span className="eyebrow">{$t('vs your median')}</span>
              </div>
              <div className="panel__body net-groups">
                {report.formats.length + report.topics.length === 0 || (report.formats.length < 2 && report.topics.length < 2) ? (
                  <p className="subtle">{$t('Give your posts a format and a topic (Log statistics) to see which ones work best here.')}</p>
                ) : (
                  <>
                    {report.formats.length >= 2 && (
                      <div>
                        <h4 className="net-sub">{$t('Format')}</h4>
                        <RankBars data={report.formats.map((g) => ({ key: g.key, label: formatName(g.key), value: g.ratio, sub: g.n === 1 ? $t('1 post · {er}% engagement', { er: g.er.toFixed(1) }) : $t('{n} posts · {er}% engagement', { n: g.n, er: g.er.toFixed(1) }), color: g.ratio >= 1.15 ? meta.color : undefined }))} format={x1} />
                      </div>
                    )}
                    {report.topics.length >= 2 && (
                      <div>
                        <h4 className="net-sub">{$t('Topic')}</h4>
                        <RankBars data={report.topics.slice(0, 6).map((g) => ({ key: g.key, label: g.key, value: g.ratio, sub: g.n === 1 ? $t('1 post · {er}% engagement', { er: g.er.toFixed(1) }) : $t('{n} posts · {er}% engagement', { n: g.n, er: g.er.toFixed(1) }), color: g.ratio >= 1.15 ? meta.color : undefined }))} format={x1} />
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>
            <section className="panel">
              <div className="panel__head">
                <h3 className="panel__title">{$t('Audience and rhythm')}</h3>
                {trend && <span className="eyebrow">{meta.followers().toLowerCase()}</span>}
              </div>
              <div className="panel__body">
                {trend ? (
                  <div className="net-aud">
                    <div className="net-aud__now">
                      <span className="display tnum">{compact(trend.current)}</span>
                      {trend.gained !== null && (
                        <span className={cn('delta', trend.gained >= 0 ? 'delta--up' : 'delta--down')}>
                          {trend.gained >= 0 ? '+' : ''}
                          {compact(trend.gained)} · {trend.partial ? $t('since you connected') : periodLabel}
                        </span>
                      )}
                    </div>
                    {growth && (
                      <>
                        <LineChart labels={growth.labels} series={[{ label: growth.label, values: growth.values, color: meta.color }]} height={130} format={(n) => (growth.cumulative && n > 0 ? `+${compact(n)}` : compact(n))} />
                        {growth.cumulative && <p className="net-foot subtle">{growth.label}</p>}
                      </>
                    )}
                    <ul className="net-aud__facts">
                      {trend.perDay !== null && <li>{$t('Trend (last 4 weeks): {n} a day', { n: `${trend.perDay >= 0 ? '+' : ''}${trend.perDay.toFixed(1)}` })}</li>}
                      {trend.in30 !== null && <li>{$t('In 30 days: about {n} if the trend holds', { n: compact(trend.in30) })}</li>}
                      {trend.milestone && <li><b>{$t('Next milestone: {n} in about {d} days', { n: compact(trend.milestone.target), d: trend.milestone.days })}</b></li>}
                      {trend.perDay === null && <li className="subtle">{$t('The forecast appears after a week of daily counts.')}</li>}
                    </ul>
                  </div>
                ) : (
                  <p className="subtle net-aud__cta">
                    {$t('Connect your {net} account to see your follower curve, a 30-day forecast and your next milestone.', { net: meta.name })}{' '}
                    <Link to="/settings#integrations" className="link">{$t('Connect {net}', { net: meta.name })}</Link>
                  </p>
                )}
                <div className="net-rhythm">
                  <div><b className="tnum">{report.cadence.perWeek.toFixed(1)}</b><span>{$t('posts a week')}</span></div>
                  <div><b className="tnum">{report.cadence.activeWeeks}/{report.cadence.weeks}</b><span>{$t('weeks with posts')}</span></div>
                  <div className={cn(report.cadence.daysSinceLast !== null && report.cadence.daysSinceLast > 7 && 'is-warn')}>
                    <b className="tnum">{report.cadence.daysSinceLast ?? '—'}</b>
                    <span>{$t('days since the last one')}</span>
                  </div>
                  <div><b className="tnum">{report.cadence.longestGap}</b><span>{$t('longest gap (days)')}</span></div>
                </div>
                {report.cadence.daysSinceLast !== null && report.cadence.daysSinceLast > 7 && (
                  <p className="net-foot net-warn">{$t('{n} days without posting here: a steady rhythm helps the algorithm show you again.', { n: report.cadence.daysSinceLast })}</p>
                )}
              </div>
            </section>
          </div>

          {/* ── post it there too ── */}
          {others.length > 0 && (
            <section className="panel net-reuse">
              <div className="panel__head">
                <h3 className="panel__title">
                  <Recycle size={16} aria-hidden /> {$t('Recycle your hits on {net}', { net: meta.name })}
                </h3>
                <span className="eyebrow">{$t('last 120 days')}</span>
              </div>
              <div className="panel__body">
                {repurpose.length === 0 ? (
                  <p className="subtle">{$t('When a video does at least 1.5× your median on another network and isn’t on {net} yet, it shows up here.', { net: meta.name })}</p>
                ) : (
                  <ul className="net-reuse__list">
                    {repurpose.map((r) => (
                      <li key={r.post.id}>
                        <span className="net-reuse__from" style={{ '--from': NET_META[r.from].color } as CSSProperties}>
                          {NET_ICON[r.from]}
                        </span>
                        <div className="grow" style={{ minWidth: 0 }}>
                          <div className="truncate" style={{ fontWeight: 600 }}>{r.post.title}</div>
                          <div className="subtle" style={{ fontSize: 12 }}>
                            {$t('{x} your median on {from} · {views} views', { x: x1(r.ratio), from: NET_META[r.from].name, views: compact(r.post.views) })}
                          </div>
                        </div>
                        {adapted.includes(r.post.id) ? (
                          <span className="badge badge--accent"><Check size={12} /> {$t('In Ideas')}</span>
                        ) : (
                          <Button size="sm" icon={<Plus />} onClick={() => adapt(r)}>
                            {$t('Adapt for {net}', { net: meta.name })}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {/* ── every post ── */}
          <div className="table-wrap net-table">
            <table className="table">
              <thead>
                <tr>
                  <th>{$t('Post')}</th>
                  {th('date', $t('Date'), 'hide-mobile')}
                  {th('views', $t('Views'), 'num')}
                  {th('er', $t('Eng.'), 'num')}
                  {th('shares', $t('Shares/1K'), 'num hide-mobile')}
                  {th('ratio', $t('vs median'), 'num')}
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => openModal({ kind: 'stats', id: r.id })}>
                    <td style={{ maxWidth: 340 }}>
                      <div className="truncate" style={{ fontWeight: 600 }}>{r.title}</div>
                      <div className="row subtle" style={{ fontSize: 12, gap: 8 }}>
                        <PlatformBadges ids={[r.platformId]} compact />
                        {[r.format && formatName(r.format), r.category].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="hide-mobile tnum subtle">
                      {fmtDate(r.publishedDate, 'd MMM yy')}
                      {r.time ? ` · ${r.time}` : ''}
                    </td>
                    <td className="num">{compact(r.views)}</td>
                    <td className="num">{erOf(r).toFixed(1)}%</td>
                    <td className="num hide-mobile">{r.views ? ((r.shares / r.views) * 1000).toFixed(1) : '—'}</td>
                    <td className={cn('num', c.medianViews > 0 && r.views / c.medianViews >= 1.5 && 'net-hot')}>{c.medianViews > 0 ? x1(r.views / c.medianViews) : '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="sm" iconOnly icon={<Wand2 />} tip={$t('Improve it with Kroo')} aria-label={$t('Improve {title} with Kroo', { title: r.title })} onClick={() => setCoach(r)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <details className="net-method">
        <summary>{$t('How these numbers are calculated')}</summary>
        <ul>
          <li>{$t('Engagement rate = (likes + comments + shares + saves) ÷ reach × 100. When the network doesn’t share reach, ÷ views.')}</li>
          <li>{$t('Per 1K views = that count ÷ views × 1,000, so videos of any size compare fairly.')}</li>
          <li>{$t('×median = a post’s views ÷ the median views of your posts in the period: the typical post, not distorted by one viral hit.')}</li>
          <li>{$t('Changes compare with the previous period of the same length.')}</li>
          <li>{$t('«Best» needs at least {n} posts in the period and 2 in the group, and 1.15× your median or more.', { n: MIN_POSTS })}</li>
          <li>{$t('Follower forecast: a straight line through the last 4 weeks of daily counts from your connected account. It’s a projection, not a promise.')}</li>
        </ul>
      </details>

      {coach && <CoachModal net={net} post={coach} report={report} onClose={() => setCoach(null)} />}
      {plan && <NetPlanModal net={net} horizon={plan} posts={posts} trend={trend} onClose={() => setPlan(null)} />}
    </div>
  );
}

export type { NetReport };
