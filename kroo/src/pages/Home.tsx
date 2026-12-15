import { useState } from 'react';
import { CountUp } from '../components/CountUp';
import type { Page } from '../App';
import { CalendarCheck, CalendarDays, Link2, Sparkles, Target } from 'lucide-react';
import { ask, say } from '../assistant';
import { briefingText } from '../briefing';
import { kroopyOp, kroopyOn, dueLabel, useKroopy } from '../kroopy';
import { agendaOf, KIND_LABEL } from './Content';
import { useGcal } from '../gcal';
import { GymCard } from './KHabits';
import { KTaskRow, sortTasks } from './KTasks';
import { Icon } from '../components/Icon';
import { Mascot, type MascotState } from '../components/Mascot';
import { NowPlayingCard } from '../components/NowPlaying';
import { DayPlanCard } from '../components/DayPlan';
import { TaskRow } from './Tasks';
import { fmt, focus as timer, phaseLabel, useFocus } from '../focus';
import { react, useMood } from '../mood';
import { actions, dayKey, streak, useData } from '../store';

function greeting(h: number) {
  if (h < 6) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function Home({ go }: { go: (p: Page) => void }) {
  const { snap } = useKroopy();
  return snap ? <KroopyHome go={go} snap={snap} /> : <LocalHome go={go} />;
}

/** Panel «Hoy» con tus datos de KROOPY: tareas, gym, contenido de la semana, agenda y objetivos. */
function KroopyHome({ go, snap }: { go: (p: Page) => void; snap: KroopySnapshot }) {
  const data = useData();
  useGcal();
  const f = useFocus();
  const mood = useMood();
  const [title, setTitle] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const today = snap.today;
  const now = new Date();
  const open = snap.tasks.filter((t) => t.status !== 'done');
  const forToday = open.filter((t) => t.myDay === today || (!!t.dueDate && t.dueDate <= today)).sort(sortTasks);
  const doneToday = snap.tasks.filter((t) => t.status === 'done' && t.completedAt && dayKey(new Date(t.completedAt)) === today).length;
  const gym = snap.habits.find((h) => h.gym) ?? null;
  const habitsDue = snap.habits.filter((h) => h.stats.scheduledToday);
  const habitsDone = habitsDue.filter((h) => h.stats.todayDone);
  const agenda = agendaOf(snap, today, 7);
  const focusToday = data.sessions.filter((s) => s.day === today).reduce((a, s) => a + s.minutes, 0) + snap.minutesToday;

  let state: MascotState = 'happy';
  let message = briefingText(now).replace(/^[^.]*\.\s*/, '');
  if (f.running && f.phase === 'focus') {
    state = 'working';
    message = `Modo enfoque: quedan ${fmt(f.remaining)}. ` + message;
  } else if (gym?.stats.todayDone) state = 'excited';
  else if (!forToday.length) state = 'proud';

  return (
    <div className="page">
      <section className="hero">
        <Mascot size={150} state={mood ?? state} followPointer />
        <div className="hero__text">
          <div className="hero__date">{cap(now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
          <h1 className="page-title">
            {greeting(now.getHours())}
            {data.settings.address || data.settings.name ? `, ${data.settings.address || data.settings.name}` : ''}
            <span className="stop" aria-hidden />
          </h1>
          <div className="bubble">{message}</div>
          <div className="row-btns">
            <button
              className="btn btn--lime hero__cta"
              disabled={speaking}
              onClick={async () => {
                setSpeaking(true);
                await say(briefingText());
                setSpeaking(false);
              }}
            >
              <Sparkles size={16} /> {speaking ? 'Hablando…' : 'Resumen del día'}
            </button>
            <button
              className="btn btn--soft hero__cta"
              onClick={() => {
                go('kroo');
                void ask('Mira mis tareas, el gym y el contenido de esta semana en KROOPY y dime cómo organizo hoy (prioridades y horas).');
              }}
            >
              Planifícame el día
            </button>
            {[0, 1, 2].includes(now.getDay()) && (
              <button className="btn btn--soft hero__cta" onClick={() => go('review')} title="Cómo ha ido la semana y tu foco para la siguiente">
                <CalendarCheck size={16} /> {now.getDay() === 0 ? 'Revisión semanal' : 'Revisar la semana pasada'}
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="stats stats--4">
        <button className="stat" onClick={() => go('tasks')}>
          <span className="stat__value"><CountUp value={forToday.length} /></span>
          <span className="stat__label">tareas para hoy</span>
          <span className="stat__sub">{doneToday} hechas hoy · {open.length} abiertas</span>
        </button>
        <button className="stat" onClick={() => go('habits')}>
          <span className="stat__value">
            <CountUp value={gym ? gym.stats.thisWeek : habitsDone.length} />/{gym ? gym.stats.plannedThisWeek : habitsDue.length}
          </span>
          <span className="stat__label">{gym ? 'gym esta semana' : 'hábitos de hoy'}</span>
          <span className="stat__sub">{gym ? `racha: ${gym.stats.streak}` : 'constancia'}</span>
        </button>
        <button className="stat" onClick={() => go('content')}>
          <span className="stat__value"><CountUp value={agenda.filter((a) => a.kind !== 'evento').length} /></span>
          <span className="stat__label">grabar / editar / publicar</span>
          <span className="stat__sub">próximos 7 días</span>
        </button>
        <button className="stat" onClick={() => go('focus')}>
          <span className="stat__value"><CountUp value={focusToday} /></span>
          <span className="stat__label">minutos creando</span>
          <span className="stat__sub">{f.running ? `${phaseLabel[f.phase]} · ${fmt(f.remaining)}` : 'hoy'}</span>
        </button>
      </section>

      <DayPlanCard />
      <NowPlayingCard />

      {gym ? (
        <GymCard h={gym} today={today} go={() => go('habits')} log={() => go('workouts')} />
      ) : (
        <section className="card gym gym--empty">
          <Icon name="flame" size={20} />
          <div>
            <h3>Constancia en el gym</h3>
            <p className="muted">Crea un hábito «Gym» (o díselo a KROO) y aquí verás tu semana, tu racha y el aviso a tu hora.</p>
          </div>
          <button className="btn btn--lime" onClick={() => go('habits')}>
            Crear hábito
          </button>
        </section>
      )}

      <div className="grid2">
        <section className="card">
          <div className="card__head">
            <h2>Para hoy</h2>
            <button className="link" onClick={() => go('tasks')}>
              Ver todas
            </button>
          </div>
          <form
            className="quickadd"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              void kroopyOp('task.add', { title, dueDate: today, myDay: true });
              setTitle('');
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Añade una tarea para hoy (va a KROOPY)" disabled={!kroopyOn()} />
            <button className="btn btn--icon btn--primary" type="submit" aria-label="Añadir tarea" disabled={!kroopyOn()}>
              <Icon name="plus" />
            </button>
          </form>
          {forToday.length === 0 ? (
            <p className="empty">Nada para hoy. ✨</p>
          ) : (
            <ul className="list">
              {forToday.slice(0, 7).map((t) => (
                <KTaskRow key={t.id} task={t} today={today} compact />
              ))}
            </ul>
          )}
          {habitsDue.filter((h) => !h.gym).length > 0 && (
            <div className="kp-habit-chips">
              {habitsDue
                .filter((h) => !h.gym)
                .map((h) => (
                  <button
                    key={h.id}
                    className={`chip-btn ${h.stats.todayDone ? 'is-on' : ''}`}
                    disabled={!kroopyOn()}
                    onClick={() => {
                      void kroopyOp('habit.set', { id: h.id, date: today, done: !h.stats.todayDone });
                      if (!h.stats.todayDone) react('celebrate');
                    }}
                  >
                    {h.stats.todayDone ? '✓ ' : ''}
                    {h.name}
                  </button>
                ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <h2>
              <CalendarDays size={16} /> Esta semana
            </h2>
            <button className="link" onClick={() => go('content')}>
              Contenido
            </button>
          </div>
          {agenda.length === 0 ? (
            <p className="empty">Sin grabaciones, ediciones ni publicaciones con fecha esta semana.</p>
          ) : (
            <ul className="kp-agenda">
              {agenda.slice(0, 8).map((a, i) => (
                <li key={i} className={a.date === today ? 'is-today' : ''}>
                  <span className="kp-agenda__when">
                    {dueLabel(a.date, today)}
                    {a.time ? ` · ${a.time}` : ''}
                  </span>
                  <span className={`kp-kind kp-kind--${a.kind}`}>{KIND_LABEL[a.kind]}</span>
                  <span className="kp-agenda__title">{a.title}</span>
                </li>
              ))}
            </ul>
          )}
          {snap.goals.length > 0 && (
            <>
              <h3 className="kp-h">
                <Target size={14} /> Objetivos
              </h3>
              <ul className="kp-goals">
                {snap.goals.slice(0, 4).map((g) => (
                  <li key={g.id}>
                    <span>{g.title}</span>
                    <span className="kp-goal__bar">
                      <i style={{ width: `${g.pct}%` }} />
                    </span>
                    <em>
                      {g.value}/{g.target}
                    </em>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function LocalHome({ go }: { go: (p: Page) => void }) {
  const data = useData();
  useGcal();
  const f = useFocus();
  const mood = useMood();
  const [title, setTitle] = useState('');
  const today = dayKey();
  const now = new Date();

  const open = data.tasks.filter((t) => !t.done);
  const doneToday = data.tasks.filter((t) => t.done && t.doneAt && dayKey(new Date(t.doneAt)) === today).length;
  const focusToday = data.sessions.filter((s) => s.day === today).reduce((a, s) => a + s.minutes, 0);
  const habitsDone = data.habits.filter((h) => h.days.includes(today)).length;
  const bestStreak = data.habits.reduce((m, h) => Math.max(m, streak(h.days)), 0);

  const rank = { alta: 0, media: 1, baja: 2 } as const;
  const forToday = open
    .filter((t) => !t.due || t.due <= today || t.priority === 'alta')
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || rank[a.priority] - rank[b.priority])
    .slice(0, 6);

  let message: string;
  let state: MascotState = 'happy';
  if (f.running && f.phase === 'focus') {
    message = `Estamos en modo enfoque: quedan ${fmt(f.remaining)}. ¡Tú puedes!`;
    state = 'working';
  } else if (open.length === 0 && data.tasks.length > 0) {
    message = '¡No te queda ninguna tarea pendiente! Disfruta o planea lo siguiente.';
    state = 'proud';
  } else if (data.tasks.length === 0 && data.habits.length === 0) {
    message = 'Empecemos: apunta tu primera tarea aquí abajo o crea un hábito que quieras cuidar.';
    state = 'curious';
  } else if (data.habits.length > 0 && habitsDone === data.habits.length) {
    message = '¡Todos tus hábitos de hoy están hechos! Qué constancia. 💪';
    state = 'excited';
  } else if (open.length > 0) {
    message = `Tienes ${open.length} ${open.length === 1 ? 'tarea pendiente' : 'tareas pendientes'}. ¿Hacemos una sesión de enfoque?`;
  } else {
    message = '¿Qué quieres lograr hoy?';
  }

  return (
    <div className="page">
      <section className="hero">
        <Mascot size={150} state={mood ?? state} followPointer />
        <div className="hero__text">
          <div className="hero__date">{cap(now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
          <h1 className="page-title">
            {greeting(now.getHours())}
            {data.settings.address || data.settings.name ? `, ${data.settings.address || data.settings.name}` : ''}
            <span className="stop" aria-hidden />
          </h1>
          <div className="bubble">{message}</div>
          <button
            className="btn btn--lime hero__cta"
            onClick={() => {
              go('kroo');
              void ask('Dame el informe del día', { voice: true });
            }}
          >
            <Sparkles size={16} /> Informe del día con KROO
          </button>
        </div>
      </section>

      <section className="stats">
        <button className="stat" onClick={() => go('tasks')}>
          <span className="stat__value"><CountUp value={open.length} /></span>
          <span className="stat__label">tareas pendientes</span>
          <span className="stat__sub">{doneToday} hechas hoy</span>
        </button>
        <button className="stat" onClick={() => go('habits')}>
          <span className="stat__value">
            {habitsDone}/{data.habits.length}
          </span>
          <span className="stat__label">hábitos de hoy</span>
          <span className="stat__sub">mejor racha: {bestStreak} {bestStreak === 1 ? 'día' : 'días'}</span>
        </button>
        <button className="stat" onClick={() => go('focus')}>
          <span className="stat__value"><CountUp value={focusToday} /></span>
          <span className="stat__label">minutos de enfoque</span>
          <span className="stat__sub">{f.running ? `${phaseLabel[f.phase]} · ${fmt(f.remaining)}` : 'hoy'}</span>
        </button>
      </section>

      <DayPlanCard />
      <NowPlayingCard />

      <section className="card kp-connect">
        <Link2 size={20} />
        <div>
          <h3>Conecta tu cuenta de KROOPY</h3>
          <p className="muted">Tus tareas, el gym, tus ideas y tus vídeos (guion, fechas de grabar y publicar) aquí y en la voz de KROO.</p>
        </div>
        <button className="btn btn--lime" onClick={() => go('settings')}>
          Conectar
        </button>
      </section>

      <div className="grid2">
        <section className="card">
          <div className="card__head">
            <h2>Para hoy</h2>
            <button className="link" onClick={() => go('tasks')}>
              Ver todas
            </button>
          </div>
          <form
            className="quickadd"
            onSubmit={(e) => {
              e.preventDefault();
              actions.addTask(title, 'media', today);
              setTitle('');
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Añade una tarea para hoy y pulsa Enter" />
            <button className="btn btn--icon btn--primary" type="submit" aria-label="Añadir tarea">
              <Icon name="plus" />
            </button>
          </form>
          {forToday.length === 0 ? (
            <p className="empty">Nada urgente por ahora. ✨</p>
          ) : (
            <ul className="list">
              {forToday.map((t) => (
                <TaskRow key={t.id} task={t} compact />
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Hábitos de hoy</h2>
            <button className="link" onClick={() => go('habits')}>
              Gestionar
            </button>
          </div>
          {data.habits.length === 0 ? (
            <p className="empty">
              Aún no tienes hábitos.{' '}
              <button className="link" onClick={() => go('habits')}>
                Crea el primero
              </button>
            </p>
          ) : (
            <ul className="list">
              {data.habits.map((h) => {
                const done = h.days.includes(today);
                return (
                  <li key={h.id} className="row">
                    <button
                      className={`check ${done ? 'is-on' : ''}`}
                      aria-label={done ? 'Desmarcar' : 'Marcar como hecho'}
                      onClick={() => {
                        actions.toggleHabitDay(h.id);
                        if (!done) react('celebrate');
                      }}
                    >
                      {done && <Icon name="check" size={14} />}
                    </button>
                    <span className="row__emoji">{h.emoji}</span>
                    <span className={`row__title ${done ? 'is-done' : ''}`}>{h.name}</span>
                    <span className="chip chip--flame">
                      <Icon name="flame" size={13} /> {streak(h.days)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="card__foot">
            <button className="btn btn--primary" onClick={() => (f.running ? go('focus') : (timer.start(), go('focus')))}>
              <Icon name={f.running ? 'focus' : 'play'} /> {f.running ? 'Ver sesión de enfoque' : 'Empezar a concentrarme'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
