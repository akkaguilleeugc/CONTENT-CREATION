// «Ahora suena» en Inicio: la canción que suena en el PC con su carátula, controles, barra para saltar y la
// letra completa, que se desplaza sola con la línea que toca (pulsa una línea para ir a ese momento).
import { Pause, Play, RotateCw, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Art, Eq, Marquee, Progress } from '../island/MusicIsle';
import { control, lineIndex, lineProgress, retryLyrics, useFrame, useLyricLine, useMusic, useMusicVisible, type MusicState } from '../music';

export function NowPlayingCard() {
  const m = useMusic();
  const visible = useMusicVisible(m);
  const card = useRef<HTMLElement>(null);
  // Desde la isla («abrir en KROO»): se ilumina un momento y se pone a la vista.
  useEffect(() => {
    const flash = () => {
      const el = card.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('is-flash');
      void el.offsetWidth;
      el.classList.add('is-flash');
    };
    const onArg = (e: Event) => (e as CustomEvent<string>).detail === 'music' && flash();
    window.addEventListener('kroo:page-arg', onArg);
    if (sessionStorage.getItem('kroo.pageArg') === 'home:music') {
      sessionStorage.removeItem('kroo.pageArg');
      window.setTimeout(flash, 120);
    }
    return () => window.removeEventListener('kroo:page-arg', onArg);
  }, [visible]);
  if (!visible || !m.np) return null;
  const np = m.np;
  const playing = np.status === 'playing';
  return (
    <section ref={card} className="np-card" style={{ '--mc': m.color } as CSSProperties} aria-label="Ahora suena">
      {np.art && <img key={np.key} className="mi-player__bg" src={np.art} alt="" aria-hidden draggable={false} />}
      <span className="mi-player__shade" aria-hidden />
      <div className="np-card__head">
        <Art m={m} size={84} radius={16} />
        <div className="np-card__meta">
          <span className="mi-app">
            <i className={/spotify/i.test(np.appId) ? 'is-spotify' : ''} />
            Ahora suena · {np.app}
            {!playing && ' · en pausa'}
          </span>
          <Marquee text={np.title || 'Sin título'} className="mi-title mi-title--big" />
          <Marquee text={[np.artist, np.album].filter(Boolean).join(' · ') || np.app} className="mi-sub" />
        </div>
        <Eq playing={playing} />
        <div className="np-card__ctrl">
          <button className="mi-btn mi-btn--skip mi-btn--mid" onClick={() => void control('prev')} disabled={!np.canPrev && !np.canSeek} aria-label="Anterior" title="Anterior">
            <SkipBack size={18} fill="currentColor" strokeWidth={1.5} />
          </button>
          <button
            className={`mi-btn mi-btn--play mi-btn--big ${playing ? 'is-playing' : ''}`}
            onClick={() => void control('toggle')}
            disabled={!np.canToggle}
            aria-label={playing ? 'Pausar' : 'Reproducir'}
            title={playing ? 'Pausar' : 'Reproducir'}
          >
            <span className="mi-pp mi-pp--pause">
              <Pause size={20} fill="currentColor" strokeWidth={0} />
            </span>
            <span className="mi-pp mi-pp--play">
              <Play size={20} fill="currentColor" strokeWidth={0} />
            </span>
          </button>
          <button className="mi-btn mi-btn--skip mi-btn--mid" onClick={() => void control('next')} disabled={!np.canNext} aria-label="Siguiente" title="Siguiente">
            <SkipForward size={18} fill="currentColor" strokeWidth={1.5} />
          </button>
        </div>
      </div>
      <Progress m={m} big />
      <FullLyrics m={m} />
    </section>
  );
}

function FullLyrics({ m }: { m: MusicState }) {
  const np = m.np!;
  const st = m.lyrics.status;
  const { lines, i } = useLyricLine(m);
  const box = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const userScroll = useRef(0);
  const [, force] = useState(0);
  useFrame(
    (ms) => {
      if (!lines || !fill.current) return;
      fill.current.style.setProperty('--k', lineProgress(lines, lineIndex(lines, ms), ms, np.dur).toFixed(3));
    },
    !!lines && np.status === 'playing',
  );
  // La línea que suena se queda en el centro (salvo si acabas de desplazar tú la letra).
  useEffect(() => {
    const el = box.current;
    if (!el || i < 0 || Date.now() - userScroll.current < 4000) return;
    const line = el.querySelector<HTMLElement>(`[data-i="${i}"]`);
    if (line) el.scrollTo({ top: line.offsetTop - el.clientHeight / 2 + line.offsetHeight / 2, behavior: 'smooth' });
  }, [i, lines]);
  if (st === 'off')
    return (
      <p className="np-note">
        La letra está desactivada.
        <button className="btn btn--soft btn--sm" onClick={() => void window.kroo?.setMainSettings({ lyrics: true })}>
          Activar la letra
        </button>
        <span className="np-src">Se busca en lrclib.net con el título y el artista.</span>
      </p>
    );
  if (st === 'plain') return <p className="np-plain">{m.lyrics.plain}</p>;
  if (!lines)
    return (
      <p className="np-note">
        {st === 'loading' ? (
          <span className="isle-shimmer">Buscando la letra…</span>
        ) : st === 'instrumental' ? (
          '♪ Instrumental'
        ) : st === 'error' ? (
          <>
            {m.lyrics.error || 'No pude buscar la letra.'}
            <button
              className="btn btn--soft btn--sm"
              onClick={() => {
                retryLyrics();
                force((x) => x + 1);
              }}
            >
              <RotateCw size={14} /> Reintentar
            </button>
          </>
        ) : st === 'none' ? (
          'No hay letra para esta canción en LRCLIB.'
        ) : (
          ''
        )}
      </p>
    );
  return (
    <>
      <div ref={box} className="np-lyrics" onWheel={() => (userScroll.current = Date.now())} onPointerDown={() => (userScroll.current = Date.now())} role="list" aria-label="Letra">
        {lines.map((l, k) => (
          <button
            key={k}
            data-i={k}
            role="listitem"
            className={`np-ly ${k === i ? 'is-on' : k < i ? 'is-past' : ''}`}
            onClick={() => {
              userScroll.current = 0;
              if (np.canSeek) void control('seek', Math.max(0, l.t - 150));
            }}
            title={np.canSeek ? 'Ir a esta línea' : undefined}
          >
            {k === i && l.text ? (
              <span ref={fill} className="mi-karaoke">
                {l.text}
              </span>
            ) : (
              l.text || '♪'
            )}
          </button>
        ))}
      </div>
      <span className="np-src">Letra sincronizada de LRCLIB (lrclib.net).</span>
    </>
  );
}
