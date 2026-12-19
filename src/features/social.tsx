/* Settings → Connected accounts: Instagram, YouTube and TikTok (read-only).
   Connecting opens the network's own sign-in; KROOPY then imports the latest posts' numbers into
   Analytics every day and keeps follower counts, so Kroo reasons with real data. */
import { Camera, Music2, Play, RefreshCw, ShieldCheck, Unplug } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';
import { aiToken } from '@/lib/ai';
import { $t } from '@/lib/i18n';
import { pullNow, useSync } from '@/lib/sync';
import { confirmDialog, toast } from '@/lib/ui';
import { track } from '@/lib/usage';
import { compact } from '@/lib/utils';

type Network = 'instagram' | 'youtube' | 'tiktok';
export interface Account {
  network: Network;
  id: string;
  name: string;
  handle: string;
  avatar?: string;
  connectedAt: number;
  lastSync?: number;
  lastError?: string;
  followers: Record<string, number>;
  posts?: number;
}
interface Status {
  configured: Record<Network, boolean>;
  accounts: Account[];
  limits: { accountsPerNetwork: number; historyDays: number };
  plan: 'free' | 'pro';
}

const NETWORKS: { id: Network; name: string; icon: ReactNode; color: string; what: () => string }[] = [
  { id: 'instagram', name: 'Instagram', icon: <Camera />, color: '#E1306C', what: () => $t('Professional account (Creator or Business). Reels and posts: views, reach, likes, comments, shares and saves.') },
  { id: 'youtube', name: 'YouTube', icon: <Play />, color: '#FF0033', what: () => $t('Your channel: Shorts and videos with views, likes, comments, shares and subscribers gained.') },
  { id: 'tiktok', name: 'TikTok', icon: <Music2 />, color: '#25F4EE', what: () => $t('Your profile: videos with views, likes, comments and shares, plus followers.') },
];

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = aiToken();
  const res = await fetch(`/api/social${path}`, { ...init, cache: 'no-store', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error || `${res.status}`), { status: res.status });
  return data;
}

const ERRORS: Record<string, () => string> = {
  denied: () => $t('You cancelled the connection, nothing was changed.'),
  expired: () => $t('The sign-in took too long. Try connecting again.'),
  limit: () => $t('You’ve reached the accounts allowed on your plan for this network.'),
  failed: () => $t('The network didn’t let KROOPY connect. Check it’s a professional account and try again.'),
};

const ago = (ms?: number) => {
  if (!ms) return $t('not yet');
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return $t('just now');
  if (min < 60) return $t('{n} min ago', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return $t('{n} h ago', { n: h });
  return $t('{n} days ago', { n: Math.round(h / 24) });
};

function growth(f: Record<string, number>, days: number) {
  const keys = Object.keys(f).sort();
  if (keys.length < 2) return null;
  const last = f[keys[keys.length - 1]!]!;
  const limit = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const base = keys.filter((k) => k <= limit).pop() ?? keys[0]!;
  return last - f[base]!;
}

/** The connected accounts (Analytics → a network), loaded once a minute at most; null when signed out or not loaded yet. */
let accountsCache: { at: number; uid: string; accounts: Account[] } | null = null;
export function useConnectedAccounts(): Account[] | null {
  const user = useSync((s) => s.user);
  const kind = useSync((s) => s.kind);
  const live = !!user && kind === 'netlify';
  const uidKey = user?.id ?? '';
  const [accounts, setAccounts] = useState<Account[] | null>(() => (live && accountsCache?.uid === uidKey ? accountsCache.accounts : null));
  useEffect(() => {
    if (!live) return;
    if (accountsCache && accountsCache.uid === uidKey && Date.now() - accountsCache.at < 60_000) return setAccounts(accountsCache.accounts);
    let off = false;
    call<Status>('/status')
      .then((st) => {
        accountsCache = { at: Date.now(), uid: uidKey, accounts: st.accounts };
        if (!off) setAccounts(st.accounts);
      })
      .catch(() => !off && setAccounts([]));
    return () => {
      off = true;
    };
  }, [live, uidKey]);
  return live ? accounts : null;
}

export function SocialConnections() {
  const user = useSync((s) => s.user);
  const kind = useSync((s) => s.kind);
  const [st, setSt] = useState<Status | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSt(await call<Status>('/status'));
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  // Back from the network's sign-in page.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const connected = q.get('connected');
    const err = q.get('social_error');
    if (!connected && !err) return;
    const name = NETWORKS.find((n) => n.id === (connected || q.get('network')))?.name ?? '';
    if (connected) {
      toast($t('{network} connected. Importing your numbers…', { network: name }));
      track('social_connected');
      // The first import runs on the server right after connecting.
      setTimeout(() => void pullNow().then(load), 6000);
    } else toast(ERRORS[err!]?.() ?? ERRORS.failed!(), { tone: 'error' });
    q.delete('connected');
    q.delete('social_error');
    q.delete('network');
    history.replaceState(history.state, '', `${location.pathname}${q.toString() ? `?${q}` : ''}${location.hash}`);
  }, [load]);

  useEffect(() => {
    if (user && kind === 'netlify') void load();
  }, [user, kind, load]);

  if (kind !== 'netlify' || !user)
    return (
      <div className="social social--locked">
        <p className="subtle">{$t('Create a free KROOPY account (or sign in) to connect your accounts. The connection is kept safely in your account, not on this device.')}</p>
        <Link to="/account" className="btn btn--sm btn--lime">{$t('Create account')}</Link>
      </div>
    );
  if (error) return <p className="subtle">{$t('Couldn’t load your connected accounts. Check your connection and try again.')} <button className="link" onClick={() => void load()}>{$t('Retry')}</button></p>;
  if (!st) return <div className="social social--loading" aria-busy="true" />;

  const connect = async (network: Network) => {
    setBusy(network);
    try {
      const { url } = await call<{ url: string }>(`/${network}/start`, { method: 'POST' });
      location.assign(url);
    } catch (e) {
      setBusy(null);
      toast((e as Error).message, { tone: 'error' });
    }
  };
  const sync = async () => {
    setBusy('sync');
    try {
      const r = await call<Status & { imported: number; errors: number; waited: number }>('/sync', { method: 'POST' });
      setSt(r);
      await pullNow();
      if (r.errors) toast($t('Some accounts couldn’t be updated. Reconnect them if it keeps happening.'), { tone: 'error' });
      else if (r.waited && !r.imported) toast($t('Already up to date — you can sync again in a few minutes.'));
      else toast(r.imported === 1 ? $t('1 post updated in Analytics') : $t('{n} posts updated in Analytics', { n: r.imported }));
    } catch (e) {
      toast((e as Error).message, { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };
  const remove = async (a: Account) => {
    const ok = await confirmDialog({
      title: $t('Disconnect {handle}?', { handle: a.handle }),
      description: $t('KROOPY deletes its access to this account. The numbers already imported stay in Analytics (you can delete them there).'),
      confirmLabel: $t('Disconnect'),
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(`${a.network}/${a.id}`);
    try {
      setSt(await call<Status>(`/${a.network}/${encodeURIComponent(a.id)}`, { method: 'DELETE' }));
      toast($t('Disconnected'));
    } catch (e) {
      toast((e as Error).message, { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const any = st.accounts.length > 0;
  return (
    <div className="social">
      {NETWORKS.map((n) => {
        const accounts = st.accounts.filter((a) => a.network === n.id);
        const canAdd = st.configured[n.id] && accounts.length < st.limits.accountsPerNetwork;
        return (
          <div key={n.id} className="social__network">
            <div className="social__head">
              <span className="social__icon" style={{ ['--net' as string]: n.color }} aria-hidden>{n.icon}</span>
              <div className="grow" style={{ minWidth: 0 }}>
                <b>{n.name}</b>
                <p className="subtle">{n.what()}</p>
              </div>
              {st.configured[n.id] ? (
                canAdd && (
                  <Button size="sm" variant={accounts.length ? 'ghost' : 'lime'} loading={busy === n.id} onClick={() => void connect(n.id)}>
                    {accounts.length ? $t('Add another') : $t('Connect')}
                  </Button>
                )
              ) : (
                <span className="badge social__soon">{$t('Not set up yet')}</span>
              )}
            </div>
            {accounts.map((a) => {
              const days = Object.keys(a.followers).sort();
              const now = days.length ? a.followers[days[days.length - 1]!] : undefined;
              const g = growth(a.followers, 7);
              return (
                <div key={a.id} className="social__account">
                  {a.avatar ? <img src={a.avatar} alt="" className="social__avatar" referrerPolicy="no-referrer" loading="lazy" /> : <span className="social__avatar social__avatar--empty">{a.name.slice(0, 1)}</span>}
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="truncate"><b>{a.name}</b> <span className="subtle">{a.handle}</span></div>
                    <div className="social__meta">
                      {now !== undefined && <span>{$t('{n} followers', { n: compact(now) })}</span>}
                      {g !== null && g !== 0 && <span className={g > 0 ? 'social__up' : 'social__down'}>{g > 0 ? '+' : ''}{compact(g)} {$t('this week')}</span>}
                      <span>{$t('Updated {when}', { when: ago(a.lastSync) })}</span>
                    </div>
                    {a.lastError && <p className="social__error">{$t('The last import failed. If it keeps happening, disconnect and connect it again.')}</p>}
                  </div>
                  <Button size="sm" variant="ghost" icon={<Unplug />} iconOnly loading={busy === `${a.network}/${a.id}`} onClick={() => void remove(a)} aria-label={$t('Disconnect {handle}', { handle: a.handle })} />
                </div>
              );
            })}
          </div>
        );
      })}
      <div className="social__foot">
        <p className="subtle">
          <ShieldCheck size={14} /> {$t('Read-only: KROOPY can’t post, comment or read your messages. Your access is stored encrypted and deleted when you disconnect.')}{' '}
          {st.plan === 'pro' ? $t('Pro: up to {n} accounts per network and full history.', { n: st.limits.accountsPerNetwork }) : $t('Free: 1 account per network and the last {n} days. Pro: up to 3 and full history.', { n: st.limits.historyDays })}
        </p>
        {any && (
          <Button size="sm" icon={<RefreshCw />} loading={busy === 'sync'} onClick={() => void sync()}>
            {$t('Sync now')}
          </Button>
        )}
      </div>
    </div>
  );
}
