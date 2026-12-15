// «Qué te funciona» y «Planificar publicaciones» (página Métricas): lo mismo que KROOPY enseña en Analíticas,
// con tus números y los huecos para publicar en tus mejores días, cada uno con su enlace de Google Calendar.
import { CalendarCheck, CalendarPlus, ExternalLink, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { currentWhatWorks, groupText, planPublications, type PlannedSlot } from '../content';
import { kroopyOn, useKroopy } from '../kroopy';
import type { WWGroup } from '../whatWorks';

const nf = new Intl.NumberFormat('es', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Item({ g, weak }: { g: WWGroup; weak?: boolean }) {
  const t = groupText(g);
  return (
    <li className={`ww__item${weak ? ' ww__item--weak' : ''}`}>
      <span className="ww__icon" aria-hidden>
        {weak ? <TrendingDown size={15} /> : <TrendingUp size={15} />}
      </span>
      <span className="ww__text">
        <span className="ww__kind">{t.kind}</span>
        <b className="ww__name">{t.name}</b>
      </span>
      <span className="ww__x">{nf1.format(g.ratio)}×</span>
      <span className="ww__n muted small">{g.n === 1 ? '1 publicación' : `${g.n} publicaciones`}</span>
    </li>
  );
}

interface Plan {
  why: string;
  slots: PlannedSlot[];
  assigned: string[];
  withoutDate: number;
}

export function WhatWorksCard({ days, platform, posts }: { days: number | null; platform: string; posts: number }) {
  const { snap } = useKroopy();
  const ww = useMemo(() => currentWhatWorks(days ?? 3650, platform || null), [days, platform, posts, snap]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState<'' | 'plan' | 'assign'>('');
  const undated = (snap?.projects ?? []).filter((p) => p.stage !== 'published' && !p.publishDate).length;
  const canAssign = kroopyOn() && undated > 0;

  const run = async (assign: boolean) => {
    if (busy) return;
    setBusy(assign ? 'assign' : 'plan');
    try {
      const r = await planPublications({ assign, count: assign ? undefined : 3 });
      setPlan({ why: r.why, slots: r.full, assigned: r.assigned, withoutDate: r.withoutDate });
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="card ww" aria-labelledby="ww-title">
      <div className="card__head">
        <div>
          <h2 id="ww-title">Qué te funciona</h2>
          <p className="muted small">
            {ww.enough
              ? `Comparado con lo típico en ti: ${nf.format(Math.round(ww.median))} visualizaciones por publicación (${ww.posts} publicaciones)`
              : 'Lo que rinde por encima de lo normal en ti: día, hora, formato, tema y red'}
          </p>
        </div>
      </div>

      {!ww.enough ? (
        <p className="mt-insight">Con 6 publicaciones o más en este periodo te digo qué te funciona{ww.posts ? ` (ahora hay ${ww.posts})` : ''}. Prueba con un periodo más largo.</p>
      ) : ww.good.length === 0 && !ww.weak ? (
        <p className="mt-insight">Nada destaca claramente: tus publicaciones rinden parecido sea cual sea el día, la hora o el formato.</p>
      ) : (
        <ul className="ww__list">
          {ww.good.map((g) => (
            <Item key={`${g.kind}-${g.key}`} g={g} />
          ))}
          {ww.weak && <Item g={ww.weak} weak />}
        </ul>
      )}

      <div className="ww__plan">
        <div className="ww__plan-head">
          <span className="ww__plan-title">
            <Sparkles size={15} aria-hidden /> Planificar publicaciones
          </span>
          <span className="muted small">Tus próximos huecos según tus mejores días y horas (últimos 90 días)</span>
        </div>
        <div className="ww__actions">
          <button className="btn btn--soft" onClick={() => void run(false)} disabled={!!busy}>
            <CalendarPlus size={15} /> {busy === 'plan' ? 'Buscando…' : plan ? 'Volver a calcular' : 'Sugerir 3 huecos'}
          </button>
          {canAssign && (
            <button className="btn btn--lime" onClick={() => void run(true)} disabled={!!busy}>
              <CalendarCheck size={15} /> {busy === 'assign' ? 'Poniendo fechas…' : `Poner fecha a ${undated === 1 ? 'mi vídeo sin fecha' : `mis ${Math.min(undated, 7)} vídeos sin fecha`}`}
            </button>
          )}
        </div>

        {plan && (
          <div className="ww__result" aria-live="polite">
            <p className="mt-insight">{plan.why}</p>
            {plan.assigned.length > 0 && (
              <p className="ww__done">
                Fechas puestas en KROOPY a {plan.assigned.length === 1 ? '1 vídeo' : `${plan.assigned.length} vídeos`}
                {plan.withoutDate > 0 ? ` (quedan ${plan.withoutDate} sin fecha)` : ''}.
              </p>
            )}
            <ol className="ww__slots">
              {plan.slots.map((s) => (
                <li key={`${s.date}-${s.time}`} className="ww__slot">
                  <span className="ww__when">
                    <b>{upFirst(s.label)}</b>
                    {s.best && <span className="ww__best">tu mejor día</span>}
                  </span>
                  <span className="ww__what muted small">{s.project ? s.project.title : 'Publicar un vídeo'}</span>
                  <button className="btn btn--ghost btn--sm" onClick={() => void window.kroo?.openUrl(s.calendarUrl)} aria-label={`Añadir a Google Calendar: ${s.label}`}>
                    <ExternalLink size={14} /> Google Calendar
                  </button>
                </li>
              ))}
            </ol>
            <p className="muted small">Google Calendar se abre con el evento relleno: solo tienes que pulsar «Guardar».</p>
          </div>
        )}
      </div>
    </section>
  );
}
