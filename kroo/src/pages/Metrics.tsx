// «Métricas»: importas el archivo que exportan TikTok Studio, YouTube Studio o Meta Business Suite
// y KROO te enseña lo que funciona: lo más visto, qué día y a qué hora publicar y cómo va cada red.
import { ArrowUpRight, FileSpreadsheet, Mic, Upload, UploadCloud, X } from 'lucide-react';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import type { Page } from '../App';
import { ask } from '../assistant';
import { PageHead } from '../components/Brand';
import { WhatWorksCard } from '../components/WhatWorks';
import { BarChart, DataTable } from '../components/Chart';
import { kroopyOn, useKroopy } from '../kroopy';
import { allPosts, DOW, DOW_SHORT, engagement, insights, interactions, platformList, platformName, saveMetrics, SLOTS, type Post } from '../metrics';
import { FIELD_LABEL, FIELDS, metricId, NETWORK_LABEL, readMetricsFile, toRows, type Field, type Parsed } from '../metrics-import';
import { useData } from '../store';
import { parseDay } from '../workouts';

const nf = new Intl.NumberFormat('es', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });
const big = (n: number) => (n >= 10000 ? compact.format(n) : nf.format(n));
const pctTxt = (n: number) => (n > 0 ? `${nf1.format(n)} %` : '—');
const shortDate = (k: string) => parseDay(k).toLocaleDateString('es', { day: 'numeric', month: 'short', year: k.slice(0, 4) === String(new Date().getFullYear()) ? undefined : '2-digit' }).replace('.', '');
const ACCEPT = '.csv,.tsv,.txt,.xlsx,.zip';

function Change({ now, prev, unit = '' }: { now: number; prev: number | undefined; unit?: string }) {
  if (prev === undefined) return null;
  if (prev === 0) return <>{now > 0 ? 'el periodo anterior: 0' : 'igual que el periodo anterior'}</>;
  const d = Math.round(((now - prev) / prev) * 100);
  return (
    <>
      <b className={d > 0 ? 'mt-up' : d < 0 ? 'mt-down' : ''}>{d > 0 ? `+${d}` : d} %</b> vs el periodo anterior ({big(prev)}
      {unit})
    </>
  );
}

function ImportPanel({ parsed, onCancel, onDone }: { parsed: Parsed; onCancel: () => void; onDone: (text: string, ok: boolean) => void }) {
  const plats = platformList();
  const [mapping, setMapping] = useState(parsed.mapping);
  const [platform, setPlatform] = useState(parsed.network ? 'auto' : '');
  const [dmy, setDmy] = useState(parsed.dmy);
  const [busy, setBusy] = useState(false);
  const p: Parsed = { ...parsed, mapping, dmy };
  const res = useMemo(() => toRows(p, platform || 'auto', plats.map((x) => x.id)), [mapping, platform, dmy]);
  const existing = useMemo(() => new Set(allPosts().map((x) => x.id)), []);
  const ready = res.rows.filter((r) => r.platformId);
  const fresh = ready.filter((r) => !existing.has(metricId(r))).length;
  const missing = [
    mapping.date === undefined && 'la fecha',
    mapping.title === undefined && mapping.externalId === undefined && 'el título',
    mapping.views === undefined && mapping.likes === undefined && mapping.reach === undefined && 'las visualizaciones',
  ].filter(Boolean) as string[];
  const numericDates = mapping.date !== undefined && parsed.table.rows.some((r) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(String(r[mapping.date!] ?? '').trim()));
  const needPlatform = !platform || res.needsPlatform;
  const auto =
    parsed.network === 'instagram' ? 'Reels o Historias según el tipo' : parsed.network === 'youtube' ? 'Shorts o vídeos según la duración' : parsed.network === 'tiktok' ? 'TikTok' : '';

  const save = async () => {
    if (!ready.length || busy) return;
    setBusy(true);
    const r = await saveMetrics(ready);
    setBusy(false);
    if (!r.ok) return onDone(r.error ?? 'No se pudo guardar.', false);
    const n = r.created + r.updated;
    const parts = [`Importadas ${n} ${n === 1 ? 'publicación' : 'publicaciones'}: ${r.created} ${r.created === 1 ? 'nueva' : 'nuevas'} y ${r.updated} ${r.updated === 1 ? 'actualizada' : 'actualizadas'}`];
    if (r.linked) parts.push(`${r.linked} ${r.linked === 1 ? 'enlazada' : 'enlazadas'} con su proyecto de KROOPY`);
    onDone(`${parts.join('. ')}.${r.where === 'kroopy' ? ' Ya están en las Analíticas de KROOPY.' : ''}`, true);
  };

  return (
    <section className="card mt-import" aria-label="Importar métricas">
      <div className="mt-import__head">
        <span className="mt-import__icon" aria-hidden>
          <FileSpreadsheet size={18} />
        </span>
        <div className="mt-import__file">
          <b title={parsed.file}>{parsed.file}</b>
          <span className="muted small">
            {parsed.network ? `Parece una exportación de ${NETWORK_LABEL[parsed.network]}` : 'No reconozco de qué red es: elige la plataforma'} · {parsed.table.rows.length}{' '}
            {parsed.table.rows.length === 1 ? 'fila' : 'filas'}
          </span>
        </div>
        <button className="btn btn--icon btn--ghost" onClick={onCancel} aria-label="Cancelar la importación">
          <X size={16} />
        </button>
      </div>

      <div className="mt-import__opts">
        <label className="field">
          <span>Plataforma</span>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
            {!parsed.network && <option value="">Elige…</option>}
            {parsed.network && <option value="auto">Automático ({auto})</option>}
            {plats.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {numericDates && (
          <label className="field">
            <span>Las fechas como 03/04 son</span>
            <select value={dmy ? 'dmy' : 'mdy'} onChange={(e) => setDmy(e.target.value === 'dmy')}>
              <option value="dmy">día/mes (3 de abril)</option>
              <option value="mdy">mes/día (4 de marzo)</option>
            </select>
          </label>
        )}
      </div>

      <details className="mt-map" open={missing.length > 0}>
        <summary>
          Columnas: {Object.keys(mapping).length} reconocidas{missing.length ? ` · falta ${missing.join(', ')}` : ''}
        </summary>
        <div className="mt-map__grid">
          {FIELDS.map((f: Field) => (
            <label key={f} className="field">
              <span>{FIELD_LABEL[f]}</span>
              <select
                value={mapping[f] === undefined ? '' : String(mapping[f])}
                onChange={(e) => {
                  const v = e.target.value;
                  setMapping((m) => {
                    const next = { ...m };
                    if (v === '') delete next[f];
                    else next[f] = Number(v);
                    return next;
                  });
                }}
              >
                <option value="">—</option>
                {parsed.table.head.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Columna ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </details>

      {ready.length > 0 && (
        <div className="mt-preview">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Publicación</th>
                <th>Plataforma</th>
                <th className="num">Visualiz.</th>
                <th className="num">Me gusta</th>
                <th className="num">Coment.</th>
              </tr>
            </thead>
            <tbody>
              {ready.slice(0, 5).map((r, i) => (
                <tr key={i}>
                  <td>
                    {shortDate(r.publishedDate)}
                    {r.publishedTime ? ` · ${r.publishedTime}` : ''}
                  </td>
                  <td className="mt-preview__title" title={r.title}>
                    {r.title}
                  </td>
                  <td>{platformName(r.platformId)}</td>
                  <td className="num">{big(r.views)}</td>
                  <td className="num">{big(r.likes)}</td>
                  <td className="num">{big(r.comments)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {res.moved.length > 0 && (
        <p className="muted small mt-import__sum">
          {res.moved
            .map((m) => `En tu KROOPY no está «${platformName(m.from)}»: ${m.n === 1 ? 'esa publicación irá' : `esas ${m.n} publicaciones irán`} a «${platformName(m.to)}»`)
            .join('. ')}
          . Si prefieres separarlas, añade la plataforma en los ajustes de KROOPY y vuelve a importar.
        </p>
      )}
      <p className="muted small mt-import__sum" role="status">
        {ready.length} {ready.length === 1 ? 'publicación' : 'publicaciones'} · {fresh} {fresh === 1 ? 'nueva' : 'nuevas'} · {ready.length - fresh} ya estaban (se actualizan sus números)
        {res.skipped ? ` · ${res.skipped} ${res.skipped === 1 ? 'fila ignorada' : 'filas ignoradas'} (totales o sin fecha)` : ''}.{' '}
        {kroopyOn() ? 'Se guardan en las Analíticas de KROOPY.' : 'Se guardan en este PC; conecta KROOPY para tenerlas también allí.'}
      </p>
      <div className="mt-import__actions">
        <button className="btn btn--ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button className="btn btn--lime" onClick={() => void save()} disabled={busy || !ready.length || missing.length > 0 || needPlatform}>
          {busy ? 'Guardando…' : needPlatform ? 'Elige la plataforma' : `Importar ${ready.length} ${ready.length === 1 ? 'publicación' : 'publicaciones'}`}
        </button>
      </div>
    </section>
  );
}

function HowTo({ pick }: { pick: () => void }) {
  return (
    <section className="card mt-empty">
      <span className="mt-empty__icon" aria-hidden>
        <UploadCloud size={26} />
      </span>
      <h2>Importa tus métricas</h2>
      <p className="muted">
        Descarga los datos de tus vídeos y suéltalos aquí (CSV, Excel o el .zip de YouTube). KROO reconoce las columnas solo y te dice qué vídeos funcionan, qué día y a qué hora
        publicar y cómo va cada red.
      </p>
      <ol className="mt-steps">
        <li>
          <b>TikTok</b>: TikTok Studio en el ordenador → Analíticas → Contenido → descargar o exportar los datos.
        </li>
        <li>
          <b>YouTube</b>: YouTube Studio → Analytics → Modo avanzado → «Exportar vista actual» → CSV.
        </li>
        <li>
          <b>Instagram</b>: Meta Business Suite → Estadísticas → Contenido → Exportar datos (CSV).
        </li>
      </ol>
      <p className="muted small">Los menús cambian de vez en cuando: busca el botón de exportar o descargar. Si importas el mismo archivo otra vez, se actualizan los números sin duplicar.</p>
      <button className="btn btn--lime" onClick={pick}>
        <Upload size={16} /> Elegir archivo
      </button>
    </section>
  );
}

export default function Metrics({ go }: { go: (p: Page) => void }) {
  const data = useData();
  const { snap } = useKroopy();
  const [days, setDays] = useState<number | null>(30);
  const [platform, setPlatform] = useState('');
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const posts = useMemo(() => allPosts(), [data.metrics, snap]);
  const r = useMemo(() => insights(posts, days, platform || null), [posts, days, platform]);
  const used = useMemo(() => [...new Set(posts.map((p) => p.platformId))], [posts]);

  const open = async (f: File | undefined | null) => {
    if (!f) return;
    setMsg(null);
    setParsed(null);
    try {
      setParsed(await readMetricsFile(f));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };
  const pick = () => input.current?.click();
  const drag = (e: DragEvent, on: boolean) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    setDragging(on);
  };

  const hasPrev = !!r.prev && r.prev.posts > 0;
  const periodo = days ? `en los últimos ${days} días` : 'desde el principio';
  const bestDay = r.bestDay ? DOW[r.bestDay.i].toLowerCase() : null;
  const bestSlot = r.bestSlot ? SLOTS[r.bestSlot.i] : null;

  return (
    <div className="page mt" onDragOver={(e) => drag(e, true)} onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)} onDrop={(e) => {
      drag(e, false);
      void open(e.dataTransfer?.files?.[0]);
    }}>
      <PageHead
        title="Métricas"
        sub="Lo que funciona en tus redes, con los datos que exportas de TikTok, YouTube e Instagram."
        right={
          <div className="mt-head-actions">
            {posts.length > 0 && (
              <button
                className="btn btn--soft"
                onClick={() => {
                  go('kroo');
                  void ask(`Coméntame mis métricas de redes ${periodo}${platform ? ` en ${platformName(platform)}` : ''}: qué ha funcionado, qué día y hora me conviene publicar y una idea para el próximo vídeo.`, { voice: true });
                }}
              >
                <Mic size={15} /> Coméntamelas, KROO
              </button>
            )}
            <button className="btn btn--lime" onClick={pick}>
              <Upload size={15} /> Importar archivo
            </button>
          </div>
        }
      />
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          void open(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {dragging && (
        <div className="mt-drop" aria-hidden>
          <UploadCloud size={30} />
          <b>Suelta el archivo para importarlo</b>
        </div>
      )}
      {msg && (
        <div className={`wk-msg ${msg.ok ? '' : 'wk-msg--err'}`} role="status">
          <p>{msg.text}</p>
        </div>
      )}
      {parsed && (
        <ImportPanel
          key={parsed.file + parsed.table.rows.length}
          parsed={parsed}
          onCancel={() => setParsed(null)}
          onDone={(text, ok) => {
            setMsg({ ok, text });
            if (ok) setParsed(null);
          }}
        />
      )}

      {posts.length === 0 ? (
        !parsed && <HowTo pick={pick} />
      ) : (
        <>
          <div className="mt-bar">
            <div className="seg" role="group" aria-label="Periodo">
              {([30, 90, null] as const).map((d) => (
                <button key={String(d)} className={days === d ? 'is-active' : ''} onClick={() => setDays(d)}>
                  {d ? `${d} días` : 'Todo'}
                </button>
              ))}
            </div>
            <select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Plataforma">
              <option value="">Todas las plataformas</option>
              {used.map((id) => (
                <option key={id} value={id}>
                  {platformName(id)}
                </option>
              ))}
            </select>
            <span className="muted small">{posts.length} publicaciones importadas</span>
          </div>

          <section className="stats stats--4 mt-stats">
            <div className="stat">
              <span className="stat__value">{nf.format(r.now.posts)}</span>
              <span className="stat__label">{r.now.posts === 1 ? 'publicación' : 'publicaciones'}</span>
              <span className="stat__sub">{hasPrev ? `el periodo anterior: ${r.prev!.posts}` : days ? `en los últimos ${days} días` : 'desde el principio'}</span>
            </div>
            <div className="stat">
              <span className="stat__value">{big(r.now.views)}</span>
              <span className="stat__label">visualizaciones</span>
              <span className="stat__sub">{hasPrev ? <Change now={r.now.views} prev={r.prev!.views} /> : `típico: ${big(Math.round(r.now.medianViews))} por publicación`}</span>
            </div>
            <div className="stat">
              <span className="stat__value">{pctTxt(r.now.engagement)}</span>
              <span className="stat__label">engagement</span>
              <span className="stat__sub">me gusta, comentarios, compartidos y guardados</span>
            </div>
            <div className="stat">
              <span className="stat__value">{r.now.followers > 0 ? `+${big(r.now.followers)}` : '0'}</span>
              <span className="stat__label">seguidores ganados</span>
              <span className="stat__sub">{hasPrev ? <Change now={r.now.followers} prev={r.prev!.followers} /> : 'con estas publicaciones'}</span>
            </div>
          </section>

          <WhatWorksCard days={days} platform={platform} posts={posts.length} />

          <div className="wk-charts">
            <section className="card wk-chart">
              <div className="card__head">
                <div>
                  <h2>Visualizaciones por semana</h2>
                  <p className="muted small">De lo que publicaste cada semana (lo que llevan acumulado esos vídeos)</p>
                </div>
              </div>
              <BarChart
                label="Visualizaciones de lo publicado cada semana, últimas 12 semanas"
                bars={r.weekly.map((w, i) => ({
                  key: w.week,
                  tick: i === r.weekly.length - 1 ? 'Esta' : shortDate(w.week),
                  value: w.views,
                  text: `${big(w.views)} visualizaciones`,
                  detail: `${i === r.weekly.length - 1 ? 'Esta semana' : `Semana del ${shortDate(w.week)}`} · ${w.posts} ${w.posts === 1 ? 'publicación' : 'publicaciones'}`,
                }))}
              />
              <DataTable head={['Semana', 'Publicaciones', 'Visualizaciones']} rows={[...r.weekly].reverse().map((w, i) => [i === 0 ? 'Esta semana' : shortDate(w.week), w.posts, nf.format(w.views)])} />
            </section>

            <section className="card">
              <div className="card__head">
                <div>
                  <h2>Lo más visto</h2>
                  <p className="muted small">{days ? `Publicado en los últimos ${days} días` : 'De todo lo importado'}</p>
                </div>
              </div>
              {r.top.length === 0 ? (
                <p className="muted small">Nada publicado {periodo}{platform ? ` en ${platformName(platform)}` : ''}.</p>
              ) : (
                <ol className="mt-top">
                  {r.top.map((p: Post, i) => (
                    <li key={p.id}>
                      <span className="mt-top__n">{i + 1}</span>
                      <div className="mt-top__body">
                        <span className="mt-top__title" title={p.title}>
                          {p.title}
                        </span>
                        <span className="muted small">
                          {platformName(p.platformId)} · {shortDate(p.publishedDate)}
                          {interactions(p) > 0 ? ` · ${pctTxt(engagement(p))} engagement` : ''}
                        </span>
                      </div>
                      <b className="mt-top__views">{big(p.views)}</b>
                      {p.url && (
                        <button className="btn btn--icon btn--ghost" onClick={() => void window.kroo?.openUrl(p.url!)} aria-label={`Abrir «${p.title}»`}>
                          <ArrowUpRight size={15} />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="card wk-chart">
              <div className="card__head">
                <div>
                  <h2>Cuándo publicar</h2>
                  <p className="muted small">Visualizaciones típicas (mediana) según el día{r.timed >= 6 ? ' y la hora' : ''} en que publicaste</p>
                </div>
              </div>
              <p className="mt-insight">
                {bestDay && r.bestDay
                  ? `Lo que publicas el ${bestDay} suele tener ${nf1.format(r.bestDay.ratio)} veces más visualizaciones que tu mediana (${r.bestDay.n} publicaciones).`
                  : r.now.posts < 6
                    ? 'Con 6 publicaciones o más en este periodo te digo qué día te funciona mejor.'
                    : 'Ningún día destaca claramente: tus vídeos rinden parecido publiques cuando publiques.'}
                {bestSlot && r.bestSlot ? ` Por hora, la ${bestSlot.label.toLowerCase()} (${bestSlot.range}) va ${nf1.format(r.bestSlot.ratio)} veces mejor.` : ''}
              </p>
              <BarChart
                label="Visualizaciones típicas según el día de publicación"
                height={130}
                cap={r.bestDay?.i ?? -1}
                bars={r.byDay.map((d) => ({
                  key: String(d.i),
                  tick: DOW_SHORT[d.i],
                  value: Math.round(d.median),
                  text: d.n ? `${big(Math.round(d.median))} visualizaciones típicas` : 'Sin publicaciones',
                  detail: `${DOW[d.i]} · ${d.n} ${d.n === 1 ? 'publicación' : 'publicaciones'}`,
                }))}
              />
              {r.timed >= 6 && (
                <BarChart
                  label="Visualizaciones típicas según la franja horaria de publicación"
                  height={110}
                  cap={r.bestSlot?.i ?? -1}
                  bars={r.bySlot.map((s) => ({
                    key: SLOTS[s.i].id,
                    tick: SLOTS[s.i].label,
                    value: Math.round(s.median),
                    text: s.n ? `${big(Math.round(s.median))} visualizaciones típicas` : 'Sin publicaciones',
                    detail: `${SLOTS[s.i].range} · ${s.n} ${s.n === 1 ? 'publicación' : 'publicaciones'}`,
                  }))}
                />
              )}
              <DataTable head={['Día', 'Publicaciones', 'Visualizaciones típicas']} rows={r.byDay.map((d) => [DOW[d.i], d.n, nf.format(Math.round(d.median))])} />
            </section>

            <section className="card">
              <div className="card__head">
                <div>
                  <h2>Por plataforma</h2>
                  <p className="muted small">{days ? `Últimos ${days} días` : 'Todo lo importado'}</p>
                </div>
              </div>
              {r.byPlatform.length === 0 ? (
                <p className="muted small">Nada publicado {periodo}.</p>
              ) : (
                <div className="mt-plat">
                  <table>
                    <thead>
                      <tr>
                        <th>Plataforma</th>
                        <th className="num">Public.</th>
                        <th className="num">Visualiz.</th>
                        <th className="num">Típicas</th>
                        <th className="num">Engag.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.byPlatform.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <span className="mt-dot" style={{ background: platformList().find((x) => x.id === p.id)?.color ?? 'var(--text-3)' }} aria-hidden />
                            {platformName(p.id)}
                          </td>
                          <td className="num">{p.posts}</td>
                          <td className="num">{big(p.views)}</td>
                          <td className="num">{big(Math.round(p.medianViews))}</td>
                          <td className="num">{pctTxt(p.engagement)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <details className="card mt-all">
            <summary>
              <h2>Todas las publicaciones</h2>
              <span className="muted small">{r.posts.length} {periodo}</span>
            </summary>
            <div className="mt-table">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Publicación</th>
                    <th>Plataforma</th>
                    <th className="num">Visualizaciones</th>
                    <th className="num">Me gusta</th>
                    <th className="num">Comentarios</th>
                    <th className="num">Compartidos</th>
                    <th className="num">Guardados</th>
                    <th className="num">Engagement</th>
                  </tr>
                </thead>
                <tbody>
                  {[...r.posts]
                    .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
                    .slice(0, 500)
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{shortDate(p.publishedDate)}</td>
                        <td className="mt-table__title" title={p.title}>
                          {p.title}
                        </td>
                        <td>{platformName(p.platformId)}</td>
                        <td className="num">{nf.format(p.views)}</td>
                        <td className="num">{nf.format(p.likes)}</td>
                        <td className="num">{nf.format(p.comments)}</td>
                        <td className="num">{nf.format(p.shares)}</td>
                        <td className="num">{nf.format(p.saves)}</td>
                        <td className="num">{pctTxt(engagement(p))}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
