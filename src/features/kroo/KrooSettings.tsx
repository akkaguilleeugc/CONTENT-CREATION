/* Settings → KROO: the island, the morning summary, «Your week», routines, weather, Google Calendar
   and what KROOPY AI has spent this month. */
import { CalendarPlus, ListChecks, Unlink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '@/components/overlay';
import { Button, Input, Switch } from '@/components/ui';
import { aiStatus, aiToken, type AiStatus } from '@/lib/ai';
import { connectGcal, disconnectGcal, refreshGcal, useGcal } from '@/lib/gcal';
import { $t, LANG } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { useSync } from '@/lib/sync';
import { toast } from '@/lib/ui';
import type { KrooSettings } from '@/lib/types';
import { RoutinesEditor } from './RoutinesEditor';
import { getRoutines } from './routines';
import '@/styles/kroo-island.css';

export function KrooSettingsSection() {
  const k = useStore((s) => s.settings.kroo) ?? {};
  const set = (p: Partial<KrooSettings>) => {
    const st = useStore.getState();
    st.setSettings({ kroo: { ...st.settings.kroo, ...p } });
  };
  const user = useSync((s) => s.user);
  const [routines, setRoutines] = useState(false);
  const [city, setCity] = useState(k.city ?? '');
  const n = getRoutines().filter((r) => r.on).length;

  return (
    <>
      <div className="setting-row">
        <div>
          <b>{$t('KROO island')}</b>
          <span>{$t('A small Kroo on every page: tap it or press Alt+K and talk. With hands-free on, say «KROO» on any page.')}</span>
        </div>
        <Switch checked={k.island !== false} onChange={(v) => set({ island: v })} label={$t('KROO island')} />
      </div>
      <div className="setting-row">
        <div>
          <b>{$t('Morning summary')}</b>
          <span>{$t('Your tasks, calendar, content, gym and habits for the day: a notification at this time, and on the island when you open KROOPY.')}</span>
        </div>
        <div className="row gap-8">
          <Input sm type="time" value={k.briefingTime ?? '08:30'} onChange={(e) => e.target.value && set({ briefingTime: e.target.value })} aria-label={$t('Time')} style={{ width: 128 }} disabled={k.briefing === false} />
          <Switch checked={k.briefing !== false} onChange={(v) => set({ briefing: v })} label={$t('Morning summary')} />
        </div>
      </div>
      <div className="setting-row">
        <div>
          <b>{$t('KROO reads it out loud')}</b>
          <span>{$t('At your first tap after opening KROOPY (browsers only play sound after a tap).')}</span>
        </div>
        <Switch checked={!!k.briefingVoice} onChange={(v) => set({ briefingVoice: v })} label={$t('KROO reads it out loud')} disabled={k.briefing === false} />
      </div>
      <div className="setting-row">
        <div>
          <b>{$t('Your week')}</b>
          <span>{$t('At the end of the week (19:00): tasks, gym, videos and minutes creating against the week before, and what’s coming next week.')}</span>
        </div>
        <div className="row gap-8">
          {user && (
            <Link to="/?review=week" className="btn btn--ghost btn--sm">
              {$t('See it now')}
            </Link>
          )}
          <Switch checked={k.weekReview !== false} onChange={(v) => set({ weekReview: v })} label={$t('Your week')} />
        </div>
      </div>
      <div className="setting-row">
        <div>
          <b>{$t('Routines')}</b>
          <span>{$t('Say a phrase («recording mode») and KROO does several things in a row: focus timer, open a section, create a task, remind you… {n} on.', { n })}</span>
        </div>
        <Button size="sm" icon={<ListChecks />} onClick={() => setRoutines(true)}>
          {$t('Edit')}
        </Button>
      </div>
      <div className="setting-row">
        <div>
          <b>{$t('Your city, for the weather')}</b>
          <span>{$t('KROO uses it when you ask «what’s the weather like?» without saying where.')}</span>
        </div>
        <Input sm value={city} maxLength={60} placeholder="Madrid" onChange={(e) => setCity(e.target.value)} onBlur={() => city.trim() !== (k.city ?? '') && set({ city: city.trim() || undefined })} aria-label={$t('Your city, for the weather')} style={{ width: 180 }} />
      </div>
      <CalendarRow />
      <SpendRow />
      <Modal open={routines} onClose={() => setRoutines(false)} title={$t('Routines')} description={$t('Say a phrase and KROO does several things in a row. Recognised on your device: instant and free.')}>
        <RoutinesEditor />
      </Modal>
    </>
  );
}

/* Google Calendar through its secret iCal address (read-only). */
function CalendarRow() {
  const g = useGcal();
  const user = useSync((s) => s.user);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (user) void refreshGcal();
  }, [user]);
  if (!user)
    return (
      <div className="setting-row">
        <div>
          <b>{$t('Google Calendar')}</b>
          <span>{$t('Sign in to see your Google Calendar (or Outlook, iCloud) in KROOPY.')}</span>
        </div>
      </div>
    );
  const connect = async () => {
    setBusy(true);
    try {
      const r = await connectGcal(url.trim());
      setUrl('');
      toast($t('Calendar connected'), { description: $t('{n} events found. They show in your Calendar and KROO knows about them.', { n: r.count }) });
    } catch (e) {
      toast($t('Couldn’t connect the calendar'), { tone: 'error', description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="setting-row setting-row--stack">
      <div>
        <b>{$t('Google Calendar')}</b>
        <span>
          {g.connected
            ? $t('Connected ({p}): {n} events in the next weeks, read-only. They show in your Calendar, the morning summary and KROO’s answers.', { p: g.provider ?? 'iCal', n: g.events.length })
            : $t('Paste your calendar’s secret iCal address: it’s read-only and stays in your KROOPY account (never shown again).')}{' '}
          <button type="button" className="link" onClick={() => setHelp((h) => !h)}>
            {$t('Where do I find it?')}
          </button>
        </span>
        {help && (
          <ol className="subtle kcal-help">
            <li>{$t('Google Calendar on a computer → ⚙ Settings → your calendar (left) → «Integrate calendar».')}</li>
            <li>{$t('Copy «Secret address in iCal format» (it ends in .ics). Don’t share it with anyone.')}</li>
            <li>{$t('Outlook: Settings → Calendar → Shared calendars → Publish → ICS. iCloud: share the calendar as «Public» and copy the link.')}</li>
          </ol>
        )}
      </div>
      {g.connected ? (
        <div className="row gap-8">
          <Button size="sm" variant="ghost" onClick={() => void refreshGcal(true)} disabled={g.loading}>
            {g.loading ? $t('Updating…') : $t('Update now')}
          </Button>
          <Button
            size="sm"
            variant="danger-ghost"
            icon={<Unlink />}
            onClick={async () => {
              await disconnectGcal().catch((e: Error) => toast(e.message, { tone: 'error' }));
              toast($t('Calendar disconnected'));
            }}
          >
            {$t('Disconnect')}
          </Button>
        </div>
      ) : (
        <form
          className="row gap-8"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) void connect();
          }}
        >
          <Input sm type="password" autoComplete="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label={$t('Secret iCal address')} style={{ flex: 1, minWidth: 0 }} />
          <Button size="sm" variant="primary" icon={<CalendarPlus />} type="submit" disabled={busy || !url.trim()}>
            {busy ? $t('Connecting…') : $t('Connect')}
          </Button>
        </form>
      )}
    </div>
  );
}

/* What KROOPY AI (chat, KROO's voice and ear) has cost this month — estimates, in dollars. */
function SpendRow() {
  const user = useSync((s) => s.user);
  const [st, setSt] = useState<AiStatus | null>(null);
  useEffect(() => {
    if (user && aiToken())
      aiStatus()
        .then(setSt)
        .catch(() => undefined);
  }, [user]);
  if (!st?.configured) return null;
  const usd = (n: number) => new Intl.NumberFormat(LANG, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  const pct = Math.min(1, st.usage.month / Math.max(0.01, st.limits.monthly));
  return (
    <div className="setting-row setting-row--stack">
      <div>
        <b>{$t('KROOPY AI this month')}</b>
        <span>
          {$t('{used} of {limit} this month · {today} today ({n} messages). Estimates: chat, KROO’s voice and transcriptions.', {
            used: usd(st.usage.month),
            limit: usd(st.limits.monthly),
            today: usd(st.usage.today),
            n: st.usage.messagesToday,
          })}
        </span>
      </div>
      <span className="kweek__bar kspend" style={{ ['--p' as string]: pct }} role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={pct} aria-label={$t('KROOPY AI this month')} />
    </div>
  );
}
