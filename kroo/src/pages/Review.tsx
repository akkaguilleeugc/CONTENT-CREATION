// «Tu semana»: la revisión de los domingos. Qué ha ido bien, qué viene y tu foco para la siguiente.
import { CalendarClock, Check, Dumbbell, Flag, Lightbulb, ListChecks, Mic, NotebookPen, Send, Sparkles, Trophy } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import type { Page } from '../App';
import { ask } from '../assistant';
import { PageHead } from '../components/Brand';
import { CountUp } from '../components/CountUp';
import { useGcal } from '../gcal';
import { kroopyOn, useKroopy } from '../kroopy';
import { buildReview, defaultWeek, reviewText, type NextItem, type Which } from '../review';
import { actions, update, useData, type WeekNote } from '../store';
import { fmtBigKg, parseDay } from '../workouts';

const KIND: Record<NextItem['kind'], string> = { grabar: 'Grabar', editar: 'Editar', publicar: 'Publicar', evento: 'Evento', google: 'Google', tarea: 'Tarea' };
const dayTitle = (k: string) => {
  const s = parseDay(k).toLocaleDateString('es', { weekday: 'long', day: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const short = (k: string) => parseDay(k).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');

function Win({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="rv-win">
      <span className="rv-win__icon" aria-hidden>
        {icon}
      </span>
      <div>{children}</div>
    </li>
  );
}

function setNote(week: string, patch: Partial<WeekNote>) {
  update((d) => ({ ...d, reviews: { ...d.reviews, [week]: { good: '', improve: '', focus: '', ...(d.reviews[week] as WeekNote | undefined), ...patch } } }));
}

export default function Review({ go, week }: { go: (p: Page) => void; week?: Which }) {
  const data = useData();
  const { snap } = useKroopy();
  const cal = useGcal();
  const [which, setWhich] = useState<Which>(week ?? defaultWeek());
  const r = useMemo(() => buildReview(which), [which, data, snap, cal]);
  const note: WeekNote = data.reviews[r.start] ?? { good: '', improve: '', focus: '' };
  const [saved, setSaved] = useState<string>('');

  const nextMonday = r.next.start;
  const byDay = useMemo(() => {
    const m = new Map<string, NextItem[]>();
    for (const i of r.next.items) m.set(i.date, [...(m.get(i.date) ?? []), i]);
    return [...m.entries()];
  }, [r]);

  const saveToNotes = () => {
    const title = `Revisión · semana del ${short(r.start)}`;
    const body = [
      note.good && `Lo mejor:\n${note.good}`,
      note.improve && `Qué mejorar:\n${note.improve}`,
      note.focus && `Mi foco para la semana que viene:\n${note.focus}`,
      `En números: ${reviewText(r)}`,
    ]
      .filter(Boolean)
      .join('\n\n');
    let id = note.noteId && data.notes.some((n) => n.id === note.noteId) ? note.noteId : '';
    if (!id) id = actions.addNote();
    actions.editNote(id, { title, body });
    setNote(r.start, { noteId: id, savedAt: Date.now() });
    setSaved('Guardado en Notas.');
  };

  const focusTask = async () => {
    const title = note.focus.trim().split('\n')[0].slice(0, 200);
    if (!title) return;
    if (kroopyOn()) {
      const res = await window.kroo?.kroopy.op('task.add', { title, dueDate: nextMonday, priority: 'high', description: `Foco de la semana del ${short(nextMonday)} (revisión semanal de KROO).` });
      if (!res?.ok) return setSaved(res?.error ?? 'No se pudo crear la tarea en KROOPY.');
      setNote(r.start, { taskId: res.id });
      setSaved(`Tarea creada en KROOPY para el lunes ${parseDay(nextMonday).getDate()}.`);
    } else {
      actions.addTask(title, 'alta', nextMonday);
      setNote(r.start, { taskId: 'local' });
      setSaved(`Tarea creada para el lunes ${parseDay(nextMonday).getDate()}.`);
    }
  };

  const wins = [
    ...r.workouts.records.slice(0, 3).map((x, i) => (
      <Win key={`r${i}`} icon={<Trophy size={15} />}>
        <b>Récord en {x.exercise.toLowerCase()}</b>
        <span className="muted"> · {x.text}</span>
      </Win>
    )),
    ...(r.content.published.length
      ? [
          <Win key="pub" icon={<Send size={15} />}>
            <b>{r.content.published.length === 1 ? 'Publicaste' : `Publicaste ${r.content.published.length} vídeos`}</b>
            <span className="muted">
              {r.content.published.length === 1 ? ' ' : ' · '}
              {r.content.published.map((p) => `«${p.title}»`).join(', ')}
            </span>
          </Win>,
        ]
      : []),
    ...(r.tasks.done.length
      ? [
          <Win key="tasks" icon={<ListChecks size={15} />}>
            <b>{r.tasks.done.length === 1 ? '1 tarea hecha' : `${r.tasks.done.length} tareas hechas`}</b>
            <span className="muted">
              {' '}
              · {r.tasks.done.slice(0, 3).join(', ')}
              {r.tasks.done.length > 3 ? ` y ${r.tasks.done.length - 3} más` : ''}
            </span>
          </Win>,
        ]
      : []),
    ...(r.workouts.days
      ? [
          <Win key="wk" icon={<Dumbbell size={15} />}>
            <b>{r.workouts.days === 1 ? '1 día de entreno apuntado' : `${r.workouts.days} días de entreno apuntados`}</b>
            <span className="muted">
              {' '}
              · {fmtBigKg(r.workouts.kg)} movidos en {r.workouts.sets} series
            </span>
          </Win>,
        ]
      : []),
    ...(r.content.ideas
      ? [
          <Win key="ideas" icon={<Lightbulb size={15} />}>
            <b>{r.content.ideas === 1 ? '1 idea nueva' : `${r.content.ideas} ideas nuevas`}</b>
            <span className="muted"> en KROOPY</span>
          </Win>,
        ]
      : []),
    ...(r.content.moved.length
      ? [
          <Win key="moved" icon={<Sparkles size={15} />}>
            <b>{r.content.moved.length === 1 ? '1 vídeo avanzó' : `${r.content.moved.length} vídeos avanzaron`}</b>
            <span className="muted"> · {r.content.moved.slice(0, 3).map((t) => `«${t}»`).join(', ')}</span>
          </Win>,
        ]
      : []),
  ];

  return (
    <div className="page">
      <PageHead
        title="Tu semana"
        sub={`${r.label} · ${r.live ? 'en curso' : 'terminada'}. Mira cómo ha ido y elige tu foco para la siguiente.`}
        right={
          <div className="rv-head">
            <div className="seg" role="group" aria-label="Semana">
              <button type="button" className={which === 'this' ? 'is-active' : ''} onClick={() => setWhich('this')}>
                Esta semana
              </button>
              <button type="button" className={which === 'last' ? 'is-active' : ''} onClick={() => setWhich('last')}>
                La pasada
              </button>
            </div>
            <button
              className="btn btn--primary"
              onClick={() => {
                go('kroo');
                void ask(
                  `Hazme la revisión de ${which === 'last' ? 'la semana pasada' : 'esta semana'} con weekly_review: qué ha ido bien, qué mejoraría y un foco concreto para la siguiente. Breve y con ánimo.`,
                  { voice: true },
                );
              }}
            >
              <Mic size={15} /> Coméntamela, KROO
            </button>
          </div>
        }
      />

      <section className="stats stats--4">
        <button className="stat" onClick={() => go('tasks')}>
          <span className="stat__value">
            <CountUp value={r.tasks.done.length} />
          </span>
          <span className="stat__label">tareas hechas</span>
          <span className="stat__sub">{r.tasks.overdue.length ? `${r.tasks.overdue.length} ${r.tasks.overdue.length === 1 ? "atrasada" : "atrasadas"}` : `${r.tasks.open} ${r.tasks.open === 1 ? "abierta" : "abiertas"}`}</span>
        </button>
        <button className="stat" onClick={() => go(r.gym ? 'habits' : 'workouts')}>
          <span className="stat__value">
            <CountUp value={r.gym ? r.gym.done : r.workouts.days} />
            {r.gym && r.gym.planned ? `/${r.gym.planned}` : ''}
          </span>
          <span className="stat__label">{r.gym ? 'días de gym' : 'días de entreno'}</span>
          <span className="stat__sub">{r.gym?.streak ? `racha: ${r.gym.streak}` : r.workouts.kg ? `${fmtBigKg(r.workouts.kg)} movidos` : 'constancia'}</span>
        </button>
        <button className="stat" onClick={() => go('content')}>
          <span className="stat__value">
            <CountUp value={r.content.published.length} />
          </span>
          <span className="stat__label">{r.content.published.length === 1 ? 'vídeo publicado' : 'vídeos publicados'}</span>
          <span className="stat__sub">{r.source === 'kroopy' ? `${r.content.ideas} ideas nuevas` : 'conecta KROOPY'}</span>
        </button>
        <button className="stat" onClick={() => go('focus')}>
          <span className="stat__value">
            <CountUp value={r.minutes} />
          </span>
          <span className="stat__label">minutos creando</span>
          <span className="stat__sub">{r.minutes >= 60 ? `${Math.floor(r.minutes / 60)} h ${r.minutes % 60} min` : r.source === 'kroopy' ? 'en KROOPY' : 'en enfoque'}</span>
        </button>
      </section>

      <div className="rv-grid">
        <section className="card">
          <div className="card__head">
            <h2>Lo mejor de la semana</h2>
          </div>
          {wins.length ? <ul className="rv-wins">{wins}</ul> : <p className="empty">{r.live ? 'Aún no hay nada que contar esta semana. ¡A por ello!' : 'Esa semana no hubo movimiento. Esta toca remontar.'}</p>}
          {(r.habits.length > 0 || r.goals.length > 0) && (
            <div className="rv-meters">
              {r.goals.map((g) => (
                <div key={g.title} className="rv-meter" title={`${g.pct} %`}>
                  <span className="rv-meter__label">
                    <Flag size={13} /> {g.title}
                  </span>
                  <span className="rv-meter__track" aria-hidden>
                    <span style={{ width: `${Math.min(100, g.pct)}%` }} />
                  </span>
                  <span className="rv-meter__val">{g.pct} %</span>
                </div>
              ))}
              {r.habits.map((h) => (
                <div key={h.name} className="rv-meter">
                  <span className="rv-meter__label">{h.name}</span>
                  <span className="rv-meter__track" aria-hidden>
                    <span style={{ width: `${Math.min(100, (h.done / Math.max(1, h.planned)) * 100)}%` }} />
                  </span>
                  <span className="rv-meter__val">
                    {h.done}/{h.planned}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <h2>La semana que viene</h2>
            <span className="muted small">
              {short(r.next.start)} – {short(r.next.end)}
            </span>
          </div>
          {r.next.gymPlanned > 0 && (
            <p className="rv-gym">
              <Dumbbell size={15} /> Gym: {r.next.gymPlanned} {r.next.gymPlanned === 1 ? 'día previsto' : 'días previstos'}
            </p>
          )}
          {byDay.length ? (
            <ul className="rv-next">
              {byDay.map(([day, items]) => (
                <li key={day}>
                  <span className="rv-next__day">{dayTitle(day)}</span>
                  <ul>
                    {items.map((i, k) => (
                      <li key={k}>
                        <span className={`chip rv-kind rv-kind--${i.kind}`}>{KIND[i.kind]}</span>
                        <span className="rv-next__title">{i.title}</span>
                        {i.time && <span className="muted small">{i.time}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Nada con fecha todavía. Buen momento para planificar qué grabas y cuándo publicas.</p>
          )}
          {r.tasks.overdue.length > 0 && (
            <div className="rv-overdue">
              <span className="kicker">
                <CalendarClock size={13} /> Se quedaron pendientes
              </span>
              <ul>
                {r.tasks.overdue.slice(0, 5).map((t, i) => (
                  <li key={i}>
                    <span>{t.title}</span>
                    <span className="muted small">{short(t.due)}</span>
                  </li>
                ))}
              </ul>
              {r.tasks.overdue.length > 5 && <p className="muted small">y {r.tasks.overdue.length - 5} más</p>}
            </div>
          )}
        </section>
      </div>

      <section className="card rv-reflect">
        <div className="card__head">
          <div>
            <h2>Tu reflexión</h2>
            <p className="muted small">Tres minutos. Se guarda solo en este PC; puedes pasarla a Notas.</p>
          </div>
        </div>
        <div className="rv-fields">
          <label className="field">
            <span>¿Qué ha ido bien?</span>
            <textarea rows={4} value={note.good} maxLength={2000} onChange={(e) => setNote(r.start, { good: e.target.value })} placeholder="Lo que quieres repetir" />
          </label>
          <label className="field">
            <span>¿Qué mejorarías?</span>
            <textarea rows={4} value={note.improve} maxLength={2000} onChange={(e) => setNote(r.start, { improve: e.target.value })} placeholder="Sin culpas: qué cambiarías" />
          </label>
          <label className="field">
            <span>Tu foco para la semana que viene</span>
            <textarea rows={4} value={note.focus} maxLength={2000} onChange={(e) => setNote(r.start, { focus: e.target.value })} placeholder="Una sola cosa que, si la haces, la semana habrá merecido la pena" />
          </label>
        </div>
        <div className="rv-actions">
          {saved && (
            <span className="rv-saved" role="status">
              <Check size={14} /> {saved}
            </span>
          )}
          <span className="isle__fill" />
          <button className="btn btn--soft" disabled={!note.focus.trim() || !!note.taskId} onClick={() => void focusTask()} title="Una tarea de prioridad alta para el lunes">
            <Flag size={15} /> {note.taskId ? 'Foco ya en tus tareas' : 'Convertir el foco en tarea'}
          </button>
          <button className="btn btn--lime" disabled={!(note.good || note.improve || note.focus).trim()} onClick={saveToNotes}>
            <NotebookPen size={15} /> {note.noteId ? 'Actualizar en Notas' : 'Guardar en Notas'}
          </button>
        </div>
      </section>
    </div>
  );
}
