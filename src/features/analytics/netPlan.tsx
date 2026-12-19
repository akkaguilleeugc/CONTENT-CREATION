/* «Plan my week / month» for one network (Analytics → Instagram / YouTube / TikTok).
   Days and times come from what works for the person on that network; Kroo writes each video from their
   numbers there (KROOPY AI with an account, proven formats otherwise). Only what they keep is created. */
import { format } from 'date-fns';
import { ArrowLeft, CalendarDays, CalendarPlus, Clapperboard, Download, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/overlay';
import { Button, Checkbox, ChipToggle, Field, Input, Segmented } from '@/components/ui';
import { FORMATS } from '@/lib/constants';
import { $t } from '@/lib/i18n';
import { MIN_POSTS, netReport, reportBrief, type FollowerTrend, type Net, type NetPost } from '@/lib/networkStats';
import { aiPlan, applyPlan, busyPublishDays, PlanError, templatePlan, type WeekPlan } from '@/lib/plan';
import { useStore } from '@/lib/store';
import { useSync } from '@/lib/sync';
import type { CreatorProfile } from '@/lib/types';
import { track } from '@/lib/usage';
import { cn, nowISO, todayStr } from '@/lib/utils';
import { googleCalendarLink, suggestSlots, whatWorks, type Slot } from '@/lib/whatWorks';
import { calEvent, downloadIcs } from '@/features/planner';
import { slotName, weekdayName } from '@/features/whatWorks';
import { NET_META, netPlatforms } from './net';

type Horizon = 'week' | 'month';
const COUNTS: Record<Horizon, number[]> = { week: [1, 2, 3, 4, 5, 7], month: [4, 6, 8, 12, 16] };
const formatName = (id: string) => FORMATS.find((f) => f.id === id)?.label ?? id;
const nearest = (list: number[], n: number) => list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), list[0]!);

/** A little above their current rhythm: consistency first, then growth. */
function suggested(h: Horizon, perWeek: number) {
  if (perWeek <= 0) return h === 'week' ? 3 : 6;
  return h === 'week' ? nearest(COUNTS.week, Math.max(2, Math.ceil(perWeek))) : nearest(COUNTS.month, Math.max(4, Math.round(perWeek * 4.3)));
}

export function NetPlanModal({ net, horizon: initial, posts, trend, onClose }: { net: Net; horizon: Horizon; posts: NetPost[]; trend: FollowerTrend | null; onClose: () => void }) {
  const meta = NET_META[net];
  const settings = useStore((s) => s.settings);
  const user = useSync((s) => s.user);
  const navigate = useNavigate();
  const today = todayStr();
  // Plans read the last 90 days (all time when that is too little), whatever range the page shows.
  const basis = useMemo(() => {
    const r90 = netReport(net, posts, today, 90);
    return r90.cur.posts >= MIN_POSTS ? r90 : netReport(net, posts, today, null);
  }, [net, posts, today]);
  const mine = netPlatforms(net, settings.platforms);
  const used = new Set(basis.ranked.map((p) => p.platformId));
  const [horizon, setHorizon] = useState<Horizon>(initial);
  const [count, setCount] = useState(() => suggested(initial, basis.cadence.perWeek));
  const [niche, setNiche] = useState(settings.creator?.niche ?? '');
  const [platformIds, setPlatformIds] = useState<string[]>(() => {
    const withPosts = mine.filter((p) => used.has(p.id)).map((p) => p.id);
    return withPosts.length ? withPosts : mine.slice(0, 1).map((p) => p.id);
  });
  const [step, setStep] = useState<'setup' | 'loading' | 'review' | 'done'>('setup');
  const [plan, setPlan] = useState<WeekPlan | null>(null);
  const [keep, setKeep] = useState<boolean[]>([]);
  const [note, setNote] = useState('');
  const [why, setWhy] = useState('');
  const [kept, setKept] = useState<WeekPlan['videos']>([]);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const pickHorizon = (h: Horizon) => {
    setHorizon(h);
    setCount(suggested(h, basis.cadence.perWeek));
  };

  const generate = async () => {
    const n = niche.trim();
    if (!n) return;
    setStep('loading');
    setNote('');
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    const since = new Date(Date.parse(`${today}T12:00:00Z`) - 89 * 864e5).toISOString().slice(0, 10);
    const ww = whatWorks(posts.filter((p) => p.publishedDate >= since && p.publishedDate <= today));
    const slots: Slot[] = suggestSlots(ww, count, busyPublishDays(), new Date(), horizon === 'week' ? 7 : 28);
    const dates = slots.map((x) => x.date);
    const bestDay = ww.days[0] && ww.days[0].ratio >= 1.15 && slots.some((x) => x.best) ? weekdayName(Number(ww.days[0].key)) : '';
    const time = slots.find((x) => x.time)?.time ?? '';
    const slot = time ? ww.slots[0]?.key : '';
    setWhy(
      bestDay || slot
        ? $t('Days and times from your {net} numbers: {when}.', { net: meta.name, when: [bestDay, slot ? slotName(slot).replace(/\s*\(.*\)$/, '').toLowerCase() : ''].filter(Boolean).join(' · ') })
        : $t('Spread evenly: there aren’t enough {net} posts yet to pick days and times from your numbers.', { net: meta.name }),
    );
    const names = platformIds.map((id) => settings.platforms.find((p) => p.id === id)?.name).filter(Boolean) as string[];
    const profile: CreatorProfile = { ...(settings.creator ?? { audience: '', goal: 'grow', weeklyTarget: 3, updatedAt: nowISO() }), niche: n, platformIds, updatedAt: nowISO() } as CreatorProfile;
    if (!settings.creator?.niche) useStore.getState().setSettings({ creator: profile });
    let out: WeekPlan;
    try {
      out = await aiPlan(profile, settings.platforms, dates, 'network', ctrl.signal, { network: meta.name, brief: reportBrief(basis, { net: meta.name, format: formatName }, trend), platforms: names.length ? names : [meta.name] });
    } catch (e) {
      if (ctrl.signal.aborted) return;
      out = templatePlan(profile, settings.platforms, dates);
      const err = e as PlanError;
      if (err.status !== 401) setNote(err.status === 429 ? err.message : $t('KROOPY AI isn’t available right now, so Kroo used proven formats for your niche.'));
    }
    if (ctrl.signal.aborted) return;
    out = { ...out, videos: out.videos.map((v) => ({ ...v, time: slots.find((x) => x.date === v.date)?.time || undefined })) };
    track('net_plan');
    setPlan(out);
    setKeep(out.videos.map(() => true));
    setStep('review');
  };

  const accept = () => {
    if (!plan) return;
    const ids = applyPlan(plan, keep, settings.platforms);
    setKept(plan.videos.filter((_, i) => keep[i] !== false));
    track('plan_applied');
    if (ids.length) setStep('done');
  };

  const keptCount = keep.filter(Boolean).length;
  const rhythm = basis.cadence.perWeek;
  const title = horizon === 'week' ? $t('Your {net} week with Kroo', { net: meta.name }) : $t('Your {net} month with Kroo', { net: meta.name });

  return (
    <Modal open onClose={onClose} size="lg" title={<span className="row gap-8"><Sparkles size={18} /> {title}</span>} initialFocus={step === 'setup'}>
      <div className="planner">
        {step === 'setup' && (
          <form
            className="planner__profile"
            onSubmit={(e) => {
              e.preventDefault();
              void generate();
            }}
          >
            <div className="planner__intro">
              <Mascot size={80} state="curious" followPointer />
              <p>
                {basis.cur.posts
                  ? $t('Kroo reads your {n} {net} posts ({period}) and plans each video with hook, script, day and time: more of what works for you there, less of what doesn’t.', {
                      n: basis.cur.posts,
                      net: meta.name,
                      period: basis.days ? $t('last {n} days', { n: basis.days }) : $t('all time'),
                    })
                  : $t('No {net} posts with numbers yet: Kroo plans with proven formats, and learns as your numbers come in.', { net: meta.name })}
              </p>
            </div>
            <Field label={$t('Plan')}>
              <Segmented label={$t('Plan')} value={horizon} onChange={pickHorizon} options={[{ value: 'week', label: $t('Next 7 days') }, { value: 'month', label: $t('Next 4 weeks') }]} />
            </Field>
            <Field label={horizon === 'week' ? $t('Videos this week') : $t('Videos this month')} hint={rhythm > 0 ? $t('You post {n} a week here now. Kroo suggests {s}.', { n: rhythm.toFixed(1), s: suggested(horizon, rhythm) }) : undefined}>
              <div className="chips">
                {COUNTS[horizon].map((n) => (
                  <button key={n} type="button" className={cn('chip', count === n && 'chip--on')} aria-pressed={count === n} onClick={() => setCount(n)}>
                    {n}
                  </button>
                ))}
              </div>
            </Field>
            {mine.length > 1 && (
              <Field label={$t('Where on {net}', { net: meta.name })}>
                <ChipToggle options={mine.map((p) => ({ value: p.id, label: p.name, color: p.color }))} value={platformIds} onChange={(v) => v.length && setPlatformIds(v)} />
              </Field>
            )}
            {!settings.creator?.niche && (
              <Field label={$t('What is your content about?')}>
                <Input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder={$t('e.g. cheap healthy recipes for students')} maxLength={120} />
              </Field>
            )}
            <div className="planner__actions">
              <Button type="submit" variant="lime" size="lg" icon={<Wand2 />} disabled={!niche.trim()}>
                {horizon === 'week' ? $t('Kroo, plan my week') : $t('Kroo, plan my month')}
              </Button>
            </div>
          </form>
        )}

        {step === 'loading' && (
          <div className="planner__loading" aria-live="polite">
            <Mascot size={120} state="thinking" />
            <p className="display">{horizon === 'week' ? $t('Kroo is planning your week…') : $t('Kroo is planning your month…')}</p>
            <p className="subtle">{$t('From your {net} numbers: hooks, scripts and the best day for each video.', { net: meta.name })}</p>
          </div>
        )}

        {step === 'review' && plan && (
          <div className="planner__review">
            <div className="planner__bubble">
              <Mascot size={56} state="proud" />
              <p>{plan.intro}</p>
            </div>
            {note && <p className="planner__note">{note}</p>}
            {why && <p className="planner__why">{why}</p>}
            {plan.source === 'template' && !user && (
              <p className="planner__note">
                {$t('Create a free account and Kroo will personalise every plan with AI.')} <Link to="/account" className="link" onClick={onClose}>{$t('Create account')}</Link>
              </p>
            )}
            <ul className="planner__list">
              {plan.videos.map((v, i) => (
                <li key={i} className={cn('plan-video', !keep[i] && 'plan-video--off')}>
                  <Checkbox checked={keep[i] !== false} onChange={(on) => setKeep(keep.map((k, j) => (j === i ? on : k)))} label={$t('Keep {title}', { title: v.title })} />
                  <div className="plan-video__main">
                    <div className="plan-video__meta">
                      <span className="badge badge--accent">
                        {format(new Date(`${v.date}T12:00`), 'EEE d MMM')}
                        {v.time ? ` · ${v.time}` : ''}
                      </span>
                      <span className="badge">{v.platform}</span>
                    </div>
                    <strong className="plan-video__title">{v.title}</strong>
                    <p className="plan-video__hook">«{v.hook}»</p>
                    <details className="plan-video__more">
                      <summary>{$t('Script and caption')}</summary>
                      <p className="plan-video__body">{v.body}</p>
                      <p><b>{$t('Call to action')}:</b> {v.cta}</p>
                      <p className="subtle">{v.caption}</p>
                    </details>
                    {v.why && <p className="plan-video__why subtle">{v.why}</p>}
                  </div>
                </li>
              ))}
            </ul>
            <div className="planner__actions">
              <Button type="button" variant="ghost" icon={<ArrowLeft />} onClick={() => setStep('setup')}>
                {$t('Edit details')}
              </Button>
              <Button type="button" icon={<RefreshCw />} onClick={() => void generate()}>
                {$t('Another plan')}
              </Button>
              <Button type="button" variant="lime" size="lg" disabled={!keptCount} onClick={accept}>
                {keptCount === 1 ? $t('Add 1 video to my calendar') : $t('Add {n} videos to my calendar', { n: keptCount })}
              </Button>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="planner__done">
            <Mascot size={128} state="celebrate" />
            <h3 className="display">{horizon === 'week' ? $t('Your week is ready') : $t('Your month is ready')}</h3>
            <p className="subtle">{kept.length === 1 ? $t('1 video is waiting in Content Studio with its script, recording day and publish day.') : $t('{n} videos are waiting in Content Studio with their scripts, recording days and publish days.', { n: kept.length })}</p>
            {kept.length > 0 && (
              <div className="planner__gcal">
                <p className="subtle">{$t('Want them in Google Calendar too? Tap each one, or download them all for any calendar app.')}</p>
                <ul>
                  {kept.map((v, i) => (
                    <li key={i}>
                      <span className="truncate">
                        {format(new Date(`${v.date}T12:00`), 'EEE d MMM')}
                        {v.time ? ` · ${v.time}` : ''} — {v.title}
                      </span>
                      <a className="btn btn--sm" href={googleCalendarLink(calEvent(v))} target="_blank" rel="noreferrer">
                        <CalendarPlus size={14} aria-hidden /> Google Calendar
                      </a>
                    </li>
                  ))}
                </ul>
                <Button size="sm" variant="ghost" icon={<Download />} onClick={() => downloadIcs(kept)}>
                  {$t('Download all (.ics)')}
                </Button>
              </div>
            )}
            <div className="planner__actions planner__actions--center">
              <Button icon={<CalendarDays />} onClick={() => { onClose(); navigate('/calendar'); }}>
                {$t('See calendar')}
              </Button>
              <Button variant="lime" icon={<Clapperboard />} onClick={() => { onClose(); navigate('/studio'); }}>
                {$t('Open Content Studio')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
