/* /stats — KROOPY statistics for the owner only (accounts listed in KROOPY_ADMIN_EMAILS on the server).
   Anonymous totals: daily active devices, weekly retention by first-use week, product events and feedback.
   Anyone else gets «not found» from the server and sees nothing here. */
import { format } from 'date-fns';
import { Gift, Lock, MessageSquareHeart, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart } from '@/components/charts';
import { EmptyState } from '@/components/overlay';
import { Button, Field, Input, PageHeader } from '@/components/ui';
import { aiToken } from '@/lib/ai';
import { adminStats, type AdminStats } from '@/lib/growth';
import { $t } from '@/lib/i18n';
import { toast } from '@/lib/ui';
import { compact, fmtNumber } from '@/lib/utils';

const EVENT_LABELS = (): Record<string, string> => ({
  app_open: $t('App opened'),
  onboarding_done: $t('Onboarding finished'),
  plan_generated: $t('Week plans generated'),
  plan_applied: $t('Week plans accepted'),
  idea_created: $t('Ideas created'),
  voice_idea: $t('Voice ideas'),
  video_created: $t('Videos created'),
  video_published: $t('Videos published'),
  ai_message: $t('Messages to KROOPY AI'),
  teleprompter: $t('Teleprompter sessions'),
  week_card_shared: $t('Week cards shared'),
  referral_shared: $t('Invites shared'),
  social_connected: $t('Accounts connected'),
  feedback_sent: $t('Feedback sent'),
  coach_done: $t('Videos coached by Kroo'),
  coach_project: $t('Remakes created from coaching'),
  net_plan: $t('Network plans generated'),
});
const RATING = ['', '😕', '🙂', '😍'];

export default function Stats() {
  const [data, setData] = useState<AdminStats | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'denied' | 'error'>('loading');

  const load = useCallback(async () => {
    setState('loading');
    try {
      setData(await adminStats());
      setState('ok');
    } catch (e) {
      setState(/404|401|Not found/i.test((e as Error).message) ? 'denied' : 'error');
    }
  }, []);
  useEffect(() => void load(), [load]);

  const days = data?.days ?? [];
  const today = days[days.length - 1];
  const last7 = days.slice(-7);
  const signups30 = days.reduce((s, d) => s + d.signups, 0);
  const refs30 = days.reduce((s, d) => s + d.referrals, 0);
  const thisWeek = data?.weeks[data.weeks.length - 1];

  const events = useMemo(() => {
    const keys = new Set<string>();
    days.forEach((d) => Object.keys(d.events).forEach((k) => keys.add(k)));
    return [...keys]
      .map((k) => ({ k, week: last7.reduce((s, d) => s + (d.events[k] ?? 0), 0), month: days.reduce((s, d) => s + (d.events[k] ?? 0), 0) }))
      .sort((a, b) => b.month - a.month);
  }, [days, last7]);

  // Retention: for each first-use week, the share of those devices active N weeks later.
  const cohorts = useMemo(() => {
    const weeks = data?.weeks ?? [];
    const idx = new Map(weeks.map((w, i) => [w.week, i]));
    return weeks
      .map((w) => {
        const size = w.cohorts[w.week] ?? 0;
        const start = idx.get(w.week)!;
        const cells = weeks.slice(start, start + 8).map((later) => (size ? (later.cohorts[w.week] ?? 0) / size : 0));
        return { week: w.week, size, cells };
      })
      .filter((c) => c.size > 0)
      .slice(-8);
  }, [data]);

  if (state === 'denied')
    return (
      <div className="page">
        <EmptyState icon={<Lock />} title={$t('Page not found')} text={$t('This page doesn’t exist or isn’t available for your account.')} />
      </div>
    );

  return (
    <div className="page stats-page">
      <PageHeader
        eyebrow={$t('Owner only')}
        title={$t('KROOPY statistics')}
        sub={$t('Anonymous totals from people who allowed usage statistics. No one can be identified here.')}
        actions={<Button icon={<RefreshCw />} loading={state === 'loading'} onClick={() => void load()}>{$t('Refresh')}</Button>}
      />
      {state === 'error' && <p className="subtle">{$t('Couldn’t load the statistics. Try again in a moment.')}</p>}
      {data && (
        <>
          <div className="stats-kpis">
            <Kpi label={$t('Active today')} value={today?.actives ?? 0} />
            <Kpi label={$t('Active this week')} value={thisWeek?.actives ?? 0} />
            <Kpi label={$t('Accounts')} value={data.accounts.total} sub={$t('{n} with Pro', { n: data.accounts.pro })} />
            <Kpi label={$t('New accounts (30 days)')} value={signups30} sub={$t('{n} from invites', { n: refs30 })} />
          </div>

          <section className="panel stats-panel">
            <h2 className="panel-title">{$t('Active devices per day')}</h2>
            <p className="subtle stats-panel__sub">{$t('Last 30 days. Devices that opened KROOPY at least once that day.')}</p>
            {days.some((d) => d.actives) ? (
              <BarChart height={200} data={days.map((d) => ({ label: d.day.slice(8), value: d.actives, color: 'var(--royal)' }))} highlight={days.length - 1} format={fmtNumber} />
            ) : (
              <p className="subtle">{$t('No data yet: it appears as soon as people allow anonymous statistics.')}</p>
            )}
          </section>

          <section className="panel stats-panel">
            <h2 className="panel-title">{$t('Retention by first week')}</h2>
            <p className="subtle stats-panel__sub">{$t('Of the devices that started in each week, the share still active 1, 2, 3… weeks later.')}</p>
            {cohorts.length ? (
              <div className="table-wrap">
                <table className="table cohort-table">
                  <thead>
                    <tr>
                      <th>{$t('First week')}</th>
                      <th className="num">{$t('Devices')}</th>
                      {Array.from({ length: 8 }, (_, i) => (
                        <th key={i} className="num">{i === 0 ? $t('Week 0') : `+${i}`}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cohorts.map((c) => (
                      <tr key={c.week}>
                        <td className="tnum">{format(new Date(`${c.week}T12:00`), 'd MMM')}</td>
                        <td className="num">{compact(c.size)}</td>
                        {Array.from({ length: 8 }, (_, i) => {
                          const v = c.cells[i];
                          return (
                            <td key={i} className="num cohort-cell" style={v !== undefined ? { ['--a' as string]: String(0.08 + v * 0.62) } : undefined}>
                              {v !== undefined ? `${Math.round(v * 100)}%` : ''}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="subtle">{$t('Retention appears after the first full week of data.')}</p>
            )}
          </section>

          <div className="stats-grid">
            <section className="panel stats-panel">
              <h2 className="panel-title">{$t('What people do')}</h2>
              {events.length ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th>{$t('Event')}</th>
                      <th className="num">{$t('7 days')}</th>
                      <th className="num">{$t('30 days')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((e) => (
                      <tr key={e.k}>
                        <td>{EVENT_LABELS()[e.k] ?? e.k}</td>
                        <td className="num">{fmtNumber(e.week)}</td>
                        <td className="num">{fmtNumber(e.month)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="subtle">{$t('No events yet.')}</p>
              )}
            </section>
            <GrantPro />
          </div>

          <section className="panel stats-panel">
            <h2 className="panel-title row gap-8"><MessageSquareHeart size={18} /> {$t('Feedback')}</h2>
            {data.feedback.length ? (
              <ul className="feedback-list">
                {data.feedback.map((f, i) => (
                  <li key={i}>
                    <span className="feedback-list__rating" aria-label={f.rating ? $t('Rating {n} of 3', { n: f.rating }) : $t('No rating')}>{f.rating ? RATING[f.rating] : '·'}</span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      {f.text ? <p className="feedback-list__text">{f.text}</p> : <p className="subtle">{$t('(rating only)')}</p>}
                      <p className="subtle feedback-list__meta">
                        {format(new Date(f.at), 'd MMM yyyy, HH:mm')} · {f.lang || '—'} · {f.context || '—'} · {f.signedIn ? $t('with account') : $t('without account')}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="subtle">{$t('No feedback yet.')}</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="panel stats-kpi">
      <div className="subtle stats-kpi__label">{label}</div>
      <div className="display stats-kpi__value tnum">{fmtNumber(value)}</div>
      {sub && <div className="subtle stats-kpi__sub">{sub}</div>}
    </div>
  );
}

/** Give (or take away) Pro days to an account by email — for testers, partners or support. */
function GrantPro() {
  const [email, setEmail] = useState('');
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const token = aiToken();
      const res = await fetch('/api/admin/grant', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ email, days: Number(days) }) });
      const out = (await res.json().catch(() => ({}))) as { error?: string; proUntil?: number | null };
      if (!res.ok) throw new Error(out.error || String(res.status));
      toast(out.proUntil ? $t('Pro until {date}', { date: format(new Date(out.proUntil), 'd MMM yyyy') }) : $t('Pro removed'));
      setEmail('');
    } catch (e) {
      toast((e as Error).message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel stats-panel">
      <h2 className="panel-title row gap-8"><Gift size={18} /> {$t('Give Pro')}</h2>
      <p className="subtle stats-panel__sub">{$t('Add Pro days to an account (negative numbers take days away).')}</p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label={$t('Account email')}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
        </Field>
        <Field label={$t('Days')}>
          <Input type="number" value={days} onChange={(e) => setDays(e.target.value)} min={-3650} max={3650} required />
        </Field>
        <Button type="submit" variant="lime" loading={busy} disabled={!email}>
          {$t('Apply')}
        </Button>
      </form>
    </section>
  );
}
