/* «Are you enjoying KROOPY?» — asked at a good moment (just after a video goes live, from the second one on, at
   most every 4 months). Happy → invite a creator (and rate us once KROOPY is in the stores). Not happy → tell us
   what to fix (anonymous feedback). Also opened from Settings → Help. */
import { Heart, Send, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/overlay';
import { Button, Textarea } from '@/components/ui';
import { growthMe, inviteLink, sendFeedback } from '@/lib/growth';
import { $t } from '@/lib/i18n';
import { isAndroid, isIOS } from '@/lib/pwa';
import { isExternalApply, useStore } from '@/lib/store';
import { useSync } from '@/lib/sync';
import { toast } from '@/lib/ui';
import { track } from '@/lib/usage';
import { copyText } from '@/lib/utils';

type Step = 'ask' | 'love' | 'feedback' | 'thanks';
export const useReview = create<{ open: boolean; step: Step; context: string }>(() => ({ open: false, step: 'ask', context: '' }));
export const openFeedback = () => useReview.setState({ open: true, step: 'feedback', context: 'settings' });

const EVERY = 120 * 86_400_000;
/* Store pages, once the apps exist (set at build time; empty = not shown). */
const STORE_URL = isIOS ? import.meta.env.VITE_APP_STORE_URL : isAndroid ? import.meta.env.VITE_PLAY_STORE_URL : '';

export function ReviewPromptHost() {
  const { open, step } = useReview();
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        if (s.projects === prev.projects || isExternalApply()) return;
        const before = new Map(prev.projects.map((p) => [p.id, p.stage]));
        const justPublished = s.projects.some((p) => p.stage === 'published' && before.has(p.id) && before.get(p.id) !== 'published');
        if (!justPublished) return;
        track('video_published');
        const published = s.projects.filter((p) => p.publishedAt && !p.demo).length;
        const last = s.settings.reviewAskedAt ? Date.parse(s.settings.reviewAskedAt) : 0;
        if (published < 2 || Date.now() - last < EVERY || useReview.getState().open) return;
        setTimeout(() => {
          useStore.getState().setSettings({ reviewAskedAt: new Date().toISOString() });
          useReview.setState({ open: true, step: 'ask', context: 'published' });
        }, 2600);
      }),
    [],
  );
  if (!open) return null;
  return <ReviewPrompt step={step} />;
}

function ReviewPrompt({ step }: { step: Step }) {
  const user = useSync((s) => s.user);
  const [rating, setRating] = useState<1 | 2 | 3 | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => useReview.setState({ open: false });
  const go = (s: Step) => useReview.setState({ step: s });

  const share = async () => {
    let url = 'https://kroopy.es';
    if (user) url = await growthMe().then((m) => inviteLink(m.ref)).catch(() => url);
    const data = { title: 'KROOPY', text: $t('I plan and create my videos with KROOPY. Try it:'), url };
    track('referral_shared');
    if (navigator.share) {
      await navigator.share(data).catch(() => undefined);
    } else if (await copyText(`${data.text} ${url}`)) toast($t('Invite link copied'));
    close();
  };

  const submit = async () => {
    if (!text.trim() && rating === null) return;
    setBusy(true);
    try {
      await sendFeedback(rating, text.trim(), useReview.getState().context);
      track('feedback_sent');
      go('thanks');
    } catch (e) {
      toast($t('Could not send it'), { tone: 'error', description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={close} title={step === 'feedback' ? $t('Help us improve KROOPY') : $t('Quick question')} size="sm" initialFocus={step === 'feedback'}>
      <div className="review">
        {step === 'ask' && (
          <>
            <Mascot size={96} state="happy" />
            <p className="review__q display">{$t('Are you enjoying KROOPY?')}</p>
            <div className="review__faces">
              <button type="button" onClick={() => { setRating(3); go('love'); }}><span aria-hidden>😍</span>{$t('Love it')}</button>
              <button type="button" onClick={() => { setRating(2); go('feedback'); }}><span aria-hidden>🙂</span>{$t('It’s OK')}</button>
              <button type="button" onClick={() => { setRating(1); go('feedback'); }}><span aria-hidden>😕</span>{$t('Not really')}</button>
            </div>
          </>
        )}
        {step === 'love' && (
          <>
            <Mascot size={96} state="celebrate" />
            <p className="review__q display">{$t('That means a lot!')}</p>
            <p className="subtle center">{user ? $t('Invite a creator friend: you both get Pro days.') : $t('Tell a creator friend about KROOPY — it helps us more than anything.')}</p>
            <div className="review__actions">
              {STORE_URL && (
                <a className="btn" href={STORE_URL} target="_blank" rel="noreferrer" onClick={close}>
                  <Heart /> {$t('Rate KROOPY')}
                </a>
              )}
              <Button variant="lime" icon={<Share2 />} onClick={() => void share()}>{$t('Invite a creator')}</Button>
              <Button variant="ghost" onClick={close}>{$t('Not now')}</Button>
            </div>
          </>
        )}
        {step === 'feedback' && (
          <>
            <p className="subtle">{$t('What would make KROOPY better for you? It’s anonymous — we read every message.')}</p>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2000} placeholder={$t('Something missing, something annoying, an idea…')} autoGrow />
            <div className="review__actions">
              <Button variant="ghost" onClick={close}>{$t('Cancel')}</Button>
              <Button variant="primary" icon={<Send />} disabled={busy || (!text.trim() && rating === null)} onClick={() => void submit()}>{$t('Send')}</Button>
            </div>
          </>
        )}
        {step === 'thanks' && (
          <>
            <Mascot size={96} state="proud" />
            <p className="review__q display">{$t('Thank you!')}</p>
            <p className="subtle center">{$t('Your message reached the KROOPY team.')}</p>
            <Button variant="primary" onClick={close}>{$t('Done')}</Button>
          </>
        )}
      </div>
    </Modal>
  );
}
