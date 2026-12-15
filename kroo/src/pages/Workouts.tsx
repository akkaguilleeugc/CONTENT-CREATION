// Entrenos: apunta ejercicios, series y kilos, y mira cómo progresas (peso, 1RM estimado y volumen por semana).
import { Copy, Dumbbell, Minus, Plus, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHead } from '../components/Brand';
import { BarChart, DataTable, LineChart } from '../components/Chart';
import { CountUp } from '../components/CountUp';
import { Icon } from '../components/Icon';
import { kroopyOn, useKroopy } from '../kroopy';
import { react } from '../mood';
import { addDays, dayKey, getData, useData, type WorkoutSet } from '../store';
import {
  COMMON,
  dayLabel,
  entryText,
  exercises,
  fmtBigKg,
  fmtKg,
  fmtSet,
  history,
  logWorkout,
  norm,
  parseDay,
  records,
  removeEntry,
  weekly,
  type LogResult,
} from '../workouts';

type Metric = 'kg' | 'e1rm' | 'reps';

const shortDate = (day: string) => parseDay(day).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');

const GYM_MSG: Record<LogResult['gym'], string> = {
  kroopy: 'Gym marcado en KROOPY.',
  local: 'Gym marcado en tus hábitos.',
  already: 'El gym de ese día ya estaba marcado.',
  none: '',
  off: '',
};

function LogForm({ onSaved }: { onSaved: (r: LogResult) => void }) {
  const today = dayKey();
  const [exercise, setExercise] = useState('');
  const [day, setDay] = useState(today);
  const [sets, setSets] = useState<WorkoutSet[]>([{ reps: 8, kg: 0 }]);
  const [busy, setBusy] = useState(false);
  const known = exercises();
  const suggestions = [...known.map((x) => x.name), ...COMMON.filter((c) => !known.some((k) => k.name.toLowerCase() === c.toLowerCase()))];

  // Al elegir un ejercicio que ya has hecho, se rellenan las series de la última vez.
  const pick = (name: string) => {
    setExercise(name);
    const w = lastSets(name);
    if (w.length) setSets(w);
  };

  const setAt = (i: number, patch: Partial<WorkoutSet>) => setSets((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const num = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')));

  const save = async () => {
    if (!exercise.trim() || busy) return;
    setBusy(true);
    const r = await logWorkout([{ exercise, sets }], { day });
    setBusy(false);
    onSaved(r);
    if (r.ok) {
      setExercise('');
      setSets([{ reps: sets[0]?.reps || 8, kg: 0 }]);
      react(r.records.length ? 'celebrate' : 'happy');
    }
  };

  return (
    <form
      className="card wk-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="card__head">
        <h2>Apuntar entreno</h2>
        <label className="wk-day">
          <span className="sr-only">Día</span>
          <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value || today)} />
        </label>
      </div>
      <div className="wk-ex">
        <Dumbbell size={16} aria-hidden />
        <input
          list="kroo-exercises"
          value={exercise}
          placeholder="Ejercicio (p. ej. Press banca)"
          aria-label="Ejercicio"
          maxLength={60}
          onChange={(e) => {
            const v = e.target.value;
            if (suggestions.includes(v)) pick(v);
            else setExercise(v);
          }}
        />
        <datalist id="kroo-exercises">
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      <ol className="wk-sets">
        {sets.map((s, i) => (
          <li key={i} className="wk-set">
            <span className="wk-set__n">Serie {i + 1}</span>
            <label className="wk-num">
              <input type="number" inputMode="numeric" min={1} max={100} value={s.reps || ''} onChange={(e) => setAt(i, { reps: Math.round(num(e.target.value)) })} aria-label={`Repeticiones de la serie ${i + 1}`} />
              <span>reps</span>
            </label>
            <span className="wk-x" aria-hidden>
              ×
            </span>
            <label className="wk-num">
              <input type="number" inputMode="decimal" min={0} max={600} step={0.25} value={s.kg || ''} placeholder="0" onChange={(e) => setAt(i, { kg: num(e.target.value) })} aria-label={`Kilos de la serie ${i + 1}`} />
              <span>kg</span>
            </label>
            <button type="button" className="btn btn--icon btn--ghost" aria-label={`Quitar la serie ${i + 1}`} disabled={sets.length < 2} onClick={() => setSets((x) => x.filter((_, j) => j !== i))}>
              <Minus size={15} />
            </button>
          </li>
        ))}
      </ol>
      <div className="wk-actions">
        <button type="button" className="btn btn--soft" disabled={sets.length >= 20} onClick={() => setSets((x) => [...x, { ...x[x.length - 1] }])}>
          <Plus size={15} /> Otra serie igual
        </button>
        <span className="isle__fill" />
        <button className="btn btn--lime" type="submit" disabled={!exercise.trim() || busy || !sets.some((s) => s.reps > 0)}>
          <Icon name="check" /> Guardar
        </button>
      </div>
      <p className="muted small wk-hint">Con tu peso (dominadas, fondos…) deja los kilos vacíos. O díselo a KROO: «apunta press banca, 3 series de 8 con 80 kilos».</p>
    </form>
  );
}

/** Las series de la última vez que hiciste ese ejercicio. */
function lastSets(name: string): WorkoutSet[] {
  const n = norm(name);
  const ws = [...getData().workouts].sort((a, b) => (a.day < b.day ? 1 : -1));
  for (const w of ws) {
    const sets = w.entries.filter((e) => norm(e.exercise) === n).flatMap((e) => e.sets);
    if (sets.length) return sets.map((s) => ({ ...s }));
  }
  return [];
}

function Progress({ list }: { list: ReturnType<typeof exercises> }) {
  const [chosen, setChosen] = useState(list[0]?.name ?? '');
  const ex = list.find((x) => x.name === chosen) ?? list[0];
  const [metricRaw, setMetric] = useState<Metric>('kg');
  const h = useMemo(() => (ex ? history(ex.name) : []), [ex, list]);
  if (!ex) return null;
  const metric: Metric = ex.bodyweight ? 'reps' : metricRaw === 'reps' ? 'kg' : metricRaw;
  const val = (p: (typeof h)[number]) => (metric === 'reps' ? p.maxReps : metric === 'e1rm' ? p.e1rm : p.maxKg);
  const unit = metric === 'reps' ? 'reps' : 'kg';
  const first = h[0];
  const last = h[h.length - 1];
  const delta = h.length > 1 ? val(last) - val(first) : 0;
  const pct = h.length > 1 && val(first) > 0 ? Math.round((delta / val(first)) * 100) : 0;
  const weeks = h.length > 1 ? Math.max(1, Math.round((parseDay(last.day).getTime() - parseDay(first.day).getTime()) / (7 * 86400000))) : 0;
  const metricName = metric === 'reps' ? 'Repeticiones máximas' : metric === 'e1rm' ? '1RM estimado' : 'Peso máximo';

  return (
    <section className="card wk-chart">
      <div className="card__head wk-chart__head">
        <div>
          <h2>Progreso</h2>
          <p className="muted small">
            {metricName} por día en {ex.name.toLowerCase()}
          </p>
        </div>
        <div className="wk-controls">
          <select value={ex.name} onChange={(e) => setChosen(e.target.value)} aria-label="Ejercicio">
            {list.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name}
              </option>
            ))}
          </select>
          {!ex.bodyweight && (
            <div className="seg" role="group" aria-label="Medida">
              <button type="button" className={metric === 'kg' ? 'is-active' : ''} onClick={() => setMetric('kg')}>
                Peso máx.
              </button>
              <button type="button" className={metric === 'e1rm' ? 'is-active' : ''} onClick={() => setMetric('e1rm')} title="Lo que podrías levantar a una repetición, calculado con la fórmula de Epley">
                1RM est.
              </button>
            </div>
          )}
        </div>
      </div>
      {h.length > 1 && (
        <p className="wk-sum">
          <b className={delta > 0 ? 'is-up' : ''}>
            {delta > 0 ? '+' : ''}
            {unit === 'kg' ? fmtKg(delta) : `${delta} reps`}
          </b>{' '}
          <span className="muted">
            {pct ? `(${pct > 0 ? '+' : ''}${pct} %) ` : ''}en {weeks === 1 ? '1 semana' : `${weeks} semanas`} · {h.length} días
          </span>
        </p>
      )}
      <LineChart
        label={`${metricName} en ${ex.name}`}
        unit={unit}
        points={h.map((p) => ({
          x: parseDay(p.day).getTime(),
          y: val(p),
          tick: shortDate(p.day),
          value: unit === 'kg' ? fmtKg(val(p)) : `${val(p)} reps`,
          detail: `${shortDate(p.day)} · mejor serie ${fmtSet(p.best)} · ${p.sets} ${p.sets === 1 ? 'serie' : 'series'}`,
        }))}
      />
      {h.length === 1 && <p className="muted small wk-one">Apunta {ex.name.toLowerCase()} otro día y aquí verás la línea de tu progreso.</p>}
      <DataTable
        head={['Día', 'Mejor serie', 'Peso máx.', '1RM est.', 'Series', 'Volumen']}
        rows={[...h].reverse().map((p) => [shortDate(p.day), fmtSet(p.best), p.maxKg > 0 ? fmtKg(p.maxKg) : '—', p.e1rm > 0 ? fmtKg(p.e1rm) : '—', p.sets, p.volume > 0 ? fmtBigKg(p.volume) : '—'])}
      />
    </section>
  );
}

function Volume() {
  const rows = weekly(12);
  return (
    <section className="card wk-chart">
      <div className="card__head">
        <div>
          <h2>Volumen por semana</h2>
          <p className="muted small">Kilos movidos (repeticiones × kilos), de lunes a domingo</p>
        </div>
      </div>
      <BarChart
        label="Kilos movidos por semana, últimas 12 semanas"
        bars={rows.map((r, i) => ({
          key: r.week,
          tick: i === rows.length - 1 ? 'Esta' : r.label,
          value: Math.round(r.kg),
          text: fmtBigKg(Math.round(r.kg)),
          detail: `${i === rows.length - 1 ? 'Esta semana' : `Semana del ${r.label}`} · ${r.sessions} ${r.sessions === 1 ? 'día' : 'días'} · ${r.sets} series`,
        }))}
      />
      <DataTable head={['Semana', 'Días', 'Series', 'Kilos movidos']} rows={[...rows].reverse().map((r, i) => [i === 0 ? 'Esta semana' : r.label, r.sessions, r.sets, fmtBigKg(Math.round(r.kg))])} />
    </section>
  );
}

export default function Workouts() {
  const data = useData();
  useKroopy();
  const today = dayKey();
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sub?: string } | null>(null);
  const list = useMemo(() => exercises(), [data.workouts]);
  const wk = useMemo(() => weekly(2), [data.workouts]);
  const monthStart = today.slice(0, 8) + '01';
  const thisMonth = data.workouts.filter((w) => w.day >= monthStart).length;
  const recent = useMemo(() => records(dayKey(addDays(new Date(), -30))), [data.workouts]);
  const hist = [...data.workouts].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.at - a.at)).slice(0, 12);
  const change = wk[0].kg > 0 ? Math.round(((wk[1].kg - wk[0].kg) / wk[0].kg) * 100) : null;

  const onSaved = (r: LogResult) => {
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? 'No se pudo guardar.' });
    const rec = r.records.map((x) => `${x.exercise}: ${x.text}`).join(' · ');
    setMsg({
      ok: true,
      text: r.records.length ? `¡Récord! ${rec}` : `Guardado ${dayLabel(r.day, today)}: ${r.saved.map((s) => `${s.exercise} ${s.text}`).join(' · ')}`,
      sub: GYM_MSG[r.gym] || (r.gym === 'none' && kroopyOn() ? 'No tienes un hábito de gym en KROOPY para marcarlo.' : undefined),
    });
  };

  return (
    <div className="page">
      <PageHead title="Entrenos" sub="Apunta tus series y kilos y mira cómo progresas. Al guardar, KROO marca el gym del día." />

      <div className="wk-top">
        <LogForm onSaved={onSaved} />
        <div className="wk-side">
          <section className="stats wk-stats">
            <div className="stat">
              <span className="stat__value">
                <CountUp value={thisMonth} />
              </span>
              <span className="stat__label">días este mes</span>
              <span className="stat__sub">{wk[1].sessions} esta semana</span>
            </div>
            <div className="stat">
              <span className="stat__value wk-big">{fmtBigKg(Math.round(wk[1].kg))}</span>
              <span className="stat__label">movidos esta semana</span>
              <span className="stat__sub">
                {wk[0].kg <= 0 ? 'la semana pasada: nada' : wk[1].kg <= 0 ? `la pasada: ${fmtBigKg(Math.round(wk[0].kg))}` : `${change! >= 0 ? '+' : ''}${change} % que la pasada`}
              </span>
            </div>
            <div className="stat">
              <span className="stat__value">
                <CountUp value={recent.length} />
              </span>
              <span className="stat__label">récords en 30 días</span>
              <span className="stat__sub">{recent[0] ? `último: ${recent[0].exercise.toLowerCase()}` : 'supera tu mejor serie'}</span>
            </div>
          </section>
          {msg && (
            <div className={`wk-msg ${msg.ok ? '' : 'wk-msg--err'}`} role="status">
              {msg.ok && msg.text.startsWith('¡Récord') ? <Trophy size={16} /> : <Icon name={msg.ok ? 'check' : 'x'} size={15} />}
              <div>
                <p>{msg.text}</p>
                {msg.sub && <p className="muted small">{msg.sub}</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {list.length ? (
        <div className="wk-charts">
          <Progress list={list} />
          <Volume />
        </div>
      ) : (
        <section className="card wk-empty">
          <Dumbbell size={22} />
          <div>
            <h3>Aquí verás tu progreso</h3>
            <p className="muted">Apunta tu primer entreno y KROO dibujará cómo suben tus kilos, tus récords y el volumen de cada semana.</p>
          </div>
        </section>
      )}

      {hist.length > 0 && (
        <section className="card">
          <div className="card__head">
            <h2>Historial</h2>
            <span className="muted small">{data.workouts.length} días apuntados</span>
          </div>
          <ul className="wk-hist">
            {hist.map((w) => (
              <li key={w.id}>
                <span className="wk-hist__day">
                  {dayLabel(w.day, today).replace(/^el /, '')}
                  <small>{shortDate(w.day)}</small>
                </span>
                <ul className="wk-hist__list">
                  {w.entries.map((e, i) => (
                    <li key={i}>
                      <b>{e.exercise}</b>
                      <span className="muted">{entryText(e)}</span>
                      <button
                        className="btn btn--icon btn--ghost wk-del"
                        aria-label={`Borrar ${e.exercise} de ${shortDate(w.day)}`}
                        title="Borrar"
                        onClick={() => confirm(`¿Borrar ${e.exercise} del ${shortDate(w.day)}?`) && removeEntry(w.id, i)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  className="btn btn--icon btn--ghost wk-copy"
                  title="Copiar este entreno al portapapeles"
                  aria-label={`Copiar el entreno de ${shortDate(w.day)}`}
                  onClick={() => void navigator.clipboard.writeText(`Entreno ${shortDate(w.day)}\n` + w.entries.map((e) => `• ${e.exercise}: ${entryText(e)}`).join('\n'))}
                >
                  <Copy size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
