// «Tu día» en Inicio: un botón y KROO te propone el día desde ahora (agenda, tareas importantes, grabar/editar,
// gym y comida) en una línea de tiempo. Si te gusta: avisos al empezar cada bloque y, si quieres, en KROOPY.
import { BellRing, CalendarClock, RotateCw, X } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { applyPlan, clearPlan, hm, makePlan, useDayPlan, type Block } from '../dayplan';
import { kroopyOn, useKroopy } from '../kroopy';
import { dayKey } from '../store';

const KIND: Record<Block['kind'], string> = { event: 'Agenda', task: 'Trabajo', gym: 'Gym', meal: 'Pausa' };

const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

export function DayPlanCard() {
  const { plan, applied } = useDayPlan();
  useKroopy();
  const [busy, setBusy] = useState(false);
  const [toKroopy, setToKroopy] = useState(true);
  const [now, setNow] = useState(nowMin);
  useEffect(() => {
    const t = window.setInterval(() => setNow(nowMin()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const today = dayKey();
  const fresh = plan && plan.date === today ? plan : null;
  const mine = fresh?.blocks.filter((b) => !b.fixed && (b.kind === 'task' || b.kind === 'gym')) ?? [];

  const apply = async () => {
    setBusy(true);
    await applyPlan({ reminders: true, kroopy: toKroopy && kroopyOn() });
    setBusy(false);
  };

  return (
    <section className={`card dp ${fresh ? 'has-plan' : ''}`} aria-label="Tu día">
      <div className="card__head">
        <h2>Tu día</h2>
        {fresh ? (
          <div className="dp__head-act">
            <button className="btn btn--ghost btn--sm" onClick={() => makePlan()} title="Rehacer con la hora de ahora">
              <RotateCw size={15} /> Rehacer
            </button>
            <button className="btn btn--icon btn--ghost btn--sm" onClick={clearPlan} aria-label="Quitar el plan" title="Quitar el plan">
              <X size={16} />
            </button>
          </div>
        ) : null}
      </div>
      {!fresh ? (
        <div className="dp__empty">
          <p className="muted">Miro tu agenda, tus tareas importantes y el gym, y te propongo el día desde ahora, con huecos para respirar.</p>
          <button className="btn btn--primary dp__go" onClick={() => makePlan()}>
            <CalendarClock size={17} /> Organízame el día
          </button>
        </div>
      ) : (
        <>
          <p className="dp__note">{fresh.note}</p>
          {fresh.blocks.length ? (
            <ol className="dp__line">
              {fresh.blocks.map((b, i) => {
                const live = b.start <= now && now < b.end;
                const past = b.end <= now;
                return (
                  <li
                    key={`${b.start}-${b.title}`}
                    className={`dp__b dp__b--${b.kind} ${b.fixed ? 'is-fixed' : ''} ${live ? 'is-live' : ''} ${past ? 'is-past' : ''}`}
                    style={{ '--i': i } as CSSProperties}
                  >
                    <span className="dp__time">
                      {hm(b.start)}
                      <small>{hm(b.end)}</small>
                    </span>
                    <span className="dp__dot" aria-hidden />
                    <span className="dp__body">
                      <span className="dp__title" title={b.title}>
                        {b.title}
                      </span>
                      <span className="dp__meta">
                        {KIND[b.kind]}
                        {b.source === 'google' ? ' · Google Calendar' : b.source === 'kroopy' ? ' · KROOPY' : ''}
                        {b.why ? ` · ${b.why}` : ''}
                        {live ? ' · ahora' : ''}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="muted">Nada que colocar hoy.</p>
          )}
          {fresh.left.length > 0 && (
            <p className="dp__left small">
              <b>Para otro día:</b> {fresh.left.map((l) => l.title).join(' · ')}
            </p>
          )}
          {mine.length > 0 && (
            <div className="dp__foot">
              {applied ? (
                <p className="dp__done" role="status">
                  ✓ {applied.reminders ? `${applied.reminders} aviso${applied.reminders > 1 ? 's' : ''} puesto${applied.reminders > 1 ? 's' : ''}` : 'Sin avisos (ya pasó la hora)'}
                  {applied.events ? ` · ${applied.events} en tu calendario de KROOPY` : ''}
                  {applied.errors.length ? <span className="dp__err"> · {applied.errors[0]}</span> : null}
                </p>
              ) : (
                <>
                  {kroopyOn() && (
                    <label className="dp__check">
                      <input type="checkbox" checked={toKroopy} onChange={(e) => setToKroopy(e.target.checked)} />
                      Apuntarlo también en KROOPY
                    </label>
                  )}
                  <button className="btn btn--primary" onClick={() => void apply()} disabled={busy}>
                    <BellRing size={16} /> {busy ? 'Poniendo…' : 'Ponerme avisos'}
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
