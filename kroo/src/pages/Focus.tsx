import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { Mascot } from '../components/Mascot';
import { ACTIVITY_ES, fmt, focus, phaseLabel, useFocus, type Phase } from '../focus';
import { kroopyOn, useKroopy } from '../kroopy';
import { DEFAULT_DISTRACTIONS, DEFAULT_EXCEPT } from '../focusGuard';
import { actions, addDays, dayKey, useData, type Settings } from '../store';

/** Al terminar, la sesión suma tiempo a «minutos creando» de KROOPY (y al proyecto que elijas). */
function FocusKroopy() {
  const { snap } = useKroopy();
  const s = useData().settings;
  if (!snap || !kroopyOn()) return null;
  const projects = snap.projects.filter((p) => p.stage !== 'published');
  return (
    <div className="focus-kp">
      <div className="focus-kp__head">
        <span className="kicker">Contar en KROOPY</span>
        <span className="muted small">
          Hoy llevas <b>{snap.minutesToday}</b> min creando
        </span>
      </div>
      <div className="focus-kp__row">
        <label className="field field--inline">
          <span>Como</span>
          <select value={s.focusActivity} onChange={(e) => actions.setSettings({ focusActivity: e.target.value as Settings['focusActivity'] })}>
            {Object.entries(ACTIVITY_ES).map(([k, v]) => (
              <option key={k} value={k}>
                {v[0].toUpperCase() + v.slice(1)}
              </option>
            ))}
            <option value="off">No contar</option>
          </select>
        </label>
        <label className="field field--inline">
          <span>Proyecto</span>
          <select value={projects.some((p) => p.id === s.focusProject) ? s.focusProject : ''} disabled={s.focusActivity === 'off'} onChange={(e) => actions.setSettings({ focusProject: e.target.value })}>
            <option value="">Ninguno</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title.length > 60 ? p.title.slice(0, 58) + '…' : p.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">Cada sesión terminada (o cortada a partir de 5 min con «Saltar») se apunta sola.</p>
    </div>
  );
}

/** «Avisarme si me distraigo»: la lista de apps y webs que te sacan del enfoque (y las de trabajo que no cuentan). */
function FocusGuardBox() {
  const s = useData().settings;
  const on = s.focusGuard !== false;
  return (
    <div className="focus-kp fg-box">
      <label className="fg-box__toggle">
        <input type="checkbox" checked={on} onChange={(e) => actions.setSettings({ focusGuard: e.target.checked })} />
        <span>
          <b>Avisarme si me distraigo</b>
          <small className="muted">Si en plena sesión pasas más de 20 s en una de estas, la isla te pregunta si vuelves a lo tuyo.</small>
        </span>
      </label>
      {on && (
        <>
          <label className="field">
            <span>Me distraen</span>
            <input value={s.distractions ?? DEFAULT_DISTRACTIONS} onChange={(e) => actions.setSettings({ distractions: e.target.value })} placeholder={DEFAULT_DISTRACTIONS} spellCheck={false} />
          </label>
          <label className="field">
            <span>No cuentan (son trabajo)</span>
            <input value={s.distractionsExcept ?? DEFAULT_EXCEPT} onChange={(e) => actions.setSettings({ distractionsExcept: e.target.value })} placeholder={DEFAULT_EXCEPT} spellCheck={false} />
          </label>
          <p className="muted small">Separadas por comas; vale el nombre de la app o una palabra del título de la ventana. KROO solo mira qué ventana tienes delante durante el enfoque, en Windows: no lo guarda ni lo envía a ningún sitio.</p>
        </>
      )}
    </div>
  );
}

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
          <FocusKroopy />
          <FocusGuardBox />
        </section>
      </div>
    </div>
  );
}
