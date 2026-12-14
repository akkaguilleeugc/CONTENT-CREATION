// El núcleo de KROO: Kroo en el centro de unos anillos HUD que giran y laten con tu voz y con la suya.
import { useEffect, useRef } from 'react';
import type { Status } from '../assistant';
import { onLevel } from '../voice';
import { Mascot, type MascotState } from './Mascot';

const mascotFor: Record<Status, MascotState> = {
  idle: 'idle',
  listening: 'listening',
  transcribing: 'thinking',
  thinking: 'thinking',
  answering: 'streaming',
  speaking: 'dictating',
  error: 'confused',
};

export const statusLabel: Record<Status, string> = {
  idle: 'En línea',
  listening: 'Escuchando',
  transcribing: 'Entendiendo',
  thinking: 'Pensando',
  answering: 'Respondiendo',
  speaking: 'Hablando',
  error: 'Atención',
};

export function Core({ status, size = 320, onClick, mood }: { status: Status; size?: number; onClick?: () => void; mood?: MascotState | null }) {
  const ref = useRef<HTMLDivElement>(null);

  // El nivel de audio mueve los anillos sin re-renderizar React.
  useEffect(() => {
    const off = onLevel((l) => {
      const el = ref.current;
      if (!el) return;
      const prev = Number(el.style.getPropertyValue('--level') || 0);
      el.style.setProperty('--level', String(prev + (l - prev) * 0.35));
    });
    return () => {
      off();
    };
  }, []);

  const ticks = Array.from({ length: 60 }, (_, i) => i);
  return (
    <div ref={ref} className={`core core--${status}`} style={{ width: size, height: size }}>
      <svg className="core__hud" viewBox="0 0 400 400" aria-hidden>
        <defs>
          <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--core-a)" stopOpacity="0.35" />
            <stop offset="60%" stopColor="var(--core-a)" stopOpacity="0.06" />
            <stop offset="100%" stopColor="var(--core-a)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle className="core__glow" cx="200" cy="200" r="190" fill="url(#coreGlow)" />
        <g className="core__ticks">
          {ticks.map((i) => (
            <line key={i} x1="200" y1="14" x2="200" y2={i % 5 === 0 ? 26 : 20} transform={`rotate(${i * 6} 200 200)`} />
          ))}
        </g>
        <circle className="core__ring core__ring--a" cx="200" cy="200" r="168" />
        <circle className="core__ring core__ring--b" cx="200" cy="200" r="150" />
        <circle className="core__ring core__ring--c" cx="200" cy="200" r="134" />
        <circle className="core__pulse" cx="200" cy="200" r="120" />
      </svg>
      <div className="core__mascot">
        <Mascot size={Math.round(size * 0.46)} state={mood ?? mascotFor[status]} followPointer={status === 'idle'} label="KROO" />
      </div>
      {onClick && <button className="core__hit" aria-label="Hablar con KROO" onClick={onClick} />}
    </div>
  );
}
