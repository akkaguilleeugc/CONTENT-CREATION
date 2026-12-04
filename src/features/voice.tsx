/* Voice note → idea. Talk for up to 3 minutes; with an account, KROOPY AI transcribes it and shapes it into an
   idea card. Without one, the browser's own dictation is used when it has it. Either way the idea form opens
   filled in — nothing is saved until the person taps Save. */
import { Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/overlay';
import { Button } from '@/components/ui';
import { aiToken } from '@/lib/ai';
import { $t, LANG } from '@/lib/i18n';
import { useSync } from '@/lib/sync';
import { openModal, toast } from '@/lib/ui';
import { track } from '@/lib/usage';

const MAX_SECONDS = 180;
export const useVoice = create<{ open: boolean }>(() => ({ open: false }));
export const openVoiceCapture = () => useVoice.setState({ open: true });

export function VoiceCaptureHost() {
  const open = useVoice((s) => s.open);
  if (!open) return null;
  return <VoiceCapture onClose={() => useVoice.setState({ open: false })} />;
}

type SpeechRec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const SpeechRecognition = (): (new () => SpeechRec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const mimeType = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? '';

function openIdea(title: string, description: string, tags: string[] = []) {
  openModal({ kind: 'idea', defaults: { title: title.slice(0, 120), description, tags } });
}
const titleFrom = (text: string) => {
  const first = text.split(/[.!?\n]/)[0]?.trim() ?? '';
  return first.length > 70 ? `${first.slice(0, 68)}…` : first || $t('Voice idea');
};

function VoiceCapture({ onClose }: { onClose: () => void }) {
  const user = useSync((s) => s.user);
  const useAi = !!user && !!aiToken();
  const canDictate = !!SpeechRecognition();
  const canRecord = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const [phase, setPhase] = useState<'idle' | 'recording' | 'working' | 'error'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [live, setLive] = useState('');
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const speech = useRef<SpeechRec | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const raf = useRef(0);
  const finalText = useRef('');

  const cleanup = () => {
    if (tick.current) clearInterval(tick.current);
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(() => () => {
    cleanup();
    try {
      rec.current?.state === 'recording' && rec.current.stop();
      speech.current?.stop();
    } catch {
      /* already stopped */
    }
  }, []);

  const meter = (s: MediaStream) => {
    try {
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(s).connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const loop = () => {
        an.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 64));
        raf.current = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      /* no meter */
    }
  };

  const start = async () => {
    setError('');
    setLive('');
    finalText.current = '';
    setSeconds(0);
    try {
      if (useAi && canRecord) {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        stream.current = s;
        const type = mimeType();
        const r = new MediaRecorder(s, type ? { mimeType: type, audioBitsPerSecond: 48_000 } : undefined);
        chunks.current = [];
        r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
        r.onstop = () => void upload(new Blob(chunks.current, { type: r.mimeType || type || 'audio/webm' }));
        r.start(1000);
        rec.current = r;
        meter(s);
      } else if (canDictate) {
        const SR = SpeechRecognition()!;
        const sr = new SR();
        sr.lang = LANG === 'en' ? 'en-GB' : LANG === 'es' ? 'es-ES' : 'pt-BR';
        sr.continuous = true;
        sr.interimResults = true;
        sr.onresult = (e) => {
          let interim = '';
          let fin = '';
          for (let i = 0; i < e.results.length; i++) {
            const r = e.results[i]!;
            if (r.isFinal) fin += r[0]!.transcript;
            else interim += r[0]!.transcript;
          }
          finalText.current = fin;
          setLive(`${fin}${interim}`);
        };
        sr.onerror = (e) => {
          if (e.error !== 'aborted' && e.error !== 'no-speech') setError($t('Dictation stopped: {why}', { why: e.error }));
        };
        sr.onend = () => finishDictation();
        sr.start();
        speech.current = sr;
      } else return;
      setPhase('recording');
      tick.current = setInterval(() => setSeconds((n) => n + 1), 1000);
    } catch {
      cleanup();
      setPhase('error');
      setError($t('KROOPY can’t use the microphone. Allow it in your browser settings and try again.'));
    }
  };

  const stop = () => {
    if (tick.current) clearInterval(tick.current);
    if (rec.current?.state === 'recording') {
      setPhase('working');
      rec.current.stop();
    } else if (speech.current) {
      speech.current.stop();
    }
  };

  const finishDictation = () => {
    cleanup();
    speech.current = null;
    const text = (finalText.current || '').trim();
    if (!text) {
      setPhase('idle');
      return;
    }
    track('voice_idea');
    onClose();
    openIdea(titleFrom(text), text);
  };

  const upload = async (blob: Blob) => {
    cleanup();
    if (blob.size < 2000) {
      setPhase('idle');
      setError($t('That was too short. Hold on a little longer.'));
      return;
    }
    setPhase('working');
    try {
      const res = await fetch(`/api/ai/voice?lang=${encodeURIComponent(LANG)}`, { method: 'POST', headers: { 'content-type': blob.type || 'audio/webm', authorization: `Bearer ${aiToken() ?? ''}` }, body: blob });
      const data = (await res.json().catch(() => ({}))) as { transcript?: string; idea?: { title: string; description: string; tags: string[] }; error?: string };
      if (!res.ok || !data.idea) throw new Error(data.error || $t('KROOPY AI could not answer right now.'));
      track('voice_idea');
      onClose();
      openIdea(data.idea.title || titleFrom(data.transcript ?? ''), data.idea.description, data.idea.tags);
      toast($t('Kroo turned your voice note into an idea'), { description: $t('Check it and tap Save.') });
    } catch (e) {
      setPhase('error');
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (phase === 'recording' && seconds >= MAX_SECONDS) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, seconds]);

  const unsupported = !(useAi && canRecord) && !canDictate;
  const mm = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <Modal open onClose={onClose} title={$t('Voice idea')} description={$t('Say your idea out loud — Kroo writes it down.')} size="sm" initialFocus={false}>
      <div className="voice">
        <Mascot size={96} state={phase === 'recording' ? 'listening' : phase === 'working' ? 'writing' : phase === 'error' ? 'confused' : 'curious'} />
        {unsupported ? (
          <p className="subtle center">{user ? $t('This browser can’t record audio.') : $t('Sign in to turn voice notes into ideas with KROOPY AI.')}</p>
        ) : phase === 'working' ? (
          <p className="voice__status" aria-live="polite">{$t('Kroo is listening back…')}</p>
        ) : (
          <>
            <button
              type="button"
              className={phase === 'recording' ? 'voice__btn voice__btn--on' : 'voice__btn'}
              style={{ ['--level' as string]: level }}
              onClick={() => (phase === 'recording' ? stop() : void start())}
              aria-label={phase === 'recording' ? $t('Stop recording') : $t('Start recording')}
            >
              {phase === 'recording' ? <Square /> : <Mic />}
            </button>
            <p className="voice__status tnum" aria-live="polite">{phase === 'recording' ? `${mm} / 3:00` : $t('Tap to talk')}</p>
          </>
        )}
        {live && <p className="voice__live">{live}</p>}
        {error && <p className="voice__error" role="alert">{error}</p>}
        {!user && canDictate && !unsupported && <p className="subtle center voice__hint">{$t('Without an account, your browser’s dictation is used.')}</p>}
        <Button variant="ghost" onClick={onClose}>{$t('Cancel')}</Button>
      </div>
    </Modal>
  );
}
