import { useState } from 'react';
import type { Page } from '../App';
import { Sparkles } from 'lucide-react';
import { ask } from '../assistant';
import { Icon } from '../components/Icon';
import { Mascot, type MascotState } from '../components/Mascot';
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
  const data = useData();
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
          <span className="stat__value">{open.length}</span>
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
          <span className="stat__value">{focusToday}</span>
          <span className="stat__label">minutos de enfoque</span>
          <span className="stat__sub">{f.running ? `${phaseLabel[f.phase]} · ${fmt(f.remaining)}` : 'hoy'}</span>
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
