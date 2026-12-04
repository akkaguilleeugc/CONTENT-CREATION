/* Account → your plan (Free / Pro) and invites. Pro is earned by inviting creators (no payments yet). */
import { BarChart3, Check, Copy, Crown, Gift, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';
import { growthMe, inviteLink, pendingRef, type GrowthMe } from '@/lib/growth';
import { $t } from '@/lib/i18n';
import { toast } from '@/lib/ui';
import { track } from '@/lib/usage';
import { copyText, fmtDate } from '@/lib/utils';

const PRO_PERKS = () => [
  $t('Twice as much KROOPY AI every day and month'),
  $t('Up to 3 connected accounts per network'),
  $t('Full history of imported statistics'),
];

export function PlanCard() {
  const [me, setMe] = useState<GrowthMe | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    growthMe().then(setMe).catch(() => setFailed(true));
  }, []);
  if (failed) return null;
  if (!me) return <div className="panel plan-card plan-card--loading" aria-busy="true" />;

  const link = inviteLink(me.ref);
  const share = async () => {
    track('referral_shared');
    const data = { title: 'KROOPY', text: $t('I plan and create my videos with KROOPY. Join with my link and get {n} days of Pro:', { n: me.friendDays }), url: link };
    if (navigator.share) await navigator.share(data).catch(() => undefined);
    else if (await copyText(`${data.text} ${link}`)) toast($t('Invite link copied'));
  };
  const copy = async () => {
    if (await copyText(link)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  const left = Math.max(0, me.maxReferrals - me.referrals);

  return (
    <div className="panel plan-card">
      <div className="plan-card__head">
        <span className={me.plan === 'pro' ? 'plan-badge plan-badge--pro' : 'plan-badge'}>
          {me.plan === 'pro' ? <Crown /> : null} {me.plan === 'pro' ? 'Pro' : 'Free'}
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="display" style={{ fontSize: 20 }}>{me.plan === 'pro' ? $t('You have KROOPY Pro') : $t('KROOPY Free')}</div>
          <div className="subtle" style={{ fontSize: 13 }}>
            {me.admin ? $t('Owner account — Pro always on.') : me.proUntil ? $t('Pro until {date}', { date: fmtDate(new Date(me.proUntil).toISOString(), 'd MMM yyyy') }) : $t('Everything you need to plan and create. Invite creators to unlock Pro.')}
          </div>
        </div>
      </div>
      <ul className="plan-card__perks">
        {PRO_PERKS().map((p) => (
          <li key={p} className={me.plan === 'pro' ? 'is-on' : ''}>
            <Check /> {p}
          </li>
        ))}
      </ul>
      <div className="plan-card__invite">
        <div className="row gap-8"><Gift /> <b>{$t('Invite creators, get Pro')}</b></div>
        <p className="subtle">{$t('Each friend who joins with your link gets {friend} days of Pro, and you get {you} more days.', { friend: me.friendDays, you: me.inviterDays })} {left > 0 ? $t('{n} invites left.', { n: left }) : $t('You’ve used all your invites — thank you!')}</p>
        <div className="plan-card__link">
          <code className="truncate">{link}</code>
          <Button size="sm" icon={copied ? <Check /> : <Copy />} onClick={() => void copy()} aria-label={$t('Copy link')}>{copied ? $t('Copied') : $t('Copy')}</Button>
          <Button size="sm" variant="lime" icon={<Share2 />} onClick={() => void share()}>{$t('Share')}</Button>
        </div>
        {me.referrals > 0 && <p className="subtle" style={{ fontSize: 12.5 }}>{me.referrals === 1 ? $t('1 creator joined with your link.') : $t('{n} creators joined with your link.', { n: me.referrals })}</p>}
      </div>
      <p className="subtle plan-card__soon">{$t('Paid Pro subscriptions are coming. Until then, Pro is only earned with invites.')}</p>
      {me.admin && (
        <Link to="/stats" className="btn btn--sm plan-card__admin">
          <BarChart3 /> {$t('KROOPY statistics (owner)')}
        </Link>
      )}
    </div>
  );
}

/** Shown before signing in when the person arrived with a friend's invite link. */
export function InvitedNote() {
  const ref = pendingRef();
  if (!ref) return null;
  return (
    <div className="panel invited-note">
      <Gift />
      <p>{$t('You were invited by a creator: create your account to get 14 days of KROOPY Pro.')}</p>
    </div>
  );
}
