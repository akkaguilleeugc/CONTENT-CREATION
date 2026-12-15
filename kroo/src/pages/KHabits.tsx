// Hábitos de KROOPY dentro de KROO, con el gym destacado: semana, racha y constancia.
import { Bell, Dumbbell, ExternalLink, Trash2 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { celebrateAt } from '../celebrate';
import { DOW, FREQ, kroopyOp, kroopyOn, openKroopy, useKroopy } from '../kroopy';
import { react } from '../mood';

const dayName = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
};

function toggle(h: KroopyHabit, date: string, done: boolean, today: string) {
  void kroopyOp('habit.set', { id: h.id, date, done });
  if (done && date === today) {
    react('celebrate');
    celebrateAt();
  }
}

/** La semana del hábito: días que tocan, hechos y hoy. Clic para marcar. */
export function HabitWeek({ h, today }: { h: KroopyHabit; today: string }) {
  return (
    <div className="week">
      {h.stats.week.map((d) => {
        const date = dayName(d.date);
        const future = d.date > today;
        return (
          <button
            key={d.date}
            className={`day ${d.done ? 'is-on' : ''} ${d.date === today ? 'is-today' : ''} ${!d.scheduled ? 'day--off' : ''}`}
            disabled={future || !kroopyOn()}
            onClick={() => toggle(h, d.date, !d.done, today)}
            title={`${date.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}${d.scheduled ? '' : ' (no toca)'}`}
          >
            <span className="day__name">{DOW[date.getDay()]}</span>
            <span className="day__dot">{d.done ? <Icon name="check" size={13} /> : date.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Tarjeta grande del gym (o del primer hábito si no hay gym). */
export function GymCard({ h, today, go, log }: { h: KroopyHabit; today: string; go?: () => void; log?: () => void }) {
  const s = h.stats;
  const pct = s.plannedThisWeek ? Math.min(1, s.thisWeek / s.plannedThisWeek) : 0;
  const msg = s.todayDone
    ? s.streak > 1
      ? `¡Hecho! ${s.streak} seguidos. 🔥`
      : '¡Hecho hoy! Así se empieza.'
    : s.scheduledToday
      ? s.streak > 0
        ? `Hoy toca. No rompas tu racha de ${s.streak}.`
        : 'Hoy toca. ¿Vamos?'
      : 'Hoy es día libre. Descansa bien.';
  return (
    <section className={`card gym ${s.todayDone ? 'gym--done' : ''}`}>
      <div className="gym__top">
        <span className="gym__ring" style={{ '--p': pct } as CSSProperties} aria-label={`${s.thisWeek} de ${s.plannedThisWeek} esta semana`}>
          <b>{s.thisWeek}</b>
          <small>/{s.plannedThisWeek}</small>
        </span>
        <div className="gym__info">
          <span className="gym__kicker">
            <Dumbbell size={14} /> {h.gym ? 'Constancia en el gym' : 'Tu hábito principal'}
          </span>
          <h3>{h.name}</h3>
          <p className="muted">{msg}</p>
        </div>
        {go && (
          <button className="link" onClick={go}>
            Ver hábitos
          </button>
        )}
      </div>
      <HabitWeek h={h} today={today} />
      <div className="gym__foot">
        <span className="chip chip--flame">
          <Icon name="flame" size={13} /> {s.streak} {h.frequency === 'weekly' ? (s.streak === 1 ? 'semana' : 'semanas') : s.streak === 1 ? 'día' : 'días'}
        </span>
        <span className="chip">{s.rate}% en 30 días</span>
        <span className="chip">{s.total} en total</span>
        <span className="isle__fill" />
        {log && h.gym && (
          <button className="btn btn--soft" onClick={log} title="Series, kilos y progreso">
            <Dumbbell size={15} /> Apuntar entreno
          </button>
        )}
        <button className={`btn ${s.todayDone ? 'btn--soft' : 'btn--lime'}`} disabled={!kroopyOn()} onClick={() => toggle(h, today, !s.todayDone, today)}>
          <Icon name="check" /> {s.todayDone ? 'Hecho hoy' : h.gym ? 'He ido al gym' : 'Marcar hoy'}
        </button>
      </div>
    </section>
  );
}

const PRESET_GYM = { name: 'Gym', frequency: 'custom' as const, days: [1, 3, 5], reminderTime: '19:00' };

export default function KHabits({ go }: { go?: (p: 'workouts') => void }) {
  const { snap } = useKroopy();
  const [name, setName] = useState('');
  const [freq, setFreq] = useState<KroopyHabit['frequency']>('daily');
  const [days, setDays] = useState<number[]>([1, 3, 5]);
  const [target, setTarget] = useState(3);
  const [time, setTime] = useState('');
  if (!snap) return null;
  const today = snap.today;
  const gym = snap.habits.filter((h) => h.gym);
  const rest = snap.habits.filter((h) => !h.gym);
  const dueToday = snap.habits.filter((h) => h.stats.scheduledToday);
  const doneToday = dueToday.filter((h) => h.stats.todayDone);

  const create = (p: { name: string; frequency: KroopyHabit['frequency']; days?: number[]; target?: number; reminderTime?: string }) =>
    void kroopyOp('habit.add', p as unknown as Record<string, unknown>);

  return (
    <div className="page">
      <PageHead
        title="Hábitos"
        sub={`Tus hábitos de KROOPY. Hoy: ${doneToday.length}/${dueToday.length} hechos. Dile a KROO «he ido al gym» y lo marca solo.`}
        right={
          <button className="btn btn--soft" onClick={() => openKroopy('/trackers')}>
            <ExternalLink size={15} /> Abrir en KROOPY
          </button>
        }
      />

      {gym.map((h) => (
        <GymCard key={h.id} h={h} today={today} log={go ? () => go('workouts') : undefined} />
      ))}
      {gym.length === 0 && (
        <section className="card gym gym--empty">
          <Dumbbell size={22} />
          <div>
            <h3>¿Llevamos la cuenta del gym?</h3>
            <p className="muted">Crea el hábito y KROO te avisará a tu hora, contará tu racha y te dirá cómo vas cada semana.</p>
          </div>
          <button className="btn btn--lime" disabled={!kroopyOn()} onClick={() => create(PRESET_GYM)}>
            <Icon name="plus" /> Gym · L, X, V a las 19:00
          </button>
        </section>
      )}

      <form
        className="card addbar addbar--wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create({ name, frequency: freq, days: freq === 'custom' ? days : undefined, target: freq === 'weekly' ? target : 1, reminderTime: time || undefined });
          setName('');
        }}
      >
        <input className="addbar__title" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuevo hábito (p. ej. Gym, Leer 20 min, Grabar 1 vídeo)" disabled={!kroopyOn()} />
        <select value={freq} onChange={(e) => setFreq(e.target.value as KroopyHabit['frequency'])} aria-label="Frecuencia">
          {Object.entries(FREQ).map(([id, l]) => (
            <option key={id} value={id}>
              {l}
            </option>
          ))}
        </select>
        {freq === 'custom' && (
          <span className="kp-days" role="group" aria-label="Días">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button type="button" key={d} className={days.includes(d) ? 'is-on' : ''} onClick={() => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}>
                {DOW[d]}
              </button>
            ))}
          </span>
        )}
        {freq === 'weekly' && (
          <label className="kp-inline">
            <input type="number" min={1} max={14} value={target} onChange={(e) => setTarget(Math.max(1, Math.min(14, Number(e.target.value) || 1)))} /> veces
          </label>
        )}
        <label className="kp-inline" title="Hora del aviso">
          <Bell size={14} />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <button className="btn btn--primary" type="submit" disabled={!kroopyOn()}>
          <Icon name="plus" /> Crear
        </button>
      </form>

      {rest.length > 0 && (
        <div className="habits">
          {rest.map((h) => (
            <section key={h.id} className={`card habit ${h.stats.todayDone ? 'habit--done' : ''}`}>
              <div className="habit__top">
                <span className="habit__emoji kp-swatch" style={{ background: h.color || 'var(--lime)' }} />
                <div className="habit__info">
                  <h3>{h.name}</h3>
                  <span className="muted">
                    <Icon name="flame" size={13} /> {h.stats.streak} · {FREQ[h.frequency]}
                    {h.reminderTime ? ` · aviso ${h.reminderTime}` : ''} · {h.stats.rate}% en 30 días
                  </span>
                </div>
                <button
                  className="btn btn--icon btn--ghost"
                  aria-label="Archivar hábito"
                  title="Archivar en KROOPY"
                  disabled={!kroopyOn()}
                  onClick={() => confirm(`¿Archivar «${h.name}» en KROOPY?`) && void kroopyOp('habit.update', { id: h.id, patch: { archived: true } })}
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <HabitWeek h={h} today={today} />
              {h.stats.scheduledToday ? (
                <button className={`btn ${h.stats.todayDone ? 'btn--soft' : 'btn--primary'} habit__cta`} disabled={!kroopyOn()} onClick={() => toggle(h, today, !h.stats.todayDone, today)}>
                  <Icon name="check" /> {h.stats.todayDone ? 'Hecho hoy' : 'Marcar hoy'}
                </button>
              ) : (
                <p className="muted small habit__cta">Hoy no toca.</p>
              )}
            </section>
          ))}
        </div>
      )}
      {snap.habits.length === 0 && (
        <section className="card">
          <p className="empty">Aún no tienes hábitos en KROOPY. Crea el primero arriba. 🌱</p>
        </section>
      )}
    </div>
  );
}
