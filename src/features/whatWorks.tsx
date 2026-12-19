/* «What works for you» (Analytics) and the helpers the week planner uses to pick days and times. */
import { addDays, format, subDays } from 'date-fns';
import { CalendarClock, TrendingDown, TrendingUp, Wand2 } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui';
import { FORMATS } from '@/lib/constants';
import { $t, LANG } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { AnalyticsRecord, ContentProject, PlatformDef } from '@/lib/types';
import { compact, toDateStr } from '@/lib/utils';
import { MIN_POSTS, WW_SLOTS, whatWorks, type WhatWorks, type WWGroup, type WWPost } from '@/lib/whatWorks';

/** The local time a post went live: exact for imported posts, else a metrics file's time, else the time planned in Content Studio. */
export function postTime(r: AnalyticsRecord, timeOf: Map<string, string>): string | undefined {
  if (r.publishedAt) {
    const d = new Date(r.publishedAt);
    if (!Number.isNaN(d.getTime())) return format(d, 'HH:mm');
  }
  return (r.publishedTime ?? (r.projectId ? timeOf.get(r.projectId) : undefined)) || undefined;
}

/** Posts as whatWorks reads them; the time comes from an import or from the time planned in Content Studio. */
export function wwPosts(records: AnalyticsRecord[], projects: ContentProject[]): WWPost[] {
  const timeOf = new Map(projects.filter((p) => p.publishTime).map((p) => [p.id, p.publishTime!]));
  return records
    .filter((r) => !r.demo)
    .map((r) => ({
      title: r.title,
      platformId: r.platformId,
      format: r.format,
      category: r.category,
      publishedDate: r.publishedDate,
      time: postTime(r, timeOf),
      views: r.views,
    }));
}

/** The last 90 days, all platforms: what the planner uses. */
export function currentWhatWorks(): WhatWorks {
  const { analytics, projects } = useStore.getState();
  const since = toDateStr(subDays(new Date(), 89));
  return whatWorks(wwPosts(analytics, projects).filter((p) => p.publishedDate >= since));
}

const MONDAY = new Date(2024, 0, 1, 12); // a Monday
export const weekdayName = (i: number) => format(addDays(MONDAY, i), 'EEEE');
const SLOT_LABEL = (): Record<string, string> => ({
  morning: $t('Morning (6–12 h)'),
  midday: $t('Midday (12–16 h)'),
  afternoon: $t('Afternoon (16–20 h)'),
  evening: $t('Evening (20–24 h)'),
  night: $t('Night (0–6 h)'),
});
export const slotName = (id: string) => SLOT_LABEL()[id] ?? id;

export function groupLabel(g: WWGroup, platforms: PlatformDef[]): { kind: string; name: string } {
  switch (g.kind) {
    case 'day':
      return { kind: $t('Day'), name: weekdayName(Number(g.key)) };
    case 'slot':
      return { kind: $t('Time'), name: slotName(g.key) };
    case 'format':
      return { kind: $t('Format'), name: FORMATS.find((f) => f.id === g.key)?.label ?? g.key };
    case 'category':
      return { kind: $t('Topic'), name: g.key };
    default:
      return { kind: $t('Platform'), name: platforms.find((p) => p.id === g.key)?.name ?? g.key };
  }
}

const nf = () => new Intl.NumberFormat(LANG, { maximumFractionDigits: 1 });

export function WhatWorksCard({ records, platforms, onPlan }: { records: AnalyticsRecord[]; platforms: PlatformDef[]; onPlan: () => void }) {
  const projects = useStore((s) => s.projects);
  const ww = useMemo(() => whatWorks(wwPosts(records, projects)), [records, projects]);
  const x = (r: number) => `${nf().format(Math.round(r * 10) / 10)}×`;
  const best = ww.days[0] && ww.days[0].ratio >= 1.15 ? ww.days[0] : null;
  const slot = ww.slots[0] && ww.slots[0].ratio >= 1.15 && WW_SLOTS.find((s) => s.id === ww.slots[0]!.key)?.at ? ww.slots[0] : null;
  return (
    <section className="panel ww" style={{ marginBottom: 16 }} aria-labelledby="ww-title">
      <div className="panel__head">
        <div>
          <h3 className="panel__title" id="ww-title">
            {$t('What works for you')}
          </h3>
          <p className="subtle ww__sub">{$t('Your posts compared with each other, by typical views (the median), so one viral video doesn’t decide everything.')}</p>
        </div>
      </div>
      <div className="panel__body">
        {!ww.enough ? (
          <p className="ww__empty">{$t('Kroo tells you what works once there are {min} posts with numbers in this period. Now there are {n}.', { min: MIN_POSTS, n: ww.posts })}</p>
        ) : (
          <>
            {ww.good.length === 0 && !ww.weak && <p className="ww__empty">{$t('Nothing stands out yet: your posts perform about the same whatever you change.')}</p>}
            <ul className="ww__list">
              {ww.good.map((g) => {
                const l = groupLabel(g, platforms);
                return (
                  <li key={`${g.kind}-${g.key}`} className="ww__item ww__item--good">
                    <TrendingUp size={16} aria-hidden />
                    <span className="ww__text">
                      <b>
                        {l.kind}: {l.name}
                      </b>
                      <small>{$t('{x} your usual views · {n} posts', { x: x(g.ratio), n: g.n })}</small>
                    </span>
                    <strong className="ww__ratio">{x(g.ratio)}</strong>
                  </li>
                );
              })}
              {ww.weak &&
                (() => {
                  const l = groupLabel(ww.weak, platforms);
                  return (
                    <li className="ww__item ww__item--weak">
                      <TrendingDown size={16} aria-hidden />
                      <span className="ww__text">
                        <b>
                          {l.kind}: {l.name}
                        </b>
                        <small>{$t('Below your usual: {x} · {n} posts', { x: x(ww.weak.ratio), n: ww.weak.n })}</small>
                      </span>
                      <strong className="ww__ratio">{x(ww.weak.ratio)}</strong>
                    </li>
                  );
                })()}
            </ul>
            {ww.top.length > 0 && (
              <p className="ww__top subtle">
                {$t('Your best lately:')} {ww.top.map((t) => `«${t.title}» (${compact(t.views)})`).join(' · ')}
              </p>
            )}
            {(best || slot) && (
              <p className="ww__when">
                <CalendarClock size={15} aria-hidden />
                {best && slot
                  ? $t('Kroo will plan your videos on {day} and in the {slot} first.', {
                      day: weekdayName(Number(best.key)),
                      slot: slotName(slot.key)
                        .replace(/\s*\(.*\)$/, '')
                        .toLowerCase(),
                    })
                  : best
                    ? $t('Kroo will plan your videos on {day} first.', { day: weekdayName(Number(best.key)) })
                    : $t('Kroo will plan your videos in the {slot} first.', {
                        slot: slotName(slot!.key)
                          .replace(/\s*\(.*\)$/, '')
                          .toLowerCase(),
                      })}
              </p>
            )}
          </>
        )}
        <div className="ww__actions">
          <Button size="sm" variant="lime" icon={<Wand2 />} onClick={onPlan}>
            {$t('Plan my week with this')}
          </Button>
        </div>
      </div>
    </section>
  );
}
