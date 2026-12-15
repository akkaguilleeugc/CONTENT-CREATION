/* Rest between sets: a countdown pill above the bottom bar, on every screen. It runs from the
   real clock (so it survives reloads and a locked phone) and, when it ends, vibrates, beeps and —
   if KROOPY is in the background — shows a notification. */
import { Minus, Plus, Timer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { $t } from '@/lib/i18n';
import { haptic, systemNotify } from '@/lib/pwa';

const KEY = 'kroopy:rest';
interface Rest {
  end: number | null;
  total: number;
}
const load = (): Rest => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null') as Rest | null;
    if (r && typeof r.end === 'number' && r.end > Date.now() - 5000) return r;
  } catch {
    /* ignore */
  }
  return { end: null, total: 0 };
};
export const useRest = create<Rest>(() => load());
const save = (r: Rest) => {
  useRest.setState(r);
  try {
    if (r.end) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};

export const startRest = (sec: number) => {
  if (!(sec > 0)) return;
  save({ end: Date.now() + sec * 1000, total: sec });
  unlockAudio();
};
export const stopRest = () => save({ end: null, total: 0 });
export const addRest = (sec: number) => {
  const r = useRest.getState();
  if (!r.end) return;
  const end = Math.max(Date.now() + 1000, r.end + sec * 1000);
  save({ end, total: Math.max(r.total + sec, 1) });
};

/* A short beep. Mobile browsers only play sound after a tap, so the context is opened on the tap
   that starts the rest and reused when it ends. */
let ctx: AudioContext | null = null;
function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}
function beep() {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    for (const [i, f] of [880, 1175].entries()) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.18);
      o.stop(t + i * 0.18 + 0.18);
    }
  } catch {
    /* ignore */
  }
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function RestBar() {
  const { end, total } = useRest();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [end]);
  useEffect(() => {
    if (!end) return;
    const left = end - Date.now();
    const id = setTimeout(
      () => {
        try {
          navigator.vibrate?.([180, 90, 180]);
        } catch {
          haptic(20);
        }
        beep();
        if (document.hidden) void systemNotify($t('Rest over'), $t('Time for your next set.'), '/gym', 'kroopy-rest');
        stopRest();
      },
      Math.max(0, left),
    );
    return () => clearTimeout(id);
  }, [end]);
  if (!end) return null;
  const left = end - now;
  const pct = total > 0 ? Math.max(0, Math.min(1, left / (total * 1000))) : 0;
  return (
    <div className="restbar" role="timer" aria-live="off" aria-label={$t('Rest')}>
      <span className="restbar__ring" style={{ ['--p' as string]: pct }} aria-hidden>
        <Timer />
      </span>
      <span className="restbar__label">{$t('Rest')}</span>
      <b className="restbar__time">{fmt(left)}</b>
      <button type="button" className="restbar__btn" onClick={() => addRest(-15)} aria-label={$t('15 seconds less')}>
        <Minus />
      </button>
      <button type="button" className="restbar__btn" onClick={() => addRest(15)} aria-label={$t('15 seconds more')}>
        <Plus />
      </button>
      <button type="button" className="restbar__btn restbar__btn--skip" onClick={stopRest} aria-label={$t('Skip rest')}>
        <X />
      </button>
    </div>
  );
}
