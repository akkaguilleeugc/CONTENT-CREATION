// Teleprompter de KROO: una ventana siempre encima, pensada para ponerla justo debajo de la cámara. El guion
// sube solo a la velocidad que elijas o, con «Seguir mi voz», solo mientras hablas (el micrófono se analiza en
// tu PC; no se graba ni se envía nada). Espacio: empezar/parar · ↑/↓: velocidad · +/−: tamaño · M: espejo ·
// V: seguir mi voz · R: volver al principio · Esc: cerrar.
import { FlipHorizontal2, Mic, MicOff, Minus, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Prefs {
  speed: number;
  size: number;
  mirror: boolean;
  follow: boolean;
}
const PREFS_KEY = 'kroo.prompter.v1';
const DEFAULTS: Prefs = { speed: 42, size: 44, mirror: false, follow: false };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function loadPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

/** Nivel de voz del micrófono, calculado aquí mismo. Devuelve una función que dice si estás hablando. */
function useVoiceGate(on: boolean) {
  const speaking = useRef(false);
  const [state, setState] = useState<'off' | 'starting' | 'on' | 'error'>('off');
  useEffect(() => {
    if (!on) {
      speaking.current = false;
      setState('off');
      return;
    }
    let stop = false;
    let ctx: AudioContext | null = null;
    let stream: MediaStream | null = null;
    let raf = 0;
    setState('starting');
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        if (stop) return;
        ctx = new AudioContext();
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(an);
        const buf = new Float32Array(an.fftSize);
        let floor = 0.01;
        let lastVoice = 0;
        setState('on');
        const loop = () => {
          an.getFloatTimeDomainData(buf);
          let sum = 0;
          for (const x of buf) sum += x * x;
          const rms = Math.sqrt(sum / buf.length);
          // El ruido de fondo se aprende despacio; la voz es lo que sale claramente por encima.
          floor = rms < floor ? floor * 0.9 + rms * 0.1 : floor * 0.998 + rms * 0.002;
          if (rms > Math.max(0.012, floor * 2.6)) lastVoice = performance.now();
          speaking.current = performance.now() - lastVoice < 650;
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch {
        setState('error');
      }
    })();
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      speaking.current = false;
    };
  }, [on]);
  return { speaking, state };
}

export default function Prompter() {
  const [script, setScript] = useState<KrooPrompterScript | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [playing, setPlaying] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [idle, setIdle] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const voice = useVoiceGate(prefs.follow);

  useLayoutEffect(() => {
    document.documentElement.classList.add('is-prompter');
    document.documentElement.dataset.theme = 'dark';
    document.title = 'Teleprompter · KROO';
  }, []);
  useEffect(() => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)), [prefs]);

  // Guion: el que mande KROO (y si llega otro, se cambia).
  useEffect(() => {
    void window.kroo?.prompter.get().then((s) => s && setScript(s));
    return window.kroo?.prompter.onLoad((s) => {
      setScript(s);
      setPlaying(false);
      setCount(null);
      pos.current = 0;
      if (scroller.current) scroller.current.scrollTop = 0;
    });
  }, []);

  // Desplazamiento suave (fracciones de píxel acumuladas).
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const el = scroller.current;
    if (!el) return;
    pos.current = el.scrollTop;
    const step = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      if (!prefs.follow || voice.speaking.current) {
        pos.current += prefs.speed * dt;
        el.scrollTop = pos.current;
      } else pos.current = el.scrollTop;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) setPlaying(false);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, prefs.speed, prefs.follow]);

  // Cuenta atrás 3-2-1 antes de empezar.
  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      setCount(null);
      setPlaying(true);
      return;
    }
    const t = window.setTimeout(() => setCount(count - 1), 700);
    return () => window.clearTimeout(t);
  }, [count]);

  const toggle = useCallback(() => {
    if (count !== null) return setCount(null);
    if (playing) return setPlaying(false);
    const el = scroller.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) el.scrollTop = pos.current = 0;
    setCount(3);
  }, [playing, count]);
  const restart = () => {
    setPlaying(false);
    setCount(null);
    pos.current = 0;
    scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const set = (p: Partial<Prefs>) => setPrefs((x) => ({ ...x, ...p }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'ArrowUp') set({ speed: clamp(prefs.speed + 6, 8, 220) });
      else if (e.key === 'ArrowDown') set({ speed: clamp(prefs.speed - 6, 8, 220) });
      else if (e.key === '+' || e.key === '=') set({ size: clamp(prefs.size + 4, 24, 96) });
      else if (e.key === '-') set({ size: clamp(prefs.size - 4, 24, 96) });
      else if (e.key.toLowerCase() === 'm') set({ mirror: !prefs.mirror });
      else if (e.key.toLowerCase() === 'v') set({ follow: !prefs.follow });
      else if (e.key.toLowerCase() === 'r' || e.key === 'Home') restart();
      else if (e.key === 'Escape') window.kroo?.prompter.close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, prefs]);

  // Los controles se esconden mientras lees (vuelven al mover el ratón).
  useEffect(() => {
    let t = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), 2200);
    };
    wake();
    window.addEventListener('mousemove', wake);
    return () => {
      window.removeEventListener('mousemove', wake);
      window.clearTimeout(t);
    };
  }, []);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    if (!playing) pos.current = el.scrollTop;
    const max = el.scrollHeight - el.clientHeight;
    setProgress(max > 0 ? el.scrollTop / max : 0);
  };

  const words = script ? script.sections.reduce((a, s) => a + s.text.split(/\s+/).filter(Boolean).length, 0) : 0;

  return (
    <div className={`prompter ${playing && idle ? 'is-idle' : ''}`}>
      <header className="prompter__bar">
        <div className="prompter__title">
          <span className="kicker">Teleprompter</span>
          <b title={script?.title}>{script?.title ?? 'Sin guion'}</b>
        </div>
        <div className="prompter__controls">
          <button className="pbtn pbtn--main" onClick={toggle} aria-label={playing ? 'Pausar' : 'Empezar'} title="Espacio">
            {playing || count !== null ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button className="pbtn" onClick={restart} aria-label="Volver al principio" title="R">
            <RotateCcw size={15} />
          </button>
          <span className="pgroup" title="Velocidad (↑/↓)">
            <button className="pbtn pbtn--sm" onClick={() => set({ speed: clamp(prefs.speed - 6, 8, 220) })} aria-label="Más despacio">
              <Minus size={13} />
            </button>
            <span className="pgroup__val">{Math.round(prefs.speed / 6)}</span>
            <button className="pbtn pbtn--sm" onClick={() => set({ speed: clamp(prefs.speed + 6, 8, 220) })} aria-label="Más rápido">
              <Plus size={13} />
            </button>
          </span>
          <span className="pgroup" title="Tamaño del texto (+/−)">
            <button className="pbtn pbtn--sm" onClick={() => set({ size: clamp(prefs.size - 4, 24, 96) })} aria-label="Letra más pequeña">
              <span className="pbtn__a pbtn__a--sm">A</span>
            </button>
            <button className="pbtn pbtn--sm" onClick={() => set({ size: clamp(prefs.size + 4, 24, 96) })} aria-label="Letra más grande">
              <span className="pbtn__a">A</span>
            </button>
          </span>
          <button className={`pbtn ${prefs.mirror ? 'is-on' : ''}`} onClick={() => set({ mirror: !prefs.mirror })} aria-label="Espejo" title="Espejo (M)">
            <FlipHorizontal2 size={15} />
          </button>
          <button className={`pbtn pbtn--wide ${prefs.follow ? 'is-on' : ''}`} onClick={() => set({ follow: !prefs.follow })} title="Avanza solo mientras hablas (V)">
            {voice.state === 'error' ? <MicOff size={15} /> : <Mic size={15} />}
            <span>{voice.state === 'error' ? 'Sin micro' : 'Seguir mi voz'}</span>
          </button>
          <button className="pbtn" onClick={() => window.kroo?.prompter.close()} aria-label="Cerrar" title="Esc">
            <X size={15} />
          </button>
        </div>
      </header>
      <div className="prompter__progress" aria-hidden>
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="prompter__view">
        <div className="prompter__line" style={{ fontSize: prefs.size }} aria-hidden />
        <div ref={scroller} className={`prompter__scroll ${prefs.mirror ? 'is-mirror' : ''}`} onScroll={onScroll} onWheel={() => playing && setPlaying(false)} onClick={toggle} style={{ fontSize: prefs.size }}>
          <div className="prompter__pad" />
          {script ? (
            script.sections.map((s, i) => (
              <section key={i} className="prompter__sec">
                {s.label && <span className="prompter__label">{s.label}</span>}
                {s.text
                  .split(/\n{2,}/)
                  .filter((p) => p.trim())
                  .map((p, j) => (
                    <p key={j}>{p.trim()}</p>
                  ))}
              </section>
            ))
          ) : (
            <p className="prompter__empty">Abre un guion desde Contenido o Notas, o pídeselo a KROO: «abre el teleprompter con el guion de…»</p>
          )}
          <div className="prompter__end">Fin · {words} palabras</div>
          <div className="prompter__pad" />
        </div>
        {count !== null && count > 0 && (
          <div className="prompter__count" key={count}>
            {count}
          </div>
        )}
        {prefs.follow && voice.state === 'on' && <span className={`prompter__mic ${playing ? 'is-live' : ''}`} aria-hidden />}
      </div>
    </div>
  );
}
