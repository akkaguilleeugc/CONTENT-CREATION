// Tareas de KROOPY dentro de KROO (cuando has iniciado sesión).
import { ExternalLink, Repeat, Sun, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { celebrateAt } from '../celebrate';
import { CATEGORY, dueLabel, kroopyOp, kroopyOn, openKroopy, PRIO, useKroopy } from '../kroopy';
import { react } from '../mood';

type Filter = 'hoy' | 'pendientes' | 'semana' | 'hechas';

export function KTaskRow({ task, today, compact }: { task: KroopyTask; today: string; compact?: boolean }) {
  const done = task.status === 'done';
  const overdue = !done && !!task.dueDate && task.dueDate < today;
  const myDay = task.myDay === today;
  const p = PRIO[task.priority] ?? PRIO.medium;
  return (
    <li className={`row ${done ? 'row--done' : ''}`}>
      <button
        className={`check ${done ? 'is-on' : ''}`}
        aria-label={done ? 'Marcar como pendiente' : 'Completar tarea'}
        disabled={!kroopyOn()}
        onClick={() => {
          void kroopyOp('task.done', { id: task.id, done: !done });
          if (!done) {
            react('celebrate');
            celebrateAt();
          }
        }}
      >
        {done && <Icon name="check" size={14} />}
      </button>
      <span className={`row__title ${done ? 'is-done' : ''}`} title={task.description || undefined}>
        {task.title}
        {task.subtasks > 0 && (
          <em className="muted small">
            {' '}
            · {task.subtasksDone}/{task.subtasks}
          </em>
        )}
      </span>
      {task.recurrence && task.recurrence !== 'none' && (
        <span className="kp-ico" title="Se repite">
          <Repeat size={13} />
        </span>
      )}
      {task.dueDate && (
        <span className={`chip ${overdue ? 'chip--late' : ''}`}>
          {overdue ? `Vencida · ${dueLabel(task.dueDate, today)}` : dueLabel(task.dueDate, today)}
          {task.dueTime ? ` · ${task.dueTime}` : ''}
        </span>
      )}
      {!compact && <span className="chip kp-cat">{CATEGORY[task.category] ?? task.category}</span>}
      <span className={`chip ${p.chip}`}>{p.label}</span>
      {!compact && !done && (
        <button
          className={`btn btn--icon btn--ghost ${myDay ? 'kp-on' : ''}`}
          aria-label={myDay ? 'Quitar de Mi día' : 'Añadir a Mi día'}
          title={myDay ? 'Quitar de Mi día' : 'Añadir a Mi día'}
          disabled={!kroopyOn()}
          onClick={() => void kroopyOp('task.update', { id: task.id, patch: { myDay: !myDay } })}
        >
          <Sun size={15} />
        </button>
      )}
      {!compact && (
        <button
          className="btn btn--icon btn--ghost"
          aria-label="Eliminar tarea"
          disabled={!kroopyOn()}
          onClick={() => confirm(`¿Borrar «${task.title}» de KROOPY?`) && void kroopyOp('task.remove', { id: task.id })}
        >
          <Trash2 size={15} />
        </button>
      )}
    </li>
  );
}

export const sortTasks = (a: KroopyTask, b: KroopyTask) =>
  Number(a.status === 'done') - Number(b.status === 'done') ||
  String(a.dueDate ?? '9999').localeCompare(String(b.dueDate ?? '9999')) ||
  String(a.dueTime ?? '99').localeCompare(String(b.dueTime ?? '99')) ||
  (PRIO[a.priority]?.rank ?? 2) - (PRIO[b.priority]?.rank ?? 2);

export default function KTasks() {
  const { snap } = useKroopy();
  const [filter, setFilter] = useState<Filter>('hoy');
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [prio, setPrio] = useState<KroopyPriority>('medium');
  const [cat, setCat] = useState('content');
  if (!snap) return null;
  const today = snap.today;
  const week = new Date();
  week.setDate(week.getDate() + 7);
  const weekStr = `${week.getFullYear()}-${String(week.getMonth() + 1).padStart(2, '0')}-${String(week.getDate()).padStart(2, '0')}`;

  const open = snap.tasks.filter((t) => t.status !== 'done');
  const groups: Record<Filter, KroopyTask[]> = {
    hoy: open.filter((t) => t.myDay === today || (!!t.dueDate && t.dueDate <= today)),
    pendientes: open,
    semana: open.filter((t) => !!t.dueDate && t.dueDate <= weekStr),
    hechas: snap.tasks.filter((t) => t.status === 'done').sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt))),
  };
  const list = filter === 'hechas' ? groups.hechas.slice(0, 60) : [...groups[filter]].sort(sortTasks);
  const labels: Record<Filter, string> = { hoy: 'Hoy y Mi día', pendientes: 'Pendientes', semana: 'Esta semana', hechas: 'Hechas' };

  return (
    <div className="page">
      <PageHead
        title="Tareas"
        sub="Tus tareas de KROOPY. Lo que hagas aquí se ve al momento en KROOPY (y en tu móvil)."
        right={
          <button className="btn btn--soft" onClick={() => openKroopy('/tasks')}>
            <ExternalLink size={15} /> Abrir en KROOPY
          </button>
        }
      />

      <form
        className="card addbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          void kroopyOp('task.add', { title, dueDate: due || (filter === 'hoy' ? today : undefined), priority: prio, category: cat });
          setTitle('');
          setDue('');
        }}
      >
        <input className="addbar__title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nueva tarea en KROOPY…" disabled={!kroopyOn()} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoría">
          {Object.entries(CATEGORY).map(([id, l]) => (
            <option key={id} value={id}>
              {l}
            </option>
          ))}
        </select>
        <select value={prio} onChange={(e) => setPrio(e.target.value as KroopyPriority)} aria-label="Prioridad">
          {(['urgent', 'high', 'medium', 'low'] as KroopyPriority[]).map((p) => (
            <option key={p} value={p}>
              {PRIO[p].label}
            </option>
          ))}
        </select>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Fecha" />
        <button className="btn btn--primary" type="submit" disabled={!kroopyOn()}>
          <Icon name="plus" /> Añadir
        </button>
      </form>

      <div className="tabs">
        {(Object.keys(labels) as Filter[]).map((f) => (
          <button key={f} className={`tab ${filter === f ? 'is-active' : ''}`} onClick={() => setFilter(f)}>
            {labels[f]} <span className="tab__count">{groups[f].length}</span>
          </button>
        ))}
      </div>

      <section className="card">
        {list.length === 0 ? (
          <p className="empty">{filter === 'hechas' ? 'Aún no hay tareas hechas.' : filter === 'hoy' ? 'Nada para hoy. ¿Le pides a KROO que te planifique el día?' : '¡Todo despejado!'}</p>
        ) : (
          <ul className="list">
            {list.map((t) => (
              <KTaskRow key={t.id} task={t} today={today} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
