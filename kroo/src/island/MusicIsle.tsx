// La música en la isla: la píldora con la carátula y el ecualizador (o la línea de la letra que suena),
// los controles al pasar el ratón y el reproductor desplegado con la letra en karaoke, la barra para saltar
// y la carátula difuminada de fondo. Todo lo que se mueve en cada fotograma (barra, karaoke) va por variables
// CSS desde requestAnimationFrame, sin re-renderizar React.
import { ChevronDown, ChevronUp, Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { clockOf, control, lineIndex, lineProgress, position, useFrame, useLyricLine, type MusicState } from '../music';

/** Carátula (o un degradado con una nota si la app no da imagen). Al cambiar de canción entra con un fundido. */
export function Art({ m, size, radius }: { m: MusicState; size: number; radius: number }) {
  const np = m.np!;
  return (
    <span className="mi-art" style={{ width: size, height: size, borderRadius: radius } as CSSProperties} aria-hidden>
      {np.art ? (
        <img key={np.key} src={np.art} alt="" draggable={false} />
      ) : (
        <span key={np.key} className="mi-art__none">
          <Music2 size={Math.round(size * 0.48)} />
        </span>
      )}
    </span>
  );
}

/** Ecualizador: cuatro barras con el color de la carátula; en pausa se quedan quietas y bajas. */
export function Eq({ playing, small }: { playing: boolean; small?: boolean }) {
  return (
    <span className={`mi-eq ${playing ? 'is-on' : ''} ${small ? 'mi-eq--sm' : ''}`} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} style={{ '--i': i } as CSSProperties} />
      ))}
    </span>
  );
}

/** Texto que, si no cabe, se desliza despacio de lado a lado (con los bordes difuminados). */
export function Marquee({ text, className }: { text: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [dist, setDist] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const b = box.current;
      const i = inner.current;
      if (!b || !i) return;
      const d = Math.ceil(i.scrollWidth - b.clientWidth);
      setDist(d > 4 ? d : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [text]);
  return (
    <span ref={box} className={`mi-marq ${dist ? 'is-moving' : ''} ${className ?? ''}`} title={text}>
      <span ref={inner} key={text} style={dist ? ({ '--dist': `${dist}px`, '--dur': `${Math.max(7, 4 + dist / 22)}s` } as CSSProperties) : undefined}>
        {text}
      </span>
    </span>
  );
}

/** Botón de reproducir/pausar: los dos iconos se cruzan con un giro. */
function PlayPause({ m, big }: { m: MusicState; big?: boolean }) {
  const playing = m.np?.status === 'playing';
  return (
    <button
      className={`mi-btn mi-btn--play ${big ? 'mi-btn--big' : ''} ${playing ? 'is-playing' : ''} isle-nt`}
      onClick={() => void control('toggle')}
      disabled={!m.np?.canToggle}
      aria-label={playing ? 'Pausar' : 'Reproducir'}
      title={playing ? 'Pausar' : 'Reproducir'}
    >
      <span className="mi-pp mi-pp--pause">
        <Pause size={big ? 20 : 15} fill="currentColor" strokeWidth={0} />
      </span>
      <span className="mi-pp mi-pp--play">
        <Play size={big ? 20 : 15} fill="currentColor" strokeWidth={0} />
      </span>
    </button>
  );
}

function Skip({ dir, m, big }: { dir: 'prev' | 'next'; m: MusicState; big?: boolean }) {
  const [kick, setKick] = useState(0);
  const enabled = dir === 'next' ? m.np?.canNext : m.np?.canPrev || m.np?.canSeek;
  return (
    <button
      className={`mi-btn mi-btn--skip isle-nt ${big ? 'mi-btn--mid' : ''}`}
      data-dir={dir}
      onClick={() => {
        setKick((k) => k + 1);
        void control(dir);
      }}
      disabled={!enabled}
      aria-label={dir === 'next' ? 'Siguiente' : 'Anterior'}
      title={dir === 'next' ? 'Siguiente' : 'Anterior'}
    >
      <span key={kick} className={kick ? 'mi-kick' : ''}>
        {dir === 'next' ? <SkipForward size={big ? 18 : 15} fill="currentColor" strokeWidth={1.5} /> : <SkipBack size={big ? 18 : 15} fill="currentColor" strokeWidth={1.5} />}
      </span>
    </button>
  );
}

// ---------- píldora ----------

/** La isla en reposo con música: carátula + ecualizador, o carátula + la línea de la letra que suena. */
export function MusicPill({ m, lyric }: { m: MusicState; lyric: boolean }) {
  const np = m.np!;
  const playing = np.status === 'playing';
  const { lines, i } = useLyricLine(m);
  const text = lyric && lines ? (lines[i]?.text ?? '') : '';
  const fill = useRef<HTMLSpanElement>(null);
  useFrame(
    (ms) => {
      if (!lines || !fill.current) return;
      fill.current.style.setProperty('--k', lineProgress(lines, lineIndex(lines, ms), ms, np.dur).toFixed(3));
    },
    lyric && !!lines && playing,
  );
  return (
    <div className={`isle__row mi-pill ${lyric ? 'mi-pill--lyric' : ''}`}>
      <Art m={m} size={22} radius={6} />
      {lyric ? (
        <span className="mi-pill__line">
          {text ? (
            <span key={i} ref={fill} className="mi-karaoke mi-line-in">
              {text}
            </span>
          ) : (
            <span key={`t${i}`} className="mi-pill__dim mi-line-in">
              {i < 0 ? `${np.title}${np.artist ? ` · ${np.artist}` : ''}` : '♪'}
            </span>
          )}
        </span>
      ) : (
        <span className="isle__fill" />
      )}
      <Eq playing={playing} small />
    </div>
  );
}

// ---------- al pasar el ratón ----------

export function MusicPeek({ m, onExpand }: { m: MusicState; onExpand: () => void }) {
  const np = m.np!;
  return (
    <div className="isle__row mi-peek">
      <button className="mi-peek__art isle-nt" onClick={onExpand} title="Ver la letra y más" aria-label="Desplegar el reproductor">
        <Art m={m} size={38} radius={10} />
      </button>
      <span className="mi-peek__meta">
        <Marquee text={np.title || 'Sin título'} className="mi-title" />
        <Marquee text={np.artist || np.app} className="mi-sub" />
      </span>
      <span className="mi-ctrl">
        <Skip dir="prev" m={m} />
        <PlayPause m={m} />
        <Skip dir="next" m={m} />
      </span>
      <button className="mi-btn mi-btn--ghost isle-nt" onClick={onExpand} title="Ver la letra y más" aria-label="Desplegar el reproductor">
        <ChevronDown size={15} />
      </button>
    </div>
  );
}

// ---------- reproductor desplegado ----------

/** Alto del reproductor: con letra sincronizada, tres líneas; si no, una nota corta. */
export const playerHeight = (m: MusicState, notch: boolean) => (m.lyrics.status === 'synced' ? 280 : m.lyrics.status === 'off' ? 196 : 222) + (notch ? 4 : 0);

export function MusicPlayer({ m, onClose, onOpenApp }: { m: MusicState; onClose: () => void; onOpenApp: () => void }) {
  const np = m.np!;
  const playing = np.status === 'playing';
  return (
    <div className="mi-player" style={{ '--mc': m.color } as CSSProperties}>
      {np.art && <img key={np.key} className="mi-player__bg" src={np.art} alt="" aria-hidden draggable={false} />}
      <span className="mi-player__shade" aria-hidden />
      <div className="mi-player__head">
        <button className="mi-player__art isle-nt" onClick={onOpenApp} title="Abrir en KROO" aria-label="Abrir en KROO">
          <Art m={m} size={62} radius={14} />
        </button>
        <span className="mi-player__meta">
          <Marquee text={np.title || 'Sin título'} className="mi-title mi-title--big" />
          <Marquee text={[np.artist, np.album].filter(Boolean).join(' · ') || np.app} className="mi-sub" />
          <span className="mi-app">
            <i className={/spotify/i.test(np.appId) ? 'is-spotify' : ''} />
            {np.app}
            {!playing && <em> · en pausa</em>}
          </span>
        </span>
        <Eq playing={playing} />
        <button className="mi-btn mi-btn--ghost isle-nt" onClick={onClose} title="Plegar" aria-label="Plegar el reproductor">
          <ChevronUp size={16} />
        </button>
      </div>
      <Lyrics m={m} />
      <Progress m={m} />
      <div className="mi-player__ctrl">
        <Skip dir="prev" m={m} big />
        <PlayPause m={m} big />
        <Skip dir="next" m={m} big />
      </div>
    </div>
  );
}

/** Tres líneas de la letra: la anterior, la que suena (rellenándose como un karaoke) y la siguiente. */
function Lyrics({ m }: { m: MusicState }) {
  const np = m.np!;
  const st = m.lyrics.status;
  const { lines, i } = useLyricLine(m);
  const fill = useRef<HTMLSpanElement>(null);
  useFrame(
    (ms) => {
      if (!lines || !fill.current) return;
      fill.current.style.setProperty('--k', lineProgress(lines, lineIndex(lines, ms), ms, np.dur).toFixed(3));
    },
    !!lines && np.status === 'playing',
  );
  if (st === 'off') return null;
  if (!lines) {
    const note: Record<string, ReactNode> = {
      idle: '',
      loading: <span className="isle-shimmer">Buscando la letra…</span>,
      plain: 'Esta letra no tiene tiempos: la tienes entera en Inicio.',
      instrumental: '♪ Instrumental',
      none: 'No hay letra sincronizada para esta canción.',
      error: m.lyrics.error || 'No pude buscar la letra.',
    };
    return <p className="mi-lyrics__note">{note[st] ?? ''}</p>;
  }
  // La primera «línea» es la intro (puntos que laten) para que antes de cantar también haya algo.
  const all = [{ t: -1, text: '' }, ...lines];
  const cur = i + 1;
  return (
    <div className="mi-lyrics" aria-live="off">
      <div className="mi-lyrics__stack" style={{ '--li': cur } as CSSProperties}>
        {all.map((l, k) => {
          const d = k - cur;
          if (d < -2 || d > 3) return <span key={k} className="mi-ly" aria-hidden />;
          const cls = d === 0 ? 'is-on' : Math.abs(d) === 1 ? 'is-near' : 'is-far';
          const size = l.text.length > 54 ? 'is-xlong' : l.text.length > 40 ? 'is-long' : '';
          return (
            <button
              key={k}
              className={`mi-ly ${cls} ${size} isle-nt`}
              onClick={() => k > 0 && np.canSeek && void control('seek', Math.max(0, l.t - 150))}
              tabIndex={-1}
              title={k > 0 && np.canSeek ? 'Ir a esta línea' : undefined}
            >
              {k === 0 || !l.text ? (
                <span className={`mi-dots ${d === 0 ? 'is-on' : ''}`}>
                  <i />
                  <i />
                  <i />
                </span>
              ) : d === 0 ? (
                <span ref={fill} className="mi-karaoke">
                  {l.text}
                </span>
              ) : (
                <span>{l.text}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Barra de progreso: avanza sola; pulsa o arrastra para saltar (si la app lo permite). */
export function Progress({ m, big }: { m: MusicState; big?: boolean }) {
  const np = m.np!;
  const bar = useRef<HTMLDivElement>(null);
  const now = useRef<HTMLSpanElement>(null);
  const left = useRef<HTMLSpanElement>(null);
  const drag = useRef<number | null>(null);
  const paint = (ms: number) => {
    const p = np.dur ? Math.min(1, ms / np.dur) : 0;
    bar.current?.style.setProperty('--p', p.toFixed(4));
    if (now.current) now.current.textContent = clockOf(ms);
    if (left.current) left.current.textContent = np.dur ? `-${clockOf(Math.max(0, np.dur - ms))}` : '';
  };
  useFrame((ms) => drag.current === null && paint(ms), np.status === 'playing');
  useEffect(() => paint(position()), [np.pos, np.at, np.dur, np.key]);
  const at = (e: React.PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * np.dur;
  };
  const can = np.canSeek && np.dur > 0;
  return (
    <div className={`mi-prog ${big ? 'mi-prog--big' : ''}`}>
      <span ref={now} className="mi-prog__t">
        0:00
      </span>
      <div
        ref={bar}
        className={`mi-prog__bar isle-nt ${can ? 'is-seekable' : ''}`}
        role="slider"
        aria-label="Posición de la canción"
        aria-valuemin={0}
        aria-valuemax={Math.round(np.dur / 1000)}
        onPointerDown={(e) => {
          if (!can) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = at(e);
          e.currentTarget.classList.add('is-dragging');
          paint(drag.current);
        }}
        onPointerMove={(e) => {
          if (drag.current === null) return;
          drag.current = at(e);
          paint(drag.current);
        }}
        onPointerUp={(e) => {
          if (drag.current === null) return;
          const to = drag.current;
          drag.current = null;
          e.currentTarget.classList.remove('is-dragging');
          void control('seek', to);
        }}
        onPointerCancel={(e) => {
          drag.current = null;
          e.currentTarget.classList.remove('is-dragging');
        }}
      >
        <span className="mi-prog__fill" />
        <span className="mi-prog__knob" />
      </div>
      <span ref={left} className="mi-prog__t mi-prog__t--r" />
    </div>
  );
}
