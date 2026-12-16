/* Analytics → «Import file»: the metrics export of TikTok Studio, YouTube Studio or Meta Business Suite becomes posts
   with their numbers. The file is read here, on the device; nothing is uploaded except the resulting posts (as
   with any post you log by hand). */
import { FileSpreadsheet, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/overlay';
import { Button, Field, Select } from '@/components/ui';
import { usePlatforms } from '@/lib/hooks';
import { $t } from '@/lib/i18n';
import type { MetricRow, Parsed } from '@/lib/metricsImport';
import { toast } from '@/lib/ui';
import { compact, fmtDate } from '@/lib/utils';

type Lib = typeof import('@/lib/metricsImport');
const tn = (n: number, one: string, many: string, vars: Record<string, string | number> = {}) => $t(n === 1 ? one : many, { n, ...vars });

export function MetricsImport({ label }: { label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [lib, setLib] = useState<Lib | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [reading, setReading] = useState(false);

  const pick = async (file: File) => {
    setReading(true);
    try {
      const m = lib ?? (await import('@/lib/metricsImport'));
      setLib(m);
      setParsed(await m.readMetricsFile(file));
    } catch (e) {
      toast($t('KROOPY can’t read that file'), { tone: 'error', description: (e as Error).message });
    } finally {
      setReading(false);
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept=".csv,.tsv,.txt,.xlsx,.zip,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void pick(f);
        }}
      />
      <Button icon={<Upload />} onClick={() => input.current?.click()} loading={reading} tip={$t('Import the metrics file of TikTok Studio, YouTube Studio or Meta Business Suite (CSV, Excel or .zip)')}>
        <span className="hide-mobile">{label ?? $t('Import file')}</span>
      </Button>
      {parsed && lib && <ImportReview lib={lib} parsed={parsed} onClose={() => setParsed(null)} />}
    </>
  );
}

function ImportReview({ lib, parsed, onClose }: { lib: Lib; parsed: Parsed; onClose: () => void }) {
  const platforms = usePlatforms();
  const known = useMemo(() => platforms.list.map((p) => p.id), [platforms.list]);
  const [platform, setPlatform] = useState(parsed.network ? 'auto' : '');
  const result = useMemo(() => (platform ? lib.toRows(parsed, platform, known) : null), [lib, parsed, platform, known]);
  const rows: MetricRow[] = useMemo(() => result?.rows.filter((r) => r.platformId) ?? [], [result]);
  const counts = useMemo(() => lib.preview(rows), [lib, rows]);
  const labels = lib.FIELD_LABEL();
  const net = parsed.network ? lib.NETWORK_LABEL[parsed.network] : '';

  const run = () => {
    const r = lib.importAnalytics(rows);
    toast(r.created + r.updated === 1 ? $t('1 post imported') : $t('{n} posts imported', { n: r.created + r.updated }), {
      description: [r.created && tn(r.created, '1 new', '{n} new'), r.updated && tn(r.updated, '1 updated', '{n} updated'), r.linked && tn(r.linked, '1 linked to your videos', '{n} linked to your videos')].filter(Boolean).join(' · '),
    });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={$t('Import metrics')}
      description={parsed.file}
      footer={
        <>
          <Button onClick={onClose}>{$t('Cancel')}</Button>
          <Button variant="primary" icon={<FileSpreadsheet />} disabled={!rows.length} onClick={run}>
            {rows.length === 1 ? $t('Import 1 post') : $t('Import {n} posts', { n: rows.length })}
          </Button>
        </>
      }
    >
      <div className="col gap-16">
        <div className="mimport__facts">
          {net && <span className="badge">{$t('From {source}', { source: net })}</span>}
          <span className="badge">{tn(parsed.table.rows.length, '1 row', '{n} rows')}</span>
          {rows.length > 0 && <span className="badge badge--solid-lime">{tn(counts.fresh, '1 new', '{n} new')}</span>}
          {counts.updates > 0 && <span className="badge">{tn(counts.updates, '1 already in Analytics (it’ll be updated)', '{n} already in Analytics (they’ll be updated)')}</span>}
          {result && result.skipped > 0 && <span className="badge">{tn(result.skipped, '1 row without a date or title is skipped', '{n} rows without a date or title are skipped')}</span>}
        </div>
        <Field label={$t('Platform')} hint={platform === 'auto' ? $t('Each post goes to its own platform (Reels or Stories, Shorts or long videos).') : undefined}>
          <Select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            placeholder={$t('Choose the platform…')}
            options={[...(parsed.network ? [{ value: 'auto', label: $t('Automatic ({source})', { source: net }) }] : []), ...platforms.list.map((p) => ({ value: p.id, label: p.name }))]}
            aria-label={$t('Platform')}
          />
        </Field>
        {result?.needsPlatform && <p className="subtle">{$t('Some posts have no platform: choose one above.')}</p>}
        {result?.moved.map((m) => (
          <p key={`${m.from}-${m.to}`} className="subtle">
            {$t('{n} posts of {from} go to {to} (you don’t have {from} in your platforms).', { n: m.n, from: m.from, to: platforms.get(m.to)?.name ?? m.to })}
          </p>
        ))}
        <div className="mimport__cols">
          <span className="eyebrow">{$t('Columns found')}</span>
          <div className="mimport__chips">
            {lib.FIELDS.filter((f) => parsed.mapping[f] !== undefined).map((f) => (
              <span key={f} className="mimport__chip">
                <b>{labels[f]}</b> ← {parsed.table.head[parsed.mapping[f]!]}
              </span>
            ))}
          </div>
        </div>
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="table mimport__table">
              <thead>
                <tr>
                  <th>{$t('Title')}</th>
                  <th>{$t('Date')}</th>
                  <th className="num">{$t('Views')}</th>
                  <th className="num">{$t('Likes')}</th>
                  <th className="num">{$t('Comments')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 6).map((r, i) => (
                  <tr key={i}>
                    <td className="truncate" style={{ maxWidth: 280 }}>{r.title}</td>
                    <td className="mono">{fmtDate(r.publishedDate, 'd MMM yy')}</td>
                    <td className="num">{compact(r.views)}</td>
                    <td className="num">{compact(r.likes)}</td>
                    <td className="num">{compact(r.comments)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 6 && <p className="subtle" style={{ marginTop: 6 }}>{$t('…and {n} more', { n: rows.length - 6 })}</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
