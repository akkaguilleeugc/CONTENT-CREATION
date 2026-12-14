import type { ReactNode } from 'react';
import symbol from '../brand/kroopy-symbol.png';
import wordmarkBlack from '../brand/kroo-wordmark.png';
import wordmarkWhite from '../brand/kroo-wordmark-white.png';

/** El logotipo KROO: las letras de KROOPY (con las «OO» entrelazadas). */
export function Wordmark({ height = 26 }: { height?: number }) {
  return (
    <span className="wordmark" style={{ height }}>
      <img className="wordmark__on-dark" src={wordmarkWhite} alt="KROO" draggable={false} />
      <img className="wordmark__on-light" src={wordmarkBlack} alt="" aria-hidden draggable={false} />
    </span>
  );
}

/** El símbolo «OO» sobre la placa lima, como el icono de KROOPY. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size, padding: `${size * 0.22}px ${size * 0.17}px` }}>
      <img src={symbol} alt="" draggable={false} />
    </span>
  );
}

/** Título de página con el punto rosa de la identidad KROOPY. */
export function PageHead({ title, sub, right, stop = true }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; stop?: boolean }) {
  return (
    <header className="page-head">
      <div>
        <h1 className="page-title">
          {title}
          {stop && <span className="stop" aria-hidden />}
        </h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {right && <div className="page-head__right">{right}</div>}
    </header>
  );
}
