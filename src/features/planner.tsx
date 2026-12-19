/* «Your week with Kroo» — the first minute in KROOPY and every Monday after.
   1 · what you make, where and how often   2 · Kroo plans the week   3 · keep what you like → Content Studio */
import { format } from 'date-fns';
import { ArrowLeft, CalendarDays, CalendarPlus, Clapperboard, Download, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { create } from 'zustand';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/overlay';
import { Button, Checkbox, ChipToggle, Field, Input } from '@/components/ui';
import { $t } from '@/lib/i18n';
import { aiPlan, applyPlan, busyPublishDays, PlanError, templatePlan, type WeekPlan } from '@/lib/plan';
import { currentWhatWorks, slotName, weekdayName } from '@/features/whatWorks';
import { googleCalendarLink, icsFile, suggestSlots, type Slot } from '@/lib/whatWorks';
import { useStore } from '@/lib/store';
import { useSync } from '@/lib/sync';
import type { CreatorGoal, CreatorProfile } from '@/lib/types';
import { toast } from '@/lib/ui';
import { track } from '@/lib/usage';
import { cn, downloadBlob, nowISO } from '@/lib/utils';

type Mode = 'first' | 'week';
export const usePlanner = create<{ open: boolean; mode: Mode; edit: boolean }>(() => ({ open: false, mode: 'week', edit: false }));
/** `edit` starts on the details step even when they are already saved. */
export const openPlanner = (mode: Mode = 'week', edit = false) => usePlanner.setState({ open: true, mode, edit });

export function PlannerHost() {
  const { open, mode, edit } = usePlanner();
  if (!open) return null;
  return <Planner mode={mode} edit={edit} onClose={() => usePlanner.setState({ open: false })} />;
}

const NICHES = () => [
  $t('Fitness'), $t('Cooking'), $t('Tech'), $t('Fashion'), $t('Travel'), $t('Gaming'),
  $t('Education'), $t('Comedy'), $t('Beauty'), $t('Personal finance'), $t('Lifestyle vlogs'), $t('Music'),
];
const GOALS = (): { value: CreatorGoal; label: string }[] => [
  { value: 'grow', label: $t('Grow my audience') },
  { value: 'monetize', label: $t('Earn from content') },
  { value: 'consistency', label: $t('Post consistently') },
  { value: 'brand', label: $t('Build my brand') },
];
const PER_WEEK = [1, 2, 3, 4, 5, 7];

function Planner({ mode, edit, onClose }: { mode: Mode; edit: boolean; onClose: () => void }) {
  const settings = useStore((s) => s.settings);
  const user = useSync((s) => s.user);
  const navigate = useNavigate();
  const saved = settings.creator;
  const [step, setStep] = useState<'profile' | 'loading' | 'review' | 'done'>(mode === 'week' && saved?.niche && !edit ? 'loading' : 'profile');
  const [profile, setProfile] = useState<CreatorProfile>(
    () =>
      saved ?? {
        niche: '',
        audience: '',
        goal: 'grow',
        platformIds: settings.platforms.filter((p) => ['tiktok', 'ig_reels'].includes(p.id)).map((p) => p.id),
        weeklyTarget: 3,
        updatedAt: nowISO(),
      },
  );
  const [plan, setPlan] = useState<WeekPlan | null>(null);
  const [keep, setKeep] = useState<boolean[]>([]);
  const [note, setNote] = useState('');
  const [created, setCreated] = useState(0);
  const [kept, setKeptVideos] = useState<WeekPlan['videos']>([]);
  const [why, setWhy] = useState('');
  const abort = useRef<AbortController | null>(null);

  const generate = async (p: CreatorProfile) => {
    setStep('loading');
    setNote('');
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    // Days and times from what works for this person (their own numbers); an even spread when there aren't enough yet.
    const ww = currentWhatWorks();
    const slots: Slot[] = suggestSlots(ww, p.weeklyTarget, busyPublishDays());
    const dates = slots.map((x) => x.date);
    const bestDay = ww.days[0] && ww.days[0].ratio >= 1.15 && slots.some((x) => x.best) ? weekdayName(Number(ww.days[0].key)) : '';
    const time = slots.find((x) => x.time)?.time ?? '';
    const slotKey = time ? ww.slots[0]?.key : '';
    setWhy(
      bestDay && slotKey
        ? $t('Days and times from your numbers: {day} and the {slot} are when your videos do best.', { day: bestDay, slot: slotName(slotKey).replace(/\s*\(.*\)$/, '').toLowerCase() })
        : bestDay
          ? $t('Days from your numbers: {day} is when your videos do best.', { day: bestDay })
          : slotKey
            ? $t('Times from your numbers: the {slot} is when your videos do best.', { slot: slotName(slotKey).replace(/\s*\(.*\)$/, '').toLowerCase() })
            : '',
    );
    let out: WeekPlan;
    try {
      out = await aiPlan(p, settings.platforms, dates, mode, ctrl.signal);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      out = templatePlan(p, settings.platforms, dates);
      const err = e as PlanError;
      if (err.status !== 401) setNote(err.status === 429 ? err.message : $t('KROOPY AI isn’t available right now, so Kroo used proven formats for your niche.'));
    }
    if (ctrl.signal.aborted) return;
    out = { ...out, videos: out.videos.map((v) => ({ ...v, time: slots.find((x) => x.date === v.date)?.time || undefined })) };
    track('plan_generated');
    setPlan(out);
    setKeep(out.videos.map(() => true));
    setStep('review');
  };

  // Monday with a saved profile: go straight to the plan.
  useEffect(() => {
    if (step === 'loading' && !plan && saved?.niche) void generate(saved);
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitProfile = () => {
    const p = { ...profile, niche: profile.niche.trim(), audience: profile.audience.trim(), updatedAt: nowISO() };
    if (!p.niche) return toast($t('Tell Kroo what your content is about'), { tone: 'error' });
    useStore.getState().setSettings({ creator: p });
    if (mode === 'first') track('onboarding_done');
    void generate(p);
  };

  const accept = () => {
    if (!plan) return;
    const ids = applyPlan(plan, keep, settings.platforms);
    setKeptVideos(plan.videos.filter((_, i) => keep[i] !== false));
    track('plan_applied');
    setCreated(ids.length);
    setStep('done');
  };

  const keptCount = keep.filter(Boolean).length;
  const title = mode === 'first' ? $t('Your first week with Kroo') : $t('Your week with Kroo');

  return (
    <Modal open onClose={onClose} title={<span className="row gap-8"><Sparkles size={18} /> {title}</span>} size="lg" initialFocus={step === 'profile'}>
      <div className="planner">
        {step === 'profile' && (
          <form
            className="planner__profile"
            onSubmit={(e) => {
              e.preventDefault();
              submitProfile();
            }}
          >
            <div className="planner__intro">
              <Mascot size={88} state="curious" followPointer />
              <p>{mode === 'first' ? $t('Three quick answers and Kroo plans your first week: videos with hook, script and publish day.') : $t('Check your details and Kroo plans this week’s videos.')}</p>
            </div>
            <Field label={$t('What is your content about?')}>
              <Input value={profile.niche} onChange={(e) => setProfile({ ...profile, niche: e.target.value })} placeholder={$t('e.g. cheap healthy recipes for students')} maxLength={120} />
            </Field>
            <div className="chips planner__niches">
              {NICHES().map((n) => (
                <button key={n} type="button" className={cn('chip chip--sm', profile.niche === n && 'chip--on')} onClick={() => setProfile({ ...profile, niche: n })}>
                  {n}
                </button>
              ))}
            </div>
            <Field label={$t('Who is it for?')} hint={$t('Optional')}>
              <Input value={profile.audience} onChange={(e) => setProfile({ ...profile, audience: e.target.value })} placeholder={$t('e.g. 18–25, starting from zero')} maxLength={160} />
            </Field>
            <Field label={$t('Where do you post?')}>
              <ChipToggle options={settings.platforms.map((p) => ({ value: p.id, label: p.name, color: p.color }))} value={profile.platformIds} onChange={(v) => setProfile({ ...profile, platformIds: v })} />
            </Field>
            <Field label={$t('Videos per week')}>
              <div className="chips">
                {PER_WEEK.map((n) => (
                  <button key={n} type="button" className={cn('chip', profile.weeklyTarget === n && 'chip--on')} aria-pressed={profile.weeklyTarget === n} onClick={() => setProfile({ ...profile, weeklyTarget: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </Field>
            <Field label={$t('Main goal')}>
              <ChipToggle multiple={false} options={GOALS()} value={[profile.goal]} onChange={(v) => v[0] && setProfile({ ...profile, goal: v[0] as CreatorGoal })} />
            </Field>
            <div className="planner__actions">
              {mode === 'first' && (
                <Button type="button" variant="ghost" onClick={onClose}>
                  {$t('Skip for now')}
                </Button>
              )}
              <Button type="submit" variant="lime" size="lg" icon={<Wand2 />}>
                {$t('Kroo, plan my week')}
              </Button>
            </div>
          </form>
        )}

        {step === 'loading' && (
          <div className="planner__loading" aria-live="polite">
            <Mascot size={120} state="thinking" />
            <p className="display">{$t('Kroo is planning your week…')}</p>
            <p className="subtle">{$t('Hooks, scripts and the best day for each video.')}</p>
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
                {$t('Create a free account and Kroo will personalise every week with AI.')} <Link to="/account" className="link" onClick={onClose}>{$t('Create account')}</Link>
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
              <Button type="button" variant="ghost" icon={<ArrowLeft />} onClick={() => setStep('profile')}>
                {$t('Edit details')}
              </Button>
              <Button type="button" icon={<RefreshCw />} onClick={() => void generate(useStore.getState().settings.creator ?? profile)}>
                {$t('Another plan')}
              </Button>
              <Button type="button" variant="lime" size="lg" disabled={!keptCount} onClick={accept}>
                {keptCount === 1 ? $t('Add 1 video to my week') : $t('Add {n} videos to my week', { n: keptCount })}
              </Button>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="planner__done">
            <Mascot size={128} state="celebrate" />
            <h3 className="display">{$t('Your week is ready')}</h3>
            <p className="subtle">{created === 1 ? $t('1 video is waiting in Content Studio with its script, recording day and publish day.') : $t('{n} videos are waiting in Content Studio with their scripts, recording days and publish days.', { n: created })}</p>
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

export const calEvent = (v: WeekPlan['videos'][number]) => ({
  title: $t('Post: {title}', { title: v.title }),
  date: v.date,
  time: v.time,
  minutes: 30,
  details: [`${$t('Hook')}: «${v.hook}»`, v.platform, v.caption].filter(Boolean).join('\n\n'),
});

export function downloadIcs(videos: WeekPlan['videos']) {
  downloadBlob(new Blob([icsFile(videos.map(calEvent), `plan-${videos[0]?.date ?? 'week'}`)], { type: 'text/calendar;charset=utf-8' }), `kroopy-${videos[0]?.date ?? 'plan'}.ics`);
}
