// Gráficas de KROO en SVG: línea (progreso) y barras (volumen). Marcas finas, rejilla discreta,
// cursor con lectura de datos al pasar el ratón o con las flechas del teclado, y la tabla de datos debajo.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

const nf = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
const nfCompact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });

/** Marcas redondas para el eje: pasos de 1, 2, 2,5 o 5 (×10ⁿ). */
function niceTicks(min: number, max: number, count = 4, fromZero = false): number[] {
  if (fromZero) min = Math.min(0, min);
  if (min === max) {
    const pad = Math.max(1, Math.abs(max) * 0.1);
    min = fromZero ? 0 : min - pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Elige qué etiquetas del eje X caben sin pisarse (siempre la última). */
function pickLabels(xs: number[], minGap: number): Set<number> {
  const keep = new Set<number>();
  if (!xs.length) return keep;
  const last = xs.length - 1;
  keep.add(last);
  let prev = -Infinity;
  for (let i = 0; i < last; i++) {
    if (xs[i] - prev >= minGap && xs[last] - xs[i] >= minGap) {
      keep.add(i);
      prev = xs[i];
    }
  }
  return keep;
}

function Tip({ x, width, top, children }: { x: number; width: number; top: number; children: ReactNode }) {
  const left = x < width / 2;
  return (
    <div className="viz-tip" style={left ? { left: x + 14, top } : { right: width - x + 14, top }} role="presentation">
      {children}
    </div>
  );
}

export interface LinePoint {
  /** Fecha en ms (el eje X es de tiempo: los huecos entre entrenos se ven como huecos). */
  x: number;
  y: number;
  /** Etiqueta corta del eje («3 mar»). */
  tick: string;
  /** Lo que sale en la lectura: valor destacado y detalle. */
  value: string;
  detail: string;
}

export function LineChart({ points, label, unit = '', height = 190 }: { points: LinePoint[]; label: string; unit?: string; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const m = { l: 46, r: 64, t: 14, b: 28 };
  const pw = Math.max(40, width - m.l - m.r);
  const ph = height;

  const g = useMemo(() => {
    if (!points.length) return null;
    const xs = points.map((p) => p.x);
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    if (x0 === x1) {
      x0 -= 86400000 * 3;
      x1 += 86400000 * 3;
    }
    const ys = points.map((p) => p.y);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = (hi - lo) * 0.12 || Math.max(1, hi * 0.08);
    const ticks = niceTicks(Math.max(0, lo - pad), hi + pad, 4);
    const y0 = ticks[0];
    const y1 = ticks[ticks.length - 1];
    const sx = (x: number) => m.l + ((x - x0) / (x1 - x0)) * pw;
    const sy = (y: number) => m.t + ph - ((y - y0) / (y1 - y0 || 1)) * ph;
    const pts = points.map((p) => ({ ...p, px: sx(p.x), py: sy(p.y) }));
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p.px.toFixed(1)},${p.py.toFixed(1)}`).join('');
    const area = pts.length > 1 ? `${line}L${pts[pts.length - 1].px.toFixed(1)},${m.t + ph}L${pts[0].px.toFixed(1)},${m.t + ph}Z` : '';
    return { pts, line, area, ticks, sy, labels: pickLabels(pts.map((p) => p.px), 64) };
  }, [points, pw, ph]);

  if (!g) return null;
  const last = g.pts[g.pts.length - 1];
  const a = active !== null ? g.pts[active] : null;
  const fmtTick = (v: number) => (g.ticks[g.ticks.length - 1] >= 10000 ? nfCompact.format(v) : nf.format(v));

  const nearest = (clientX: number, el: Element) => {
    const x = clientX - el.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < g.pts.length; i++) if (Math.abs(g.pts[i].px - x) < Math.abs(g.pts[best].px - x)) best = i;
    return best;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const cur = active ?? g.pts.length - 1;
      setActive(Math.max(0, Math.min(g.pts.length - 1, cur + (e.key === 'ArrowLeft' ? -1 : 1))));
    } else if (e.key === 'Escape') setActive(null);
  };

  return (
    <div
      ref={ref}
      className="viz"
      tabIndex={0}
      role="img"
      aria-label={`${label}. Último: ${last.value} (${last.tick}). Usa las flechas para recorrer los puntos.`}
      onFocus={() => setActive((x) => x ?? g.pts.length - 1)}
      onBlur={() => setActive(null)}
      onKeyDown={onKey}
    >
      {width > 0 && (
        <svg width={width} height={m.t + ph + m.b} onPointerMove={(e) => setActive(nearest(e.clientX, e.currentTarget))} onPointerLeave={() => setActive(null)}>
          <g className="viz-grid">
            {g.ticks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={m.l + pw} y1={g.sy(t)} y2={g.sy(t)} />
                <text x={m.l - 8} y={g.sy(t)} dy="0.32em" textAnchor="end">
                  {fmtTick(t)}
                </text>
              </g>
            ))}
          </g>
          <g className="viz-axis">
            {g.pts.map((p, i) =>
              g.labels.has(i) ? (
                <text key={i} x={p.px} y={m.t + ph + 18} textAnchor={i === g.pts.length - 1 && g.pts.length > 1 ? 'end' : 'middle'}>
                  {p.tick}
                </text>
              ) : null,
            )}
          </g>
          {g.area && <path className="viz-area" d={g.area} />}
          {g.pts.length > 1 && <path className="viz-line" d={g.line} pathLength={1} />}
          {a && <line className="viz-cross" x1={a.px} x2={a.px} y1={m.t} y2={m.t + ph} />}
          {g.pts.map((p, i) => (
            <circle key={i} className={`viz-dot ${i === active ? 'is-on' : ''} ${i === g.pts.length - 1 ? 'is-end' : ''}`} cx={p.px} cy={p.py} r={i === active || i === g.pts.length - 1 ? 4.5 : 3} />
          ))}
          <text className="viz-endlabel" x={last.px + 10} y={last.py} dy="0.32em">
            {nf.format(last.y)}
            {unit && <tspan className="viz-unit"> {unit}</tspan>}
          </text>
        </svg>
      )}
      {a && width > 0 && (
        <Tip x={a.px} width={width} top={6}>
          <b>{a.value}</b>
          <span>
            <i className="viz-key viz-key--line" />
            {a.detail}
          </span>
        </Tip>
      )}
    </div>
  );
}

export interface Bar {
  key: string;
  tick: string;
  value: number;
  /** Lectura: valor destacado y detalle. */
  text: string;
  detail: string;
}

/** Columnas desde cero; la última (la semana actual), o la que digas con `cap`, lleva su número encima. */
export function BarChart({ bars, label, height = 170, cap }: { bars: Bar[]; label: string; height?: number; cap?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const m = { l: 46, r: 10, t: 22, b: 28 };
  const pw = Math.max(40, width - m.l - m.r);
  const ph = height;
  const max = Math.max(0, ...bars.map((b) => b.value));
  const ticks = niceTicks(0, max || 1, 3, true);
  const top = ticks[ticks.length - 1];
  const sy = (v: number) => m.t + ph - (v / top) * ph;
  const band = pw / Math.max(1, bars.length);
  const bw = Math.min(24, band * 0.62);
  const cx = (i: number) => m.l + band * (i + 0.5);
  const labels = pickLabels(
    bars.map((_, i) => cx(i)),
    58,
  );
  const fmtTick = (v: number) => (top >= 10000 ? nfCompact.format(v) : nf.format(v));
  const lastI = bars.length - 1;
  const capI = cap !== undefined && cap >= 0 && cap <= lastI ? cap : lastI;
  const edge = capI === lastI && band < 56;

  const col = (i: number) => {
    const v = bars[i].value;
    if (v <= 0) return '';
    const x0 = cx(i) - bw / 2;
    const x1 = x0 + bw;
    const yb = m.t + ph;
    const y = sy(v);
    const r = Math.min(4, (yb - y) / 2, bw / 2);
    return `M${x0},${yb}V${y + r}A${r},${r} 0 0 1 ${x0 + r},${y}H${x1 - r}A${r},${r} 0 0 1 ${x1},${y + r}V${yb}Z`;
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const cur = active ?? lastI;
      setActive(Math.max(0, Math.min(lastI, cur + (e.key === 'ArrowLeft' ? -1 : 1))));
    } else if (e.key === 'Escape') setActive(null);
  };
  const a = active !== null ? bars[active] : null;

  return (
    <div
      ref={ref}
      className={`viz ${active !== null ? 'viz--hover' : ''}`}
      tabIndex={0}
      role="img"
      aria-label={`${label}. ${bars[capI] ? `${bars[capI].tick}: ${bars[capI].text}` : ''}. Usa las flechas para recorrer las columnas.`}
      onFocus={() => setActive((x) => x ?? lastI)}
      onBlur={() => setActive(null)}
      onKeyDown={onKey}
    >
      {width > 0 && (
        <svg width={width} height={m.t + ph + m.b} onPointerLeave={() => setActive(null)}>
          <g className="viz-grid">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={m.l + pw} y1={sy(t)} y2={sy(t)} />
                <text x={m.l - 8} y={sy(t)} dy="0.32em" textAnchor="end">
                  {fmtTick(t)}
                </text>
              </g>
            ))}
          </g>
          <g className="viz-axis">
            {bars.map((b, i) =>
              labels.has(i) ? (
                <text key={b.key} x={cx(i)} y={m.t + ph + 18} textAnchor="middle">
                  {b.tick}
                </text>
              ) : null,
            )}
          </g>
          {bars.map((b, i) => (
            <g key={b.key} className={`viz-col ${i === active ? 'is-on' : ''}`} onPointerEnter={() => setActive(i)}>
              <rect className="viz-hit" x={m.l + band * i} y={m.t} width={band} height={ph} />
              {b.value > 0 && <path className="viz-bar" d={col(i)} style={{ animationDelay: `${i * 28}ms` }} />}
            </g>
          ))}
          {bars[capI]?.value > 0 && (
            <text className="viz-caplabel" x={cx(capI)} y={sy(bars[capI].value) - 7} textAnchor={edge ? 'end' : 'middle'} dx={edge ? bw / 2 : 0}>
              {fmtTick(bars[capI].value)}
            </text>
          )}
        </svg>
      )}
      {a && width > 0 && (
        <Tip x={cx(active!)} width={width} top={6}>
          <b>{a.text}</b>
          <span>
            <i className="viz-key" />
            {a.detail}
          </span>
        </Tip>
      )}
    </div>
  );
}

/** La tabla con los mismos datos (para leerlos sin ratón o con lector de pantalla). */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="viz-data">
      <summary>Ver los datos</summary>
      <div className="viz-data__scroll">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
