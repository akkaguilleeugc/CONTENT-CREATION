/* Teleprompter — read the script while recording, with the shot list at hand.
   Speed in words per minute, text size, mirror (for prompter glass), 3-2-1 countdown, a reading line,
   and an optional front-camera preview that records takes on the device (nothing is uploaded).
   Keys: Space play/pause · ↑/↓ speed · +/− size · R restart · M mirror · Esc close. */
import { Camera, CameraOff, Check, Circle, FlipHorizontal2, ListChecks, Minus, Pause, Play, Plus, RotateCcw, Square, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { $t } from '@/lib/i18n';
import type { ContentProject, Shot } from '@/lib/types';
import { toast } from '@/lib/ui';
import { track } from '@/lib/usage';
import { cn, downloadBlob, wordCount } from '@/lib/utils';
const PREFS = 'kroopy:prompter';
interface Prefs {
  wpm: number;
  size: number;
  mirror: boolean;
}
const readPrefs = (): Prefs => {
  try {
    return {
      wpm: 140,
      size: 44,
      mirror: false,
      ...(JSON.parse(localStorage.getItem(PREFS) || '{}') as Partial<Prefs>),
    };
  } catch {
    return { wpm: 140, size: 44, mirror: false };
  }
};
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const SECTIONS = (): { k: keyof ContentProject['script']; label: string }[] => [
  { k: 'hook', label: $t('Hook') },
  { k: 'intro', label: $t('Introduction') },
  { k: 'body', label: $t('Development') },
  { k: 'keyPoints', label: $t('Key points') },
  { k: 'cta', label: $t('Call to action') },
  { k: 'closing', label: $t('Closing') },
];

const pickMime = () => {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
};

export function Teleprompter({ project, onClose, onShots }: { project: ContentProject; onClose: () => void; onShots: (shots: Shot[]) => void }) {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [playing, setPlaying] = useState(false);
  const [count, setCount] = useState(0);
  const [showShots, setShowShots] = useState(false);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [takes, setTakes] = useState(0);
  const [progress, setProgress] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const pos = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);

  const parts = useMemo(
    () =>
      SECTIONS()
        .map((s) => ({ ...s, text: project.script[s.k].trim() }))
        .filter((s) => s.text),
    [project.script],
  );
  const words = useMemo(() => wordCount(parts.map((p) => p.text).join(' ')), [parts]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }, [prefs]);

  // Keep the screen awake while the prompter is open.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => undefined);
    document.body.style.overflow = 'hidden';
    return () => {
      void lock?.release().catch(() => undefined);
      document.body.style.overflow = '';
    };
  }, []);

  // Scrolling: pixels per second from words per minute and the text's height.
  useEffect(() => {
    if (!playing) return;
    const el = scroller.current;
    if (!el) return;
    pos.current = el.scrollTop;
    let last = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const textHeight = Math.max(1, el.scrollHeight - el.clientHeight);
      const pxPerSec = words ? (textHeight * prefs.wpm) / (words * 60) : 40;
      pos.current += pxPerSec * dt;
      el.scrollTop = pos.current;
      setProgress(Math.min(1, el.scrollTop / textHeight));
      if (el.scrollTop >= textHeight - 1) return setPlaying(false);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, prefs.wpm, words]);

  // 3-2-1
  useEffect(() => {
    if (!count) return;
    const id = setTimeout(() => {
      if (count === 1) {
        setCount(0);
        setPlaying(true);
      } else setCount(count - 1);
    }, 800);
    return () => clearTimeout(id);
  }, [count]);

  const start = useCallback(() => {
    if (playing || count) {
      setPlaying(false);
      setCount(0);
      return;
    }
    track('teleprompter');
    setCount(3);
  }, [playing, count]);

  const restart = () => {
    setPlaying(false);
    setCount(0);
    pos.current = 0;
    scroller.current?.scrollTo({ top: 0 });
    setProgress(0);
  };

  /* camera + takes */
  const stopCamera = useCallback(() => {
    recorder.current?.state === 'recording' && recorder.current.stop();
    setCam((s) => {
      s?.getTracks().forEach((t) => t.stop());
      return null;
    });
  }, []);
  useEffect(() => () => stopCamera(), [stopCamera]);
  useEffect(() => {
    if (video.current) video.current.srcObject = cam;
  }, [cam]);

  const toggleCamera = async () => {
    if (cam) return stopCamera();
    try {
      setCam(
        await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: { echoCancellation: true, noiseSuppression: true },
        }),
      );
    } catch {
      toast($t('KROOPY can’t use the camera. Allow it in your browser settings and try again.'), { tone: 'error' });
    }
  };

  const toggleRecord = () => {
    if (!cam) return;
    if (recorder.current?.state === 'recording') return recorder.current.stop();
    const mime = pickMime();
    if (mime === null) return toast($t('This browser can’t record video. Use your camera app with the prompter on screen.'), { tone: 'error' });
    const rec = new MediaRecorder(cam, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      setRecording(false);
      const type = rec.mimeType || 'video/webm';
      const blob = new Blob(chunks, { type });
      const n = takes + 1;
      setTakes(n);
      const name = `${(project.title || 'kroopy').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}-take-${n}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
      const file = new File([blob], name, { type });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          return;
        } catch {
          /* cancelled: download instead */
        }
      }
      downloadBlob(blob, name);
      toast($t('Take {n} saved to your downloads', { n }));
    };
    recorder.current = rec;
    rec.start(1000);
    setRecording(true);
    if (!playing && !count) start();
  };

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ') {
        e.preventDefault();
        start();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setPrefs((p) => ({ ...p, wpm: clampN(p.wpm + 10, 60, 260) }));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setPrefs((p) => ({ ...p, wpm: clampN(p.wpm - 10, 60, 260) }));
      } else if (e.key === '+' || e.key === '=') setPrefs((p) => ({ ...p, size: clampN(p.size + 4, 24, 96) }));
      else if (e.key === '-') setPrefs((p) => ({ ...p, size: clampN(p.size - 4, 24, 96) }));
      else if (e.key.toLowerCase() === 'r') restart();
      else if (e.key.toLowerCase() === 'm') setPrefs((p) => ({ ...p, mirror: !p.mirror }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, start]);

  const setShot = (id: string, status: Shot['status']) => onShots(project.shots.map((s) => (s.id === id ? { ...s, status } : s)));
  const shotsDone = project.shots.filter((s) => s.status !== 'pending').length;
  const minutes = words / prefs.wpm;

  return createPortal(
    <div className={cn('prompter', cam && 'prompter--cam', playing && 'prompter--playing')} role="dialog" aria-modal="true" aria-label={$t('Teleprompter')}>
      {cam && <video ref={video} className="prompter__video" autoPlay muted playsInline />}
      <div className="prompter__top">
        <div className="prompter__title truncate">{project.title || $t('Untitled')}</div>
        <span className="prompter__meta tnum">
          {$t('{n} words · ≈ {time}', {
            n: words,
            time: minutes >= 1 ? `${Math.floor(minutes)}m ${Math.round((minutes % 1) * 60)}s` : `${Math.round(minutes * 60)}s`,
          })}
        </span>
        {recording && (
          <span className="prompter__rec">
            <Circle size={10} fill="currentColor" /> REC
          </span>
        )}
        <button className="prompter__icon" onClick={onClose} aria-label={$t('Close teleprompter')}>
          <X />
        </button>
      </div>
      <div className="prompter__progress" style={{ transform: `scaleX(${progress})` }} />

      <div className="prompter__stage">
        <div ref={scroller} className="prompter__scroll" onClick={start} style={{ fontSize: prefs.size }}>
          <div className={cn('prompter__text', prefs.mirror && 'prompter__text--mirror')}>
            <div className="prompter__pad" />
            {parts.length ? (
              parts.map((p) => (
                <section key={p.k}>
                  <div className="prompter__label">{p.label}</div>
                  {p.text.split(/\n+/).map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </section>
              ))
            ) : (
              <p className="prompter__empty">{$t('Write the script first (Script tab) and it will scroll here.')}</p>
            )}
            <div className="prompter__pad" />
          </div>
        </div>
        <div className="prompter__line" aria-hidden />
        {count > 0 && (
          <div className="prompter__count display" aria-live="assertive">
            {count}
          </div>
        )}
      </div>

      {showShots && (
        <aside className="prompter__shots" aria-label={$t('Shot list')}>
          <div className="prompter__shots-head">
            <b>{$t('Shot list')}</b>
            <span className="tnum">
              {shotsDone}/{project.shots.length}
            </span>
          </div>
          {project.shots.length ? (
            <ul>
              {project.shots.map((s, i) => (
                <li key={s.id} className={cn(s.status === 'shot' && 'is-done', s.status === 'skipped' && 'is-skipped')}>
                  <button onClick={() => setShot(s.id, s.status === 'shot' ? 'pending' : 'shot')} aria-pressed={s.status === 'shot'} aria-label={$t('Mark shot {n} as recorded', { n: i + 1 })}>
                    {s.status === 'shot' ? <Check /> : i + 1}
                  </button>
                  <div>
                    <div>{s.description || $t('Shot {n}', { n: i + 1 })}</div>
                    <small>{[s.type ? $t(s.type) : '', s.location, s.gear].filter(Boolean).join(' · ')}</small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>{$t('No shots planned for this video.')}</p>
          )}
        </aside>
      )}

      <div className="prompter__bar">
        <button className="prompter__icon" onClick={restart} aria-label={$t('Back to the start')} title={$t('Back to the start (R)')}>
          <RotateCcw />
        </button>
        <button className="prompter__play" onClick={start} aria-label={playing || count ? $t('Pause') : $t('Start')}>
          {playing || count ? <Pause /> : <Play />}
        </button>
        <div className="prompter__ctl">
          <span>{$t('Speed')}</span>
          <input type="range" min={60} max={260} step={5} value={prefs.wpm} onChange={(e) => setPrefs({ ...prefs, wpm: Number(e.target.value) })} aria-label={$t('Speed (words per minute)')} />
          <span className="tnum">
            {prefs.wpm} {$t('wpm')}
          </span>
        </div>
        <div className="prompter__ctl prompter__ctl--size">
          <button className="prompter__icon" onClick={() => setPrefs({ ...prefs, size: clampN(prefs.size - 4, 24, 96) })} aria-label={$t('Smaller text')}>
            <Minus />
          </button>
          <span className="tnum">{prefs.size}</span>
          <button className="prompter__icon" onClick={() => setPrefs({ ...prefs, size: clampN(prefs.size + 4, 24, 96) })} aria-label={$t('Bigger text')}>
            <Plus />
          </button>
        </div>
        <button
          className={cn('prompter__icon', prefs.mirror && 'is-on')}
          onClick={() => setPrefs({ ...prefs, mirror: !prefs.mirror })}
          aria-pressed={prefs.mirror}
          aria-label={$t('Mirror text')}
          title={$t('Mirror text (M)')}
        >
          <FlipHorizontal2 />
        </button>
        <button className={cn('prompter__icon', showShots && 'is-on')} onClick={() => setShowShots(!showShots)} aria-pressed={showShots} aria-label={$t('Shot list')}>
          <ListChecks />
        </button>
        <button className={cn('prompter__icon', cam && 'is-on')} onClick={() => void toggleCamera()} aria-pressed={!!cam} aria-label={cam ? $t('Turn camera off') : $t('Turn camera on')}>
          {cam ? <CameraOff /> : <Camera />}
        </button>
        {cam && (
          <button className={cn('prompter__recbtn', recording && 'is-on')} onClick={toggleRecord} aria-label={recording ? $t('Stop recording') : $t('Record a take')}>
            {recording ? <Square /> : <Circle />} <span>{recording ? $t('Stop') : $t('Record')}</span>
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
