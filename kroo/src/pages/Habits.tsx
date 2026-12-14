import { useState } from 'react';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { celebrateAt } from '../celebrate';
import { react } from '../mood';
import { actions, addDays, dayKey, streak, useData } from '../store';

const emojis = ['💧', '📚', '🏃', '🧘', '🥗', '😴', '💪', '✍️', '🎸', '🧹', '💊', '🌱'];

export default function Habits() {
  const data = useData();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(emojis[0]);
  const today = dayKey();
  const week = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));

  return (
    <div className="page">
      <PageHead title="Hábitos" sub="Marca cada día lo que cumples y mira cómo crece tu racha." />

      <form
        className="card addbar"
        onSubmit={(e) => {
          e.preventDefault();
          actions.addHabit(name, emoji);
          setName('');
        }}
      >
        <div className="emoji-pick" role="radiogroup" aria-label="Icono del hábito">
          {emojis.map((em) => (
            <button type="button" key={em} role="radio" aria-checked={emoji === em} className={`emoji ${emoji === em ? 'is-on' : ''}`} onClick={() => setEmoji(em)}>
              {em}
            </button>
          ))}
        </div>
        <input className="addbar__title" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuevo hábito (p. ej. Beber 2 L de agua)" />
        <button className="btn btn--primary" type="submit">
          <Icon name="plus" /> Crear
        </button>
      </form>

      {data.habits.length === 0 ? (
        <section className="card">
          <p className="empty">Crea tu primer hábito arriba. Pequeños pasos, todos los días. 🌱</p>
        </section>
      ) : (
        <div className="habits">
          {data.habits.map((h) => {
            const done = h.days.includes(today);
            const s = streak(h.days);
            const last30 = Array.from({ length: 30 }, (_, i) => dayKey(addDays(new Date(), -i))).filter((d) => h.days.includes(d)).length;
            return (
              <section key={h.id} className={`card habit ${done ? 'habit--done' : ''}`}>
                <div className="habit__top">
                  <span className="habit__emoji">{h.emoji}</span>
                  <div className="habit__info">
                    <h3>{h.name}</h3>
                    <span className="muted" title={`${last30} de los últimos 30 días cumplidos`}>
                      <Icon name="flame" size={13} /> Racha: {s} {s === 1 ? 'día' : 'días'} · {last30} en 30 días
                    </span>
                  </div>
                  <button
                    className="btn btn--icon btn--ghost"
                    aria-label="Eliminar hábito"
                    onClick={() => {
                      if (confirm(`¿Eliminar el hábito "${h.name}"?`)) actions.removeHabit(h.id);
                    }}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                <div className="week">
                  {week.map((d) => {
                    const k = dayKey(d);
                    const on = h.days.includes(k);
                    return (
                      <button
                        key={k}
                        className={`day ${on ? 'is-on' : ''} ${k === today ? 'is-today' : ''}`}
                        onClick={() => {
                          actions.toggleHabitDay(h.id, k);
                          if (!on && k === today) {
                            react('celebrate');
                            celebrateAt();
                          }
                        }}
                        title={d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}
                      >
                        <span className="day__name">{d.toLocaleDateString('es', { weekday: 'narrow' })}</span>
                        <span className="day__dot">{on ? <Icon name="check" size={13} /> : d.getDate()}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  className={`btn ${done ? 'btn--soft' : 'btn--primary'} habit__cta`}
                  onClick={() => {
                    actions.toggleHabitDay(h.id);
                    if (!done) {
                      react('celebrate');
                      celebrateAt();
                    }
                  }}
                >
                  <Icon name="check" /> {done ? 'Hecho hoy' : 'Marcar hoy'}
                </button>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
