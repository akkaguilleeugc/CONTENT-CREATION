// Números que «cuentan» hasta su valor (como en KROOPY). Respeta «reducir movimiento» de Windows.
import { useEffect, useRef, useState } from 'react';

const reduce = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function CountUp({ value, ms = 750 }: { value: number; ms?: number }) {
  const from = useRef(0);
  const [v, setV] = useState(() => (reduce() ? value : 0));
  useEffect(() => {
    if (reduce() || from.current === value) {
      from.current = value;
      setV(value);
      return;
    }
    const a = from.current;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 4);
      setV(Math.round(a + (value - a) * e));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, ms]);
  return <>{v}</>;
}
