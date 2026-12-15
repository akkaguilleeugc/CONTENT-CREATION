import { ScrollText } from 'lucide-react';
import { useState } from 'react';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { actions, useData } from '../store';

function when(ts: number) {
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

export default function Notes() {
  const data = useData();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(data.notes[0]?.id ?? null);

  const notes = data.notes
    .filter((n) => (n.title + ' ' + n.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  const note = data.notes.find((n) => n.id === sel) ?? null;

  return (
    <div className="page page--full">
      <PageHead title="Notas" sub="Ideas, apuntes y listas. Se guardan solas mientras escribes." />
      <div className="notes card">
        <aside className="notes__list">
          <div className="notes__tools">
            <div className="search">
              <Icon name="search" size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" />
            </div>
            <button className="btn btn--icon btn--primary" aria-label="Nueva nota" title="Nueva nota" onClick={() => setSel(actions.addNote())}>
              <Icon name="plus" />
            </button>
          </div>
          {notes.length === 0 ? (
            <p className="empty">{data.notes.length === 0 ? 'Aún no hay notas.' : 'Sin resultados.'}</p>
          ) : (
            <ul>
              {notes.map((n) => (
                <li key={n.id}>
                  <button className={`notes__item ${n.id === sel ? 'is-active' : ''}`} onClick={() => setSel(n.id)}>
                    <span className="notes__title">
                      {n.pinned && <Icon name="pin" size={12} />} {n.title || 'Sin título'}
                    </span>
                    <span className="notes__meta">
                      {when(n.updatedAt)} · {n.body.slice(0, 60) || 'Vacía'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
        <section className="notes__editor">
          {note ? (
            <>
              <div className="notes__bar">
                <input className="notes__titleinput" value={note.title} onChange={(e) => actions.editNote(note.id, { title: e.target.value })} placeholder="Título" />
                <button
                  className={`btn btn--icon btn--ghost ${note.pinned ? 'is-on' : ''}`}
                  aria-label={note.pinned ? 'Desfijar' : 'Fijar arriba'}
                  title={note.pinned ? 'Desfijar' : 'Fijar arriba'}
                  onClick={() => actions.editNote(note.id, { pinned: !note.pinned })}
                >
                  <Icon name="pin" size={16} />
                </button>
                <button
                  className="btn btn--icon btn--ghost"
                  aria-label="Leer en el teleprompter"
                  title="Leer en el teleprompter"
                  disabled={!note.body.trim()}
                  onClick={() => void window.kroo?.prompter.open({ title: note.title || 'Nota', sections: [{ label: '', text: note.body }] })}
                >
                  <ScrollText size={16} />
                </button>
                <button
                  className="btn btn--icon btn--ghost"
                  aria-label="Eliminar nota"
                  title="Eliminar nota"
                  onClick={() => {
                    if (confirm('¿Eliminar esta nota?')) {
                      actions.removeNote(note.id);
                      setSel(null);
                    }
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <textarea className="notes__body" value={note.body} onChange={(e) => actions.editNote(note.id, { body: e.target.value })} placeholder="Escribe aquí…" />
            </>
          ) : (
            <div className="notes__empty">
              <p>Elige una nota o crea una nueva.</p>
              <button className="btn btn--primary" onClick={() => setSel(actions.addNote())}>
                <Icon name="plus" /> Nueva nota
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
