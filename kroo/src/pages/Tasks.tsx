import { useState } from 'react';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { celebrateAt } from '../celebrate';
import { react } from '../mood';
import { actions, dayKey, useData, type Priority, type Task } from '../store';

type Filter = 'pendientes' | 'hoy' | 'hechas' | 'todas';

const prioLabel: Record<Priority, string> = { alta: 'Alta', media: 'Media', baja: 'Baja' };

function dueLabel(due: string) {
  const today = dayKey();
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000));
  if (due === today) return 'Hoy';
  if (due === tomorrow) return 'Mañana';
  const [y, m, d] = due.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

export function TaskRow({ task, compact }: { task: Task; compact?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.title);
  const overdue = !task.done && task.due && task.due < dayKey();

  const save = () => {
    const t = text.trim();
    if (t) actions.editTask(task.id, { title: t });
    else setText(task.title);
    setEditing(false);
  };

  return (
    <li className={`row ${task.done ? 'row--done' : ''}`}>
      <button
        className={`check ${task.done ? 'is-on' : ''}`}
        aria-label={task.done ? 'Marcar como pendiente' : 'Completar tarea'}
        onClick={() => {
          actions.toggleTask(task.id);
          if (!task.done) {
            react('celebrate');
            celebrateAt();
          }
        }}
      >
        {task.done && <Icon name="check" size={14} />}
      </button>
      {editing ? (
        <input
          className="row__edit"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') {
              setText(task.title);
              setEditing(false);
            }
          }}
        />
      ) : (
        <span className={`row__title ${task.done ? 'is-done' : ''}`} onDoubleClick={() => !compact && setEditing(true)} title={compact ? undefined : 'Doble clic para editar'}>
          {task.title}
        </span>
      )}
      {task.due && <span className={`chip ${overdue ? 'chip--late' : ''}`}>{overdue ? `Vencida · ${dueLabel(task.due)}` : dueLabel(task.due)}</span>}
      <span className={`chip chip--${task.priority}`}>{prioLabel[task.priority]}</span>
      {!compact && (
        <button className="btn btn--icon btn--ghost" aria-label="Eliminar tarea" onClick={() => actions.removeTask(task.id)}>
          <Icon name="trash" size={16} />
        </button>
      )}
    </li>
  );
}

export default function Tasks() {
  const data = useData();
  const [title, setTitle] = useState('');
  const [prio, setPrio] = useState<Priority>('media');
  const [due, setDue] = useState('');
  const [filter, setFilter] = useState<Filter>('pendientes');
  const today = dayKey();

  const rank = { alta: 0, media: 1, baja: 2 } as const;
  const list = data.tasks
    .filter((t) =>
      filter === 'pendientes' ? !t.done : filter === 'hechas' ? t.done : filter === 'hoy' ? !t.done && !!t.due && t.due <= today : true,
    )
    .sort((a, b) => Number(a.done) - Number(b.done) || rank[a.priority] - rank[b.priority] || (a.due ?? '9999').localeCompare(b.due ?? '9999'));

  const counts = {
    pendientes: data.tasks.filter((t) => !t.done).length,
    hoy: data.tasks.filter((t) => !t.done && t.due && t.due <= today).length,
    hechas: data.tasks.filter((t) => t.done).length,
    todas: data.tasks.length,
  };

  return (
    <div className="page">
      <PageHead title="Tareas" sub="Apunta lo que tienes que hacer, o pídeselo a KROO. Doble clic sobre una tarea para editarla." />

      <form
        className="card addbar"
        onSubmit={(e) => {
          e.preventDefault();
          actions.addTask(title, prio, due);
          setTitle('');
          setDue('');
        }}
      >
        <input className="addbar__title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="¿Qué tienes que hacer?" />
        <select value={prio} onChange={(e) => setPrio(e.target.value as Priority)} aria-label="Prioridad">
          <option value="alta">Prioridad alta</option>
          <option value="media">Prioridad media</option>
          <option value="baja">Prioridad baja</option>
        </select>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Fecha límite" />
        <button className="btn btn--primary" type="submit">
          <Icon name="plus" /> Añadir
        </button>
      </form>

      <div className="tabs">
        {(['pendientes', 'hoy', 'hechas', 'todas'] as Filter[]).map((f) => (
          <button key={f} className={`tab ${filter === f ? 'is-active' : ''}`} onClick={() => setFilter(f)}>
            {f === 'hoy' ? 'Para hoy' : f[0].toUpperCase() + f.slice(1)} <span className="tab__count">{counts[f]}</span>
          </button>
        ))}
        {counts.hechas > 0 && (
          <button className="link tabs__right" onClick={() => actions.clearDone()}>
            Borrar completadas
          </button>
        )}
      </div>

      <section className="card">
        {list.length === 0 ? (
          <p className="empty">{filter === 'hechas' ? 'Todavía no has completado tareas.' : '¡Todo despejado! Añade una tarea arriba.'}</p>
        ) : (
          <ul className="list">
            {list.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
