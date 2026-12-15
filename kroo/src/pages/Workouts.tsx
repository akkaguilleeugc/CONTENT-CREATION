// Entrenos: apunta series con el objetivo de hoy (doble progresión, como en KROOPY), descansa con cuenta atrás
// en la isla, mira cómo progresas y lleva tu peso, agua y sueño. Con KROOPY conectado es lo mismo que la página
// Gym del móvil.
import { Cloud, Copy, Dumbbell, HardDrive, Minus, Moon, Pause, Plus, Scale, Target as TargetIcon, Timer, Trash2, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHead } from '../components/Brand';
import { BarChart, DataTable, LineChart } from '../components/Chart';
import { CountUp } from '../components/CountUp';
import { Icon } from '../components/Icon';
import { fmt } from '../focus';
import { averageOf, bodySeries, doneSets, measureOf, weightSummary, type Target, type WorkoutSet } from '../gym';
import { kroopyOn } from '../kroopy';
import { react } from '../mood';
import { rest, useRest } from '../rest';
import { actions, addDays, dayKey, getData } from '../store';
import {
  addWater,
  dayLabel,
  entryText,
  exerciseNames,
  exercises,
  fmtBigKg,
  fmtKg,
  fmtL,
  fmtNum,
  fmtSecs,
  fmtSet,
  history,
  logWorkout,
  parseDay,
  records,
  removeEntry,
  setBody,
  targetFor,
  targetSets,
  uploadLocalGym,
  useGym,
  weekly,
  type LogResult,
} from '../workouts';

type Metric = 'kg' | 'e1rm' | 'reps';

const shortDate = (day: string) => parseDay(day).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
const num = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')));

const GYM_MSG: Record<LogResult['gym'], string> = {
  kroopy: 'Gym marcado en KROOPY.',
  local: 'Gym marcado en tus hábitos.',
  already: 'El gym de ese día ya estaba marcado.',
  none: '',
  off: '',
};

/* ---------- apuntar, con el objetivo de hoy ---------- */

function LogForm({ onSaved, restSec }: { onSaved: (r: LogResult) => void; restSec: number }) {
  const today = dayKey();
  const [exercise, setExercise] = useState('');
  const [day, setDay] = useState(today);
  const [sets, setSets] = useState<WorkoutSet[]>([{ reps: 8, kg: 0 }]);
  const [target, setTarget] = useState<{ name: string; target: Target; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const suggestions = useMemo(() => exerciseNames(), [busy]);
  // Series cuyo peso ya has escrito: el peso de una serie se copia a las siguientes que no has tocado.
  const kgTouched = useRef(new Set<number>());

  // Al elegir un ejercicio: lo que toca hoy según tus últimas sesiones (y las series ya rellenas).
  const pick = (name: string) => {
    setExercise(name);
    const t = targetFor(name);
    setTarget(t);
    setSets(targetSets(t.target));
    kgTouched.current.clear();
  };

  const setAt = (i: number, patch: Partial<WorkoutSet>) => setSets((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setKg = (i: number, kg: number) => {
    kgTouched.current.add(i);
    setSets((s) => s.map((x, j) => (j === i || (j > i && !kgTouched.current.has(j)) ? { ...x, kg } : x)));
  };
  const timed = target?.target.secs !== undefined;

  const save = async () => {
    if (!exercise.trim() || busy) return;
    setBusy(true);
    const r = await logWorkout([{ exercise, sets }], { day });
    setBusy(false);
    onSaved(r);
    if (r.ok) {
      if (getData().settings.restAuto && day === today) rest.start(restSec, r.saved[0]?.exercise ?? exercise);
      setExercise('');
      setTarget(null);
      setSets([{ reps: sets[0]?.reps || 8, kg: 0 }]);
      kgTouched.current.clear();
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
        <h2>Apuntar series</h2>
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
            else {
              setExercise(v);
              setTarget(null);
            }
          }}
          onBlur={() => exercise.trim() && !target && pick(exercise.trim())}
        />
        <datalist id="kroo-exercises">
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      {target && (
        <div className={`wk-target wk-target--${target.target.kind}`} role="status">
          <TargetIcon size={16} aria-hidden />
          <div>
            <p>
              <b>
                {day === today ? 'Hoy' : 'Objetivo'}: {target.text}
              </b>
            </p>
            <p className="small">{target.target.reason}</p>
          </div>
        </div>
      )}
      <ol className="wk-sets">
        {sets.map((s, i) => (
          <li key={i} className="wk-set">
            <span className="wk-set__n">Serie {i + 1}</span>
            {timed ? (
              <label className="wk-num">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={7200}
                  value={s.secs || ''}
                  onChange={(e) => setAt(i, { secs: Math.round(num(e.target.value)), reps: 0 })}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Segundos de la serie ${i + 1}`}
                />
                <span>s</span>
              </label>
            ) : (
              <label className="wk-num">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100}
                  value={s.reps || ''}
                  onChange={(e) => setAt(i, { reps: Math.round(num(e.target.value)) })}
                  onFocus={(e) => e.target.select()}
                  aria-label={`Repeticiones de la serie ${i + 1}`}
                />
                <span>reps</span>
              </label>
            )}
            <span className="wk-x" aria-hidden>
              ×
            </span>
            <label className="wk-num">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={600}
                step={0.25}
                value={s.kg || ''}
                placeholder="0"
                onChange={(e) => setKg(i, num(e.target.value))}
                onFocus={(e) => e.target.select()}
                aria-label={`Kilos de la serie ${i + 1}`}
              />
              <span>kg</span>
            </label>
            <button
              type="button"
              className="btn btn--icon btn--ghost"
              aria-label={`Quitar la serie ${i + 1}`}
              disabled={sets.length < 2}
              onClick={() => {
                kgTouched.current = new Set([...kgTouched.current].filter((j) => j !== i).map((j) => (j > i ? j - 1 : j)));
                setSets((x) => x.filter((_, j) => j !== i));
              }}
            >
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
        <button className="btn btn--lime" type="submit" disabled={!exercise.trim() || busy || !sets.some((s) => s.reps > 0 || (s.secs ?? 0) > 0)}>
          <Icon name="check" /> Guardar
        </button>
      </div>
      <p className="muted small wk-hint">
        Con tu peso (dominadas, fondos…) deja los kilos vacíos. O díselo a KROO: «apunta press banca, 3 series de 8 con 80 kilos» o «¿qué me toca hoy en sentadilla?».
      </p>
    </form>
  );
}

/* ---------- descanso ---------- */

const REST_CHOICES = [60, 90, 120, 180];

function RestCard({ restSec }: { restSec: number }) {
  const r = useRest();
  const data = getData();
  return (
    <section className={`card wk-rest ${r.running ? 'wk-rest--on' : ''}`} aria-label="Descanso entre series">
      <div className="wk-rest__top">
        <span className="wk-rest__ring" style={{ ['--p' as string]: r.running ? r.progress : 0 }} aria-hidden>
          <Timer size={18} />
        </span>
        <div className="wk-rest__text">
          <b>{r.running ? fmt(r.remaining) : 'Descanso'}</b>
          <span className="muted small">
            {r.running ? (r.exercise ? `Después: ${r.exercise.toLowerCase()}` : 'Se ve también en la isla') : `Al guardar una serie empieza solo (${fmtSecs(restSec)})`}
          </span>
        </div>
        {r.running && (
          <div className="wk-rest__btns">
            <button type="button" className="btn btn--soft btn--sm" onClick={() => rest.add(30)}>
              +30 s
            </button>
            <button type="button" className="btn btn--icon btn--ghost" aria-label="Saltar el descanso" title="Saltar" onClick={() => rest.stop()}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
      {!r.running && (
        <div className="wk-rest__choices" role="group" aria-label="Empezar un descanso">
          {REST_CHOICES.map((s) => (
            <button key={s} type="button" className={`btn btn--soft btn--sm ${s === restSec ? 'is-active' : ''}`} onClick={() => rest.start(s)}>
              {fmtSecs(s)}
            </button>
          ))}
          <label className="wk-rest__auto small">
            <input type="checkbox" checked={data.settings.restAuto} onChange={(e) => actions.setSettings({ restAuto: e.target.checked })} /> Empezar al guardar
          </label>
          <label className="wk-rest__auto small">
            <input type="checkbox" checked={data.settings.restVoice} onChange={(e) => actions.setSettings({ restVoice: e.target.checked })} /> Avisar en voz alta
          </label>
        </div>
      )}
      {r.running && (
        <button type="button" className="btn btn--ghost btn--sm wk-rest__pause" onClick={() => rest.stop()}>
          <Pause size={14} /> Terminar ya
        </button>
      )}
    </section>
  );
}

/* ---------- progreso ---------- */

function Progress({ list }: { list: ReturnType<typeof exercises> }) {
  const [chosen, setChosen] = useState(list[0]?.key ?? '');
  const ex = list.find((x) => x.key === chosen) ?? list[0];
  const [metricRaw, setMetric] = useState<Metric>('kg');
  const h = useMemo(() => (ex ? history(ex.key) : []), [ex, list]);
  const next = useMemo(() => (ex ? targetFor(ex.name) : null), [ex, list]);
  if (!ex) return null;
  const body = ex.measure !== 'kg';
  const metric: Metric = body ? 'reps' : metricRaw === 'reps' ? 'kg' : metricRaw;
  const repsOf = (p: (typeof h)[number]) => Math.max(...p.sets.map((s) => (ex.measure === 'time' ? (s.secs ?? 0) : s.reps)));
  const val = (p: (typeof h)[number]) => (metric === 'reps' ? repsOf(p) : metric === 'e1rm' ? Math.round(p.e1rm * 10) / 10 : p.maxKg);
  const unit = metric === 'reps' ? (ex.measure === 'time' ? 's' : 'reps') : 'kg';
  const first = h[0];
  const last = h[h.length - 1];
  const delta = h.length > 1 ? Math.round((val(last) - val(first)) * 10) / 10 : 0;
  const pct = h.length > 1 && val(first) > 0 ? Math.round((delta / val(first)) * 100) : 0;
  const weeks = h.length > 1 ? Math.max(1, Math.round((parseDay(last.date).getTime() - parseDay(first.date).getTime()) / (7 * 86400000))) : 0;
  const metricName = metric === 'reps' ? (ex.measure === 'time' ? 'Tiempo máximo' : 'Repeticiones máximas') : metric === 'e1rm' ? '1RM estimado' : 'Peso máximo';
  const show = (v: number) => (unit === 'kg' ? fmtKg(v) : unit === 's' ? fmtSecs(v) : `${v} reps`);

  return (
    <section className="card wk-chart">
      <div className="card__head wk-chart__head">
        <div>
          <h2>Progreso</h2>
          <p className="muted small">
            {metricName} por sesión en {ex.name.toLowerCase()}
          </p>
        </div>
        <div className="wk-controls">
          <select value={ex.key} onChange={(e) => setChosen(e.target.value)} aria-label="Ejercicio">
            {list.map((x) => (
              <option key={x.key} value={x.key}>
                {x.name}
              </option>
            ))}
          </select>
          {!body && (
            <div className="seg" role="group" aria-label="Medida">
              <button type="button" className={metric === 'kg' ? 'is-active' : ''} onClick={() => setMetric('kg')}>
                Peso máx.
              </button>
              <button
                type="button"
                className={metric === 'e1rm' ? 'is-active' : ''}
                onClick={() => setMetric('e1rm')}
                title="Lo que podrías levantar a una repetición, calculado con la fórmula de Epley"
              >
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
            {show(delta)}
          </b>{' '}
          <span className="muted">
            {pct ? `(${pct > 0 ? '+' : ''}${pct} %) ` : ''}en {weeks === 1 ? '1 semana' : `${weeks} semanas`} · {h.length} sesiones
          </span>
        </p>
      )}
      {next && (
        <p className="wk-next small">
          <TargetIcon size={13} aria-hidden /> <b>Próxima vez: {next.text}</b> <span className="muted">· {next.target.reason}</span>
        </p>
      )}
      <LineChart
        label={`${metricName} en ${ex.name}`}
        unit={unit}
        points={h.map((p) => ({
          x: parseDay(p.date).getTime(),
          y: val(p),
          tick: shortDate(p.date),
          value: show(val(p)),
          detail: `${shortDate(p.date)} · mejor serie ${fmtSet(p.best)} · ${p.sets.length} ${p.sets.length === 1 ? 'serie' : 'series'}`,
        }))}
      />
      {h.length === 1 && <p className="muted small wk-one">Apunta {ex.name.toLowerCase()} otro día y aquí verás la línea de tu progreso.</p>}
      <DataTable
        head={['Día', 'Mejor serie', 'Peso máx.', '1RM est.', 'Series', 'Volumen']}
        rows={[...h]
          .reverse()
          .map((p) => [
            shortDate(p.date),
            fmtSet(p.best),
            p.maxKg > 0 ? fmtKg(p.maxKg) : '—',
            p.e1rm > 0 ? fmtKg(Math.round(p.e1rm * 10) / 10) : '—',
            p.sets.length,
            p.volume > 0 ? fmtBigKg(p.volume) : '—',
          ])}
      />
    </section>
  );
}

function Volume() {
  const rows = weekly(12);
  const label = (start: string) => parseDay(start).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
  return (
    <section className="card wk-chart">
      <div className="card__head">
        <div>
          <h2>Volumen por semana</h2>
          <p className="muted small">Kilos movidos (repeticiones × kilos) en las series hechas</p>
        </div>
      </div>
      <BarChart
        label="Kilos movidos por semana, últimas 12 semanas"
        bars={rows.map((r, i) => ({
          key: r.start,
          tick: i === rows.length - 1 ? 'Esta' : label(r.start),
          value: Math.round(r.kg),
          text: fmtBigKg(Math.round(r.kg)),
          detail: `${i === rows.length - 1 ? 'Esta semana' : `Semana del ${label(r.start)}`} · ${r.sessions} ${r.sessions === 1 ? 'sesión' : 'sesiones'} · ${r.sets} series`,
        }))}
      />
      <DataTable
        head={['Semana', 'Sesiones', 'Series', 'Kilos movidos']}
        rows={[...rows].reverse().map((r, i) => [i === 0 ? 'Esta semana' : label(r.start), r.sessions, r.sets, fmtBigKg(Math.round(r.kg))])}
      />
    </section>
  );
}

/* ---------- cuerpo: peso, agua y sueño ---------- */

function Body({ goals }: { goals: { waterGoal: number; sleepGoal: number; weightGoal?: number } }) {
  const g = useGym();
  const today = dayKey();
  const [weight, setWeight] = useState('');
  const [sleep, setSleep] = useState('');
  const [busy, setBusy] = useState(false);
  const ws = weightSummary(g.body);
  const water = g.body.find((l) => l.metric === 'water' && l.date === today)?.value ?? 0;
  const sleepToday = g.body.find((l) => l.metric === 'sleep' && l.date === today)?.value;
  const weights = g.body.filter((l) => l.metric === 'weight' && l.value > 0 && l.date >= dayKey(addDays(new Date(), -120))).sort((a, b) => a.date.localeCompare(b.date));
  const sleep14 = bodySeries(g.body, 'sleep', 14);
  const water14 = bodySeries(g.body, 'water', 14);
  const avgSleep = averageOf(sleep14.slice(-7));
  const waterPct = Math.min(1, water / Math.max(1, goals.waterGoal));
  const run = async (fn: () => Promise<boolean>) => {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (!ok) window.alert('No se pudo guardar. Prueba otra vez en un momento.');
    return ok;
  };
  const sign = (n?: number) => (n === undefined ? '' : `${n > 0 ? '+' : ''}${fmtNum(Math.round(n * 10) / 10)} kg`);

  return (
    <section className="card wk-body" aria-label="Cuerpo">
      <div className="card__head">
        <div>
          <h2>Cuerpo</h2>
          <p className="muted small">Peso, agua y sueño. Un valor por día.</p>
        </div>
      </div>
      <div className="wk-body__grid">
        <div className="wk-body__cell">
          <div className="wk-body__label">
            <Scale size={15} aria-hidden /> Peso
          </div>
          <div className="wk-body__big">{ws ? fmtKg(ws.last) : '—'}</div>
          <p className="muted small wk-body__sub">
            {ws
              ? [
                  ws.change7 !== undefined ? `${sign(ws.change7)} en 7 días` : '',
                  ws.change30 !== undefined ? `${sign(ws.change30)} en 30` : '',
                  goals.weightGoal ? `meta ${fmtKg(goals.weightGoal)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || dayLabel(ws.date, today)
              : 'Apunta tu peso por la mañana'}
          </p>
          <form
            className="wk-body__form"
            onSubmit={(e) => {
              e.preventDefault();
              const v = num(weight);
              if (v > 20 && v < 400) void run(() => setBody('weight', v)).then((ok) => ok && setWeight(''));
            }}
          >
            <input
              type="number"
              inputMode="decimal"
              step={0.1}
              min={20}
              max={400}
              placeholder={ws ? fmtNum(ws.last) : '74,5'}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              aria-label="Peso de hoy en kilos"
            />
            <button className="btn btn--soft btn--sm" disabled={busy || !weight}>
              Guardar
            </button>
          </form>
        </div>
        <div className="wk-body__cell">
          <div className="wk-body__label">
            <span className="wk-drop" aria-hidden /> Agua hoy
          </div>
          <div className="wk-body__big">
            {fmtL(water)} <span className="muted small">/ {fmtL(goals.waterGoal)}</span>
          </div>
          <div className="wk-meter" role="progressbar" aria-label="Agua de hoy" aria-valuemin={0} aria-valuemax={goals.waterGoal} aria-valuenow={water}>
            <span style={{ width: `${waterPct * 100}%` }} />
          </div>
          <div className="wk-body__btns">
            <button type="button" className="btn btn--soft btn--sm" disabled={busy} onClick={() => void run(() => addWater(250))}>
              +250 ml
            </button>
            <button type="button" className="btn btn--soft btn--sm" disabled={busy} onClick={() => void run(() => addWater(500))}>
              +500 ml
            </button>
            <button type="button" className="btn btn--ghost btn--sm" disabled={busy || water <= 0} onClick={() => void run(() => addWater(-250))} aria-label="Quitar 250 ml">
              −250
            </button>
          </div>
        </div>
        <div className="wk-body__cell">
          <div className="wk-body__label">
            <Moon size={15} aria-hidden /> Sueño
          </div>
          <div className="wk-body__big">{sleepToday ? `${fmtNum(sleepToday)} h` : '—'}</div>
          <p className="muted small wk-body__sub">
            {avgSleep !== undefined ? `Media 7 días: ${fmtNum(Math.round(avgSleep * 10) / 10)} h · meta ${fmtNum(goals.sleepGoal)} h` : `Meta: ${fmtNum(goals.sleepGoal)} h`}
          </p>
          <form
            className="wk-body__form"
            onSubmit={(e) => {
              e.preventDefault();
              const v = num(sleep);
              if (v > 0 && v <= 24) void run(() => setBody('sleep', v)).then((ok) => ok && setSleep(''));
            }}
          >
            <input type="number" inputMode="decimal" step={0.25} min={0} max={24} placeholder="7,5" value={sleep} onChange={(e) => setSleep(e.target.value)} aria-label="Horas dormidas esta noche" />
            <button className="btn btn--soft btn--sm" disabled={busy || !sleep}>
              Guardar
            </button>
          </form>
        </div>
      </div>
      <div className="wk-body__charts">
        <div>
          <h3 className="wk-body__h">Peso (4 meses)</h3>
          {weights.length > 1 ? (
            <LineChart
              label="Peso por día, últimos 4 meses"
              unit="kg"
              height={150}
              points={weights.map((l) => ({ x: parseDay(l.date).getTime(), y: l.value, tick: shortDate(l.date), value: fmtKg(l.value), detail: shortDate(l.date) }))}
            />
          ) : (
            <p className="muted small wk-body__empty">Con dos días apuntados verás aquí la línea de tu peso.</p>
          )}
        </div>
        <div>
          <h3 className="wk-body__h">Sueño (14 días)</h3>
          {sleep14.some((d) => d.value) ? (
            <BarChart
              label="Horas de sueño por noche, últimos 14 días"
              height={120}
              bars={sleep14.map((d, i) => ({
                key: d.date,
                tick: i === sleep14.length - 1 ? 'Hoy' : shortDate(d.date),
                value: d.value ?? 0,
                text: d.value ? `${fmtNum(d.value)} h` : '—',
                detail: `${shortDate(d.date)} · ${d.value ? `${fmtNum(d.value)} h de sueño` : 'sin apuntar'} · agua ${fmtL(water14[i]?.value ?? 0)}`,
              }))}
            />
          ) : (
            <p className="muted small wk-body__empty">Apunta las horas que duermes y aquí verás tus noches.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------- página ---------- */

const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Workouts() {
  const g = useGym();
  const today = dayKey();
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sub?: string } | null>(null);
  const list = useMemo(() => exercises(), [g.workouts]);
  const wk = useMemo(() => weekly(2), [g.workouts]);
  const monthStart = today.slice(0, 8) + '01';
  const thisMonth = new Set(g.workouts.filter((w) => w.date >= monthStart && w.entries.some((e) => doneSets(e.sets).length)).map((w) => w.date)).size;
  const recent = useMemo(() => records(dayKey(addDays(new Date(), -30))), [g.workouts]);
  const hist = [...g.workouts]
    .filter((w) => w.entries.some((e) => doneSets(e.sets).length))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? 0) - (a.startedAt ?? 0))
    .slice(0, 12);
  const change = wk[0].kg > 0 ? Math.round(((wk[1].kg - wk[0].kg) / wk[0].kg) * 100) : null;

  // Lo que había en este PC antes de conectar KROOPY se sube una vez a tu cuenta.
  useEffect(() => {
    if (g.cloud) void uploadLocalGym();
  }, [g.cloud]);

  const onSaved = (r: LogResult) => {
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? 'No se pudo guardar.' });
    const rec = r.records.map((x) => `${x.exercise}: ${x.text}`).join(' · ');
    const next = r.next[0] ? `Próxima vez: ${r.next[0].text}.` : '';
    setMsg({
      ok: true,
      text: r.records.length ? `¡Récord! ${rec}` : `Guardado ${dayLabel(r.day, today)}: ${r.saved.map((s) => `${s.exercise} ${s.text}`).join(' · ')}`,
      sub: [next, GYM_MSG[r.gym] || (r.gym === 'none' && kroopyOn() ? 'No tienes un hábito de gym en KROOPY para marcarlo.' : '')].filter(Boolean).join(' ') || undefined,
    });
  };

  return (
    <div className="page">
      <PageHead title="Entrenos" sub="El objetivo de cada serie, el descanso en la isla y tu progreso. Al guardar, KROO marca el gym del día." />
      <p className={`wk-where ${g.cloud ? 'wk-where--cloud' : ''}`}>
        {g.cloud ? <Cloud size={14} aria-hidden /> : <HardDrive size={14} aria-hidden />}
        {g.cloud ? 'En tu cuenta de KROOPY: lo mismo que en la página Gym del móvil.' : 'En este PC. Conecta KROOPY en Ajustes para tenerlos también en el móvil.'}
      </p>

      <div className="wk-top">
        <LogForm onSaved={onSaved} restSec={g.settings.restSec} />
        <div className="wk-side">
          <RestCard restSec={g.settings.restSec} />
          <section className="stats wk-stats">
            <div className="stat">
              <span className="stat__value">
                <CountUp value={thisMonth} />
              </span>
              <span className="stat__label">días este mes</span>
              <span className="stat__sub">{wk[1].sessions === 1 ? '1 sesión esta semana' : `${wk[1].sessions} sesiones esta semana`}</span>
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
              <span className="stat__sub">{recent[0] ? `último: ${recent[0].name.toLowerCase()}` : 'supera tu mejor serie'}</span>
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

      <Body goals={g.settings} />

      {hist.length > 0 && (
        <section className="card">
          <div className="card__head">
            <h2>Historial</h2>
            <span className="muted small">{g.workouts.length === 1 ? '1 sesión' : `${g.workouts.length} sesiones`}</span>
          </div>
          <ul className="wk-hist">
            {hist.map((w) => (
              <li key={w.id}>
                <span className="wk-hist__day">
                  {upFirst(dayLabel(w.date, today).replace(/^el /, ''))}
                  <small>{shortDate(w.date)}</small>
                </span>
                <ul className="wk-hist__list">
                  {w.entries.map((e, i) =>
                    doneSets(e.sets).length ? (
                      <li key={i}>
                        <b>{e.exercise}</b>
                        <span className="muted">{measureOf(e) === 'time' ? doneSets(e.sets).map(fmtSet).join(', ') : entryText(e)}</span>
                        <button
                          className="btn btn--icon btn--ghost wk-del"
                          aria-label={`Borrar ${e.exercise} de ${shortDate(w.date)}`}
                          title="Borrar"
                          onClick={() => confirm(`¿Borrar ${e.exercise} del ${shortDate(w.date)}?`) && void removeEntry(w.id, i)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ) : null,
                  )}
                </ul>
                <button
                  className="btn btn--icon btn--ghost wk-copy"
                  title="Copiar este entreno al portapapeles"
                  aria-label={`Copiar el entreno de ${shortDate(w.date)}`}
                  onClick={() =>
                    void navigator.clipboard.writeText(
                      `Entreno ${shortDate(w.date)}\n` +
                        w.entries
                          .filter((e) => doneSets(e.sets).length)
                          .map((e) => `• ${e.exercise}: ${entryText(e)}`)
                          .join('\n'),
                    )
                  }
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
