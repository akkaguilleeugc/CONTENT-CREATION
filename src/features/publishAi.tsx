/* Content Studio → Publish: KROO writes the caption in your style, and turns the video into subtitles (.srt). */
import { Captions, Wand2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { uploadFiles } from '@/features/assets';
import { aiToken, writeCaption } from '@/lib/ai';
import { $t, LANG } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { ContentProject } from '@/lib/types';
import { confirmDialog, toast } from '@/lib/ui';
import { copyText, downloadBlob } from '@/lib/utils';
import { cues, MAX_FILE_BYTES, MAX_MINUTES, toSrt, transcribeFile } from './subtitles';

const scriptText = (p: ContentProject) =>
  [p.script.hook, p.script.intro, p.script.body, p.script.keyPoints, p.script.cta, p.script.closing]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join('\n\n');

const errorText = (e: unknown) => {
  const m = (e as Error)?.message || '';
  if (m === 'signin') return $t('Sign in to your KROOPY account to use KROOPY AI.');
  return m || $t('KROOPY AI could not answer right now.');
};

export function CaptionWithKroo({ p, onUse }: { p: ContentProject; onUse: (x: { caption: string; hashtags: string }) => void }) {
  const platforms = useStore((s) => s.settings.platforms);
  const [busy, setBusy] = useState(false);
  const signedIn = !!aiToken();
  const run = async () => {
    if (!p.title.trim() && !scriptText(p)) {
      toast($t('Write the title or the script first'), { tone: 'info' });
      return;
    }
    setBusy(true);
    try {
      const r = await writeCaption({
        projectId: p.id,
        title: p.title,
        script: scriptText(p),
        platform: p.platformIds.map((id) => platforms.find((x) => x.id === id)?.name ?? id).join(', '),
        lang: LANG,
        notes: p.description,
      });
      const has = p.publication.caption.trim() || p.publication.hashtags.trim();
      if (has && !(await confirmDialog({ title: $t('Replace your caption?'), description: $t('The caption and hashtags you wrote will be replaced by Kroo’s version.'), confirmLabel: $t('Replace') }))) return;
      onUse({ caption: r.caption, hashtags: r.hashtags });
      toast($t('Caption ready — change anything you like'), { description: r.samples ? $t('Written in the style of your other captions.') : undefined });
    } catch (e) {
      toast($t('Kroo couldn’t write the caption'), { tone: 'error', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" icon={<Wand2 />} onClick={run} loading={busy} disabled={!signedIn} tip={signedIn ? $t('Kroo writes the caption and hashtags from the script, in your style') : $t('Sign in to your KROOPY account to use KROOPY AI.')}>
      {busy ? $t('Writing…') : $t('Write it with Kroo')}
    </Button>
  );
}

export function SubtitlesButton({ p }: { p: ContentProject }) {
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [phase, setPhase] = useState<'idle' | 'reading' | 'writing'>('idle');
  const signedIn = !!aiToken();

  const run = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      toast($t('This video is too large'), { tone: 'error', description: $t('Use a file under 400 MB (export a lighter copy, or just the audio).') });
      return;
    }
    const ctrl = new AbortController();
    abort.current = ctrl;
    setPhase('reading');
    setProgress(null);
    try {
      const segs = await transcribeFile(
        file,
        (done, total) => {
          setPhase('writing');
          setProgress([done, total]);
        },
        ctrl.signal,
      );
      if (!segs.length) {
        toast($t('No speech found in this video'), { tone: 'info' });
        return;
      }
      const srt = toSrt(cues(segs));
      // Plain letters in the file name: some browsers drop a download's name when it has accents.
      const base = (p.title || file.name.replace(/\.[^.]+$/, '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const name = `${base || 'subtitles'}.srt`;
      const blob = new Blob([srt], { type: 'application/x-subrip' });
      downloadBlob(blob, name);
      await uploadFiles([new File([blob], name, { type: 'application/x-subrip' })], { projectId: p.id, type: 'document' });
      const text = segs.map((s) => s.text).join(' ');
      toast($t('Subtitles ready'), { description: $t('Downloaded and saved in this video’s files.'), action: { label: $t('Copy text'), run: () => void copyText(text) } });
    } catch (e) {
      if ((e as Error).name === 'AbortError' || ctrl.signal.aborted) toast($t('Subtitles cancelled'), { tone: 'info' });
      else if ((e as Error).message === 'too_long') toast($t('The video is too long'), { tone: 'error', description: $t('Subtitles work with videos of up to {n} minutes.', { n: MAX_MINUTES }) });
      else if (e instanceof DOMException || (e as Error).name === 'EncodingError') toast($t('KROOPY can’t read the audio of this file'), { tone: 'error', description: $t('Try an MP4, MOV, WEBM, MP3 or M4A file.') });
      else toast($t('Kroo couldn’t make the subtitles'), { tone: 'error', description: errorText(e) });
    } finally {
      setPhase('idle');
      setProgress(null);
      abort.current = null;
    }
  };

  const label = phase === 'reading' ? $t('Reading the audio…') : phase === 'writing' && progress ? $t('Transcribing {done}/{total}…', { done: progress[0] + (progress[0] < progress[1] ? 1 : 0), total: progress[1] }) : $t('Subtitles (.srt)');
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="video/*,audio/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void run(f);
        }}
      />
      <Button size="sm" icon={<Captions />} onClick={() => input.current?.click()} loading={phase !== 'idle'} disabled={!signedIn || phase !== 'idle'} tip={signedIn ? $t('Pick the video: Kroo writes its subtitles with timings (about 1 cent per 2 minutes of video). The video stays on your device; only its audio is sent.') : $t('Sign in to your KROOPY account to use KROOPY AI.')}>
        {label}
      </Button>
      {phase !== 'idle' && <Button size="sm" variant="ghost" iconOnly icon={<X />} onClick={() => abort.current?.abort()} aria-label={$t('Cancel')} />}
    </>
  );
}
