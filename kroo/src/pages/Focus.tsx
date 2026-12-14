import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { Mascot } from '../components/Mascot';
import { fmt, focus, phaseLabel, useFocus, type Phase } from '../focus';
import { addDays, dayKey, useData } from '../store';

export default function Focus() {
  const f = useFocus();
  const data = useData();
  const progress = f.total > 0 ? 1 - f.remaining / f.total : 0;
  const R = 130;
  const C = 2 * Math.PI * R;

  const today = dayKey();
  const todays = data.sessions.filter((s) => s.day === today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));
  const perDay = days.map((d) => data.sessions.filter((s) => s.day === dayKey(d)).reduce((a, s) => a + s.minutes, 0));
  const max = Math.max(60, ...perDay);
  const total7 = perDay.reduce((a, b) => a + b, 0);

  const mascotState = f.running ? (f.phase === 'focus' ? 'working' : 'sleeping') : f.remaining < f.total ? 'waiting' : 'happy';

  return (
    <div className="page">
      <PageHead
        title="Enfoque"
        sub={<>
          Sesiones de {data.settings.focusMin} min con descansos de {data.settings.breakMin} min. Cada 4 sesiones, un descanso largo de {data.settings.longBreakMin} min.
        </>}
      />

      <div className="focus">
        <section className="card focus__timer">
          <div className="tabs tabs--center">
            {(['focus', 'break', 'long'] as Phase[]).map((p) => (
              <button key={p} className={`tab ${f.phase === p ? 'is-active' : ''}`} onClick={() => focus.setPhase(p)}>
                {phaseLabel[p]}
              </button>
            ))}
          </div>
          <div className="ring">
            <svg viewBox="0 0 300 300" className="ring__svg" aria-hidden>
              <circle cx="150" cy="150" r={R} className="ring__track" />
              <circle cx="150" cy="150" r={R} className={`ring__bar ring__bar--${f.phase}`} strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
            </svg>
            <div className="ring__center">
              <Mascot size={92} state={mascotState} />
              <div className="ring__time" aria-live="off">
                {fmt(f.remaining)}
              </div>
              <div className="ring__label">{phaseLabel[f.phase]}</div>
            </div>
          </div>
          <div className="focus__controls">
            <button className="btn btn--icon btn--ghost btn--round" onClick={() => focus.reset()} aria-label="Reiniciar" title="Reiniciar">
              <Icon name="reset" />
            </button>
            {f.running ? (
              <button className="btn btn--primary btn--xl" onClick={() => focus.pause()}>
                <Icon name="pause" /> Pausar
              </button>
            ) : (
              <button className="btn btn--primary btn--xl" onClick={() => focus.start()}>
                <Icon name="play" /> {f.remaining < f.total ? 'Continuar' : 'Empezar'}
              </button>
            )}
            <button className="btn btn--icon btn--ghost btn--round" onClick={() => focus.skip()} aria-label="Saltar fase" title="Saltar fase">
              <Icon name="skip" />
            </button>
          </div>
          <div className="dots" aria-label={`Sesión ${(f.cycle % 4) + 1} de 4`}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`dots__dot ${i < f.cycle % 4 ? 'is-on' : ''}`} />
            ))}
          </div>
        </section>

        <section className="card focus__stats">
          <h2>Tu semana</h2>
          <div className="kpis">
            <div>
              <span className="kpi__value">{todays.length}</span>
              <span className="kpi__label">sesiones hoy</span>
            </div>
            <div>
              <span className="kpi__value">{todays.reduce((a, s) => a + s.minutes, 0)}</span>
              <span className="kpi__label">min hoy</span>
            </div>
            <div>
              <span className="kpi__value">{Math.round((total7 / 60) * 10) / 10}</span>
              <span className="kpi__label">horas en 7 días</span>
            </div>
          </div>
          <div className="bars" role="img" aria-label="Minutos de enfoque de los últimos 7 días">
            {days.map((d, i) => (
              <div key={i} className="bars__col" title={`${perDay[i]} min`}>
                <span className="bars__val">{perDay[i] > 0 ? perDay[i] : ''}</span>
                <div className="bars__track">
                  <div className={`bars__bar ${dayKey(d) === today ? 'is-today' : ''}`} style={{ height: `${(perDay[i] / max) * 100}%` }} />
                </div>
                <span className="bars__day">{d.toLocaleDateString('es', { weekday: 'short' }).replace('.', '')}</span>
              </div>
            ))}
          </div>
          <p className="muted small">Consejo: deja el móvil lejos y elige una sola tarea antes de empezar.</p>
        </section>
      </div>
    </div>
  );
}
