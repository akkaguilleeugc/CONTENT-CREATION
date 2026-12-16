/* Everything KROO adds to every page, loaded after the app for signed-in people (Shell):
   the engine, the island, the morning summary, the «Your week» review and the Google Calendar refresh. */
import { CalendarRange, Dumbbell, Flame, ListChecks, Play, Sparkles, Timer, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '@/components/overlay';
import { Button } from '@/components/ui';
import { refreshGcal } from '@/lib/gcal';
import { fmtBigKg } from '@/lib/gym';
import { $t, LANG } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { cn, fmtMinutes, parseDate, toDateStr } from '@/lib/utils';
import { briefingText, buildReview, delta, reviewText, reviewWeekStart, type NextKind, type Review } from './briefing';
import { KrooEngine } from './engine';
import { KrooIsland } from './Island';
import { newId, showNotice, useKroo } from './state';

export default function KrooLayer() {
  return (
    <>
      <KrooEngine />
      <KrooIsland />
      <MorningHost />
      <WeekReviewHost />
    </>
  );
}

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const briefingTime = () => {
  const t = useStore.getState().settings.kroo?.briefingTime;
  return t && /^\d{2}:\d{2}$/.test(t) ? t : '08:30';
};

/** Is «Your week» due now? The last evening of the week (from 18:00), the next day, and the morning after. */
export function reviewDue(now = new Date()) {
  const ws = useStore.getState().settings.weekStartsOn;
  const offset = (now.getDay() - ws + 7) % 7;
  return (offset === 6 && now.getHours() >= 18) || offset === 0 || (offset === 1 && now.getHours() < 12);
}

/* ── the morning summary (and «Your week») on the island, once a day ── */
function MorningHost() {
  const [params, setParams] = useSearchParams();
  const live = useKroo((s) => s.live);

  // Opened from the notification: show it now.
  useEffect(() => {
    if (params.get('briefing') !== '1') return;
    setParams((p) => (p.delete('briefing'), p), { replace: true });
    showNotice({ id: newId(), kind: 'briefing', title: $t('Your day'), text: briefingText() });
  }, [params, setParams]);

  useEffect(() => {
    if (!live) return;
    let spokenOnce = false;
    const check = () => {
      if (document.visibilityState !== 'visible' || useKroo.getState().notice || useKroo.getState().phase !== 'idle') return;
      const st = useStore.getState();
      if (!st.hydrated) return;
      const k = st.settings.kroo ?? {};
      const now = new Date();
      const today = toDateStr(now);
      // Morning summary: after its time, until 15:00, once a day.
      if (k.briefing !== false && st.settings.onboarded && k.briefingShown !== today && hm(now) >= briefingTime() && now.getHours() < 15) {
        const text = briefingText(now);
        st.setSettings({ kroo: { ...k, briefingShown: today } });
        showNotice({ id: newId(), kind: 'briefing', title: $t('Your day'), text });
        if (k.briefingVoice && !spokenOnce) {
          spokenOnce = true;
          // Browsers only play sound after a tap or a key: KROO reads it at your first touch.
          const go = () => {
            window.removeEventListener('pointerdown', go, true);
            window.removeEventListener('keydown', go, true);
            if (useKroo.getState().notice?.kind === 'briefing') useKroo.getState().speak(text);
          };
          window.addEventListener('pointerdown', go, true);
          window.addEventListener('keydown', go, true);
        }
        return;
      }
      // «Your week»
      const week = toDateStr(reviewWeekStart(now));
      if (k.weekReview !== false && st.settings.onboarded && reviewDue(now) && k.reviewShown !== week) {
        st.setSettings({ kroo: { ...k, reviewShown: week } });
        showNotice({ id: newId(), kind: 'review', title: $t('Your week'), text: reviewText(buildReview()), to: { href: '/?review=week', label: $t('See your week') } });
      }
    };
    const first = setTimeout(check, 2500);
    const id = setInterval(check, 60_000);
    const onVis = () => document.visibilityState === 'visible' && setTimeout(check, 1200);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [live]);

  // Google Calendar (if connected): refresh now and every 15 minutes while KROOPY is open.
  useEffect(() => {
    void refreshGcal();
    const id = setInterval(() => document.visibilityState === 'visible' && void refreshGcal(), 15 * 60_000);
    return () => clearInterval(id);
  }, []);
  return null;
}

/* ── «Your week»: opened with /?review=week (the notification, the island, the Overview) ── */
function WeekReviewHost() {
  const [params, setParams] = useSearchParams();
  const [review, setReview] = useState<Review | null>(null);
  useEffect(() => {
    if (params.get('review') !== 'week') return;
    setParams((p) => (p.delete('review'), p), { replace: true });
    setReview(buildReview());
  }, [params, setParams]);
  return review ? <WeekReview r={review} onClose={() => setReview(null)} onWeek={(d) => setReview(buildReview(d))} /> : null;
}

const KIND: Record<NextKind, () => string> = {
  record: () => $t('Record'),
  edit: () => $t('Edit'),
  publish: () => $t('Publish'),
  event: () => $t('Event'),
  google: () => 'Google',
  task: () => $t('Task'),
};

function WeekReview({ r, onClose, onWeek }: { r: Review; onClose: () => void; onWeek: (start: Date) => void }) {
  const speak = useKroo((s) => s.speak);
  const live = useKroo((s) => s.live);
  const start = parseDate(r.start)!;
  const stats: { icon: typeof Flame; label: string; value: string; d: string }[] = [
    { icon: ListChecks, label: $t('Tasks done'), value: String(r.now.tasks), d: delta(r.now.tasks, r.before.tasks) },
    { icon: Dumbbell, label: $t('Gym days'), value: String(r.now.gymDays), d: delta(r.now.gymDays, r.before.gymDays) },
    { icon: Video, label: $t('Videos published'), value: String(r.now.published), d: delta(r.now.published, r.before.published) },
    { icon: Timer, label: $t('Minutes creating'), value: fmtMinutes(r.now.minutes), d: delta(r.now.minutes, r.before.minutes) },
    { icon: Sparkles, label: $t('New ideas'), value: String(r.now.ideas), d: delta(r.now.ideas, r.before.ideas) },
    { icon: Flame, label: $t('Habit check-ins'), value: String(r.now.habits), d: delta(r.now.habits, r.before.habits) },
  ];
  const day = (ds: string) => parseDate(ds)?.toLocaleDateString(LANG, { weekday: 'short', day: 'numeric' }) ?? ds;
  return (
    <Modal open onClose={onClose} size="lg" title={$t('Your week')} description={`${r.label}${r.live ? ` · ${$t('in progress')}` : ''}`}>
      <div className="kweek">
        <p className="kweek__lead">{reviewText(r)}</p>
        <div className="kweek__stats">
          {stats.map((s) => (
            <div key={s.label} className="kweek__stat">
              <s.icon aria-hidden />
              <b>{s.value}</b>
              <span>{s.label}</span>
              <small className={cn(s.d.startsWith('+') && 'up', s.d.startsWith('−') && 'down')} title={$t('vs the week before')}>
                {s.d}
              </small>
            </div>
          ))}
        </div>
        {(r.records.length > 0 || r.now.kg > 0) && (
          <section>
            <h4>{$t('Gym')}</h4>
            <p className="subtle">
              {$t('{sets} sets, {kg} lifted.', { sets: r.now.sets, kg: fmtBigKg(r.now.kg) })} {r.records.length > 0 && $t('Records: {list}.', { list: r.records.map((x) => `${x.exercise} ${x.text}`).join(', ') })}
            </p>
          </section>
        )}
        {r.publishedTitles.length > 0 && (
          <section>
            <h4>{$t('Published')}</h4>
            <ul>
              {r.publishedTitles.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        )}
        {r.habits.length > 0 && (
          <section>
            <h4>{$t('Habits')}</h4>
            <ul className="kweek__habits">
              {r.habits.map((h) => (
                <li key={h.name}>
                  <span>{h.name}</span>
                  <span className="kweek__bar" style={{ ['--p' as string]: Math.min(1, h.done / Math.max(1, h.planned)) }} />
                  <b>
                    {h.done}/{h.planned}
                  </b>
                </li>
              ))}
            </ul>
          </section>
        )}
        {r.goals.length > 0 && (
          <section>
            <h4>{$t('Goals')}</h4>
            <ul className="kweek__habits">
              {r.goals.map((g) => (
                <li key={g.title}>
                  <span>{g.title}</span>
                  <span className="kweek__bar" style={{ ['--p' as string]: Math.min(1, g.pct / 100) }} />
                  <b>{g.pct}%</b>
                </li>
              ))}
            </ul>
          </section>
        )}
        {r.overdue.length > 0 && (
          <section>
            <h4>{$t('Overdue')}</h4>
            <ul>
              {r.overdue.slice(0, 6).map((t) => (
                <li key={t.title + t.due}>
                  {t.title} <span className="subtle">· {day(t.due)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h4>
            <CalendarRange aria-hidden /> {$t('Next week')}
          </h4>
          {r.next.items.length ? (
            <ul className="kweek__next">
              {r.next.items.map((i, n) => (
                <li key={n}>
                  <span className="kweek__day">{day(i.date)}</span>
                  <span className={cn('kweek__kind', `kweek__kind--${i.kind}`)}>{KIND[i.kind]()}</span>
                  <span>
                    {i.time ? `${i.time} · ` : ''}
                    {i.title}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="subtle">{$t('Nothing planned yet. Plan it with Kroo from the Overview.')}</p>
          )}
        </section>
        <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
          {live && (
            <Button icon={<Play />} onClick={() => speak(reviewText(r))}>
              {$t('Read it to me')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => onWeek(new Date(start.getTime() - 7 * 86_400_000))}>
            {$t('← Week before')}
          </Button>
          {start.getTime() + 7 * 86_400_000 <= Date.now() && (
            <Button variant="ghost" onClick={() => onWeek(new Date(start.getTime() + 7 * 86_400_000))}>
              {$t('Next week →')}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
