/* KROO for your PC — the desktop assistant (kroo/ in this repository), offered from the KROO page. The newest
   installer comes from /api/kroo/latest (GitHub releases, looked up by the server); until one is published the
   card says «Coming soon». */
import { Download, ExternalLink, Monitor } from 'lucide-react';
import { useEffect, useState } from 'react';
import { $t } from '@/lib/i18n';
import { useMediaQuery } from '@/lib/hooks';

const RELEASES = 'https://github.com/akkaguilleeugc/CONTENT-CREATION/releases';

interface Release {
  version: string;
  url: string;
  size: number;
}
type State = { kind: 'loading' } | { kind: 'ready'; release: Release } | { kind: 'none' } | { kind: 'error' };

const isRelease = (r: unknown): r is Release => {
  const x = r as Release | null;
  return !!x && typeof x.version === 'string' && typeof x.url === 'string' && x.url.startsWith('https://github.com/');
};

export function KrooDesktop() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const phone = useMediaQuery('(max-width: 720px)');
  const windows = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);

  useEffect(() => {
    let alive = true;
    fetch('/api/kroo/latest')
      .then((r) => (r.ok ? (r.json() as Promise<{ release?: unknown; error?: string }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setState(isRelease(d.release) ? { kind: 'ready', release: d.release } : d.error ? { kind: 'error' } : { kind: 'none' }))
      .catch(() => alive && setState({ kind: 'error' }));
    return () => {
      alive = false;
    };
  }, []);

  const mb = state.kind === 'ready' && state.release.size ? Math.max(1, Math.round(state.release.size / 1048576)) : 0;

  return (
    <section className="panel kroo-desk" aria-labelledby="kroo-desk-title">
      <div className="kroo-desk__icon" aria-hidden>
        <Monitor />
      </div>
      <div className="kroo-desk__body">
        <h2 id="kroo-desk-title" className="display kroo-desk__title">
          {$t('KROO for your PC')}
          {state.kind === 'none' ? <span className="badge badge--accent">{$t('Coming soon')}</span> : <span className="badge">Windows</span>}
        </h2>
        <p className="subtle">{$t('The island at the top of your screen: say «KROO» and it answers, it reads you your notifications, controls your music and your PC — all with your KROOPY account.')}</p>
        {state.kind === 'none' && <p className="kroo-desk__note">{$t('The first version isn’t published yet.')}</p>}
        {state.kind === 'ready' && (
          <p className="kroo-desk__note">
            {mb ? $t('Windows 10 and 11 · version {v} · {mb} MB', { v: state.release.version, mb }) : $t('Windows 10 and 11 · version {v}', { v: state.release.version })}
            {(phone || !windows) && <> · {$t('Open this page on your Windows PC to install it.')}</>}
          </p>
        )}
        {state.kind === 'ready' && windows && <p className="kroo-desk__note">{$t('If Windows says «Windows protected your PC», click More info → Run anyway.')}</p>}
      </div>
      <div className="kroo-desk__act">
        {state.kind === 'ready' ? (
          <a className="btn btn--primary" href={state.release.url} rel="noopener">
            <Download />
            {$t('Download for Windows')}
          </a>
        ) : state.kind === 'loading' ? (
          <button type="button" className="btn btn--primary" disabled>
            <Download />
            {$t('Download for Windows')}
          </button>
        ) : state.kind === 'error' ? (
          <a className="btn" href={RELEASES} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            {$t('See versions on GitHub')}
          </a>
        ) : null}
      </div>
    </section>
  );
}
