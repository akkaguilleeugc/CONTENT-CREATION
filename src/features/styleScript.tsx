/* «Write it in my style» (Content Studio → Script): Kroo writes this video's script the way the person already
   talks, using their own previous scripts as the reference. Nothing changes until they press «Use this script». */
import { Check, RefreshCw, Wand2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mascot } from '@/components/Mascot';
import { Button, Textarea } from '@/components/ui';
import { aiToken, writeScript, type StyledScript } from '@/lib/ai';
import { $t, LANG } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { ContentProject } from '@/lib/types';
import { confirmDialog, toast } from '@/lib/ui';

const PARTS = ['hook', 'intro', 'body', 'keyPoints', 'cta', 'closing'] as const;
const LABEL = (): Record<(typeof PARTS)[number], string> => ({
  hook: $t('Hook'),
  intro: $t('Introduction'),
  body: $t('Development'),
  keyPoints: $t('Key points'),
  cta: $t('Call to action'),
  closing: $t('Closing'),
});

export function StyleScript({ p, onUse }: { p: ContentProject; onUse: (script: ContentProject['script']) => void }) {
  const platforms = useStore((s) => s.settings.platforms);
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<StyledScript | null>(null);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const signedIn = !!aiToken();

  const run = async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError('');
    try {
      const r = await writeScript(
        {
          projectId: p.id,
          notes,
          lang: LANG,
          project: {
            title: p.title,
            description: p.description,
            format: p.format,
            duration: p.duration ?? 0,
            platforms: p.platformIds.map((id) => platforms.find((x) => x.id === id)?.name ?? id),
            concept: p.concept,
            script: p.script,
          },
        },
        ctrl.signal,
      );
      if (!ctrl.signal.aborted) setOut(r);
    } catch (e) {
      if (!ctrl.signal.aborted) setError((e as Error).message || $t('KROOPY AI could not answer right now.'));
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  };

  const use = async () => {
    if (!out) return;
    const has = PARTS.some((k) => p.script[k]?.trim());
    if (has && !(await confirmDialog({ title: $t('Replace your script?'), description: $t('What you wrote in these sections will be replaced by Kroo’s version.'), confirmLabel: $t('Replace') })))
      return;
    onUse({ ...p.script, ...out.script });
    toast($t('Script ready — change anything you like'));
    setOpen(false);
    setOut(null);
  };

  if (!open)
    return (
      <Button
        size="sm"
        icon={<Wand2 />}
        disabled={!p.title.trim()}
        onClick={() => (signedIn ? setOpen(true) : toast($t('Sign in to use KROOPY AI'), { tone: 'info' }))}
        tip={$t('Kroo writes this script the way you talk, using your previous scripts')}
      >
        {$t('Write it in my style')}
      </Button>
    );

  const label = LABEL();
  return (
    <section className="style-script" aria-label={$t('Write it in my style')}>
      <div className="style-script__head">
        <Wand2 size={16} aria-hidden />
        <b>{$t('Write it in my style')}</b>
        <Button size="sm" variant="ghost" iconOnly icon={<X />} aria-label={$t('Close')} onClick={() => (abort.current?.abort(), setOpen(false), setBusy(false))} />
      </div>
      {!out && !busy && (
        <>
          <p className="subtle style-script__lead">{$t('Kroo reads your previous scripts (the ones that did best first) and writes this one in your voice. Nothing changes until you keep it.')}</p>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={$t('Anything to include? (optional) e.g. mention the discount, end with a question')}
            maxLength={600}
            aria-label={$t('Notes for this script')}
          />
          {error && <p className="field__error">{error}</p>}
          <div className="style-script__actions">
            <Button variant="lime" icon={<Wand2 />} onClick={() => void run()}>
              {$t('Write the script')}
            </Button>
          </div>
        </>
      )}
      {busy && (
        <div className="style-script__loading" aria-live="polite">
          <Mascot size={64} state="thinking" />
          <p>{$t('Kroo is reading how you write…')}</p>
        </div>
      )}
      {out && !busy && (
        <>
          <p className="style-script__style">{out.style}</p>
          {out.samples.length > 0 && <p className="subtle small">{$t('Based on: {titles}', { titles: out.samples.map((t) => `«${t}»`).join(', ') })}</p>}
          <dl className="style-script__preview">
            {PARTS.filter((k) => out.script[k]).map((k) => (
              <div key={k}>
                <dt>{label[k]}</dt>
                <dd>{out.script[k]}</dd>
              </div>
            ))}
          </dl>
          <div className="style-script__actions">
            <Button icon={<RefreshCw />} onClick={() => void run()}>
              {$t('Another version')}
            </Button>
            <Button variant="lime" icon={<Check />} onClick={() => void use()}>
              {$t('Use this script')}
            </Button>
          </div>
        </>
      )}
      {!signedIn && (
        <p className="subtle small">
          <Link to="/account" className="link">
            {$t('Create account')}
          </Link>
        </p>
      )}
    </section>
  );
}
