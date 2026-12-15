// Contenido: tu pipeline de KROOPY (ideas → guion → grabar → editar → publicar) visto desde KROO.
import { ArrowLeft, ArrowRight, CalendarDays, CalendarPlus, Clapperboard, ExternalLink, Lightbulb, ScrollText, Sparkles, Square, Video, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import type { Page } from '../App';
import { ask } from '../assistant';
import { CountUp } from '../components/CountUp';
import { ExportsPanel } from '../components/Exports';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { celebrateAt } from '../celebrate';
import { gcalBetween, useGcal } from '../gcal';
import { clock, recording, useRecording } from '../recording';
import { dueLabel, kroopyOp, kroopyOn, nextStage, openKroopy, PRIO, STAGES, stageLabel, useKroopy } from '../kroopy';

const COLUMNS: { title: string; stages: KroopyStage[] }[] = [
  { title: 'Preproducción', stages: ['idea', 'planning', 'script', 'ready'] },
  { title: 'Producción', stages: ['recording', 'editing', 'review'] },
  { title: 'Listo para salir', stages: ['scheduled'] },
];

const SCRIPT: { key: keyof KroopyProject['script']; label: string }[] = [
  { key: 'hook', label: 'Hook' },
  { key: 'intro', label: 'Intro' },
  { key: 'body', label: 'Cuerpo' },
  { key: 'keyPoints', label: 'Puntos clave' },
  { key: 'cta', label: 'Llamada a la acción' },
  { key: 'closing', label: 'Cierre' },
];

function addDays(base: string, n: number) {
  const [y, m, d] = base.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

/** Modo grabación: KROO se calla, suelta el micrófono y guarda los avisos para el final. */
function RecButton({ p, small }: { p?: KroopyProject; small?: boolean }) {
  const rec = useRecording();
  const mine = rec.on && (!p || rec.projectId === p.id);
  const size = small ? 'btn--sm' : '';
  if (mine)
    return (
      <button className={`btn btn--rec is-on ${size}`} onClick={() => void recording.stop()} title="Terminar la grabación">
        <Square size={12} fill="currentColor" /> Terminar · {clock(rec.elapsed)}
      </button>
    );
  return (
    <button
      className={`btn btn--rec ${size}`}
      disabled={rec.on}
      title={rec.on ? 'Ya estás grabando otro vídeo' : 'KROO se calla y no escucha mientras grabas'}
      onClick={() => void recording.start(p ? { projectId: p.id, title: p.title, stage: p.stage } : {})}
    >
      <Video size={small ? 14 : 15} /> Modo grabación
    </button>
  );
}

type AgendaItem = { date: string; time?: string; kind: 'grabar' | 'editar' | 'publicar' | 'evento' | 'google'; title: string; projectId?: string };

export function agendaOf(snap: KroopySnapshot, from: string, days: number): AgendaItem[] {
  const to = addDays(from, days - 1);
  const inR = (d?: string) => !!d && d >= from && d <= to;
  const live = snap.projects.filter((p) => p.stage !== 'published');
  const items: AgendaItem[] = [
    ...live.filter((p) => inR(p.recordDate)).map((p) => ({ date: p.recordDate!, kind: 'grabar' as const, title: p.title, projectId: p.id })),
    ...live.filter((p) => inR(p.editDate)).map((p) => ({ date: p.editDate!, kind: 'editar' as const, title: p.title, projectId: p.id })),
    ...live.filter((p) => inR(p.publishDate)).map((p) => ({ date: p.publishDate!, time: p.publishTime, kind: 'publicar' as const, title: p.title, projectId: p.id })),
    ...snap.events.filter((e) => inR(e.date)).map((e) => ({ date: e.date, time: e.startTime, kind: 'evento' as const, title: e.title })),
    // Google Calendar: cada evento en su día (los de varios días, el primer día del rango).
    ...gcalBetween(from, to).map((e) => ({ date: e.date < from ? from : e.date, time: e.startTime, kind: 'google' as const, title: e.title })),
  ];
  return items.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}

export const KIND_LABEL: Record<AgendaItem['kind'], string> = { grabar: 'Grabar', editar: 'Editar', publicar: 'Publicar', evento: 'Evento', google: 'Google' };

function PlatformDots({ ids, platforms }: { ids: string[]; platforms: KroopySnapshot['platforms'] }) {
  if (!ids.length) return null;
  return (
    <span className="kp-plats">
      {ids.slice(0, 4).map((id) => {
        const p = platforms.find((x) => x.id === id);
        return <i key={id} title={p?.name ?? id} style={{ background: p?.color ?? 'var(--text-3)' }} />;
      })}
    </span>
  );
}

function ProjectDrawer({ p, snap, onClose, go }: { p: KroopyProject; snap: KroopySnapshot; onClose: () => void; go: (pg: Page) => void }) {
  const cal = useGcal();
  const next = nextStage(p.stage);
  const idx = STAGES.findIndex((s) => s.id === p.stage);
  const prev = idx > 0 ? STAGES[idx - 1].id : null;
  const setStage = (stage: KroopyStage) => {
    void kroopyOp('project.stage', { id: p.id, stage });
    if (stage === 'published') celebrateAt();
  };
  const setDate = (key: 'recordDate' | 'editDate' | 'publishDate' | 'publishTime', value: string) =>
    void kroopyOp('project.update', { id: p.id, patch: { [key]: value || null } });
  const tick = (list: 'production' | 'editing', item: string, done: boolean) => void kroopyOp('project.update', { id: p.id, patch: { checklist: { list, item, done } } });
  const askKroo = (q: string) => {
    go('kroo');
    void ask(q);
  };
  const hasScript = SCRIPT.some((s) => p.script[s.key]?.trim());

  return (
    <aside className="kp-drawer" role="dialog" aria-label={p.title}>
      <div className="kp-drawer__head">
        <span className={`kp-stage kp-stage--${p.stage}`}>{stageLabel(p.stage)}</span>
        <PlatformDots ids={p.platformIds} platforms={snap.platforms} />
        <span className="isle__fill" />
        <button className="btn btn--icon btn--ghost" onClick={() => openKroopy(`/studio/${p.id}`)} title="Abrir en KROOPY" aria-label="Abrir en KROOPY">
          <ExternalLink size={16} />
        </button>
        <button className="btn btn--icon btn--ghost" onClick={onClose} aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>
      <h2 className="kp-drawer__title">{p.title}</h2>
      {p.description && <p className="muted">{p.description}</p>}

      <div className="kp-stagebar">
        {STAGES.map((s, i) => (
          <button key={s.id} className={`${i <= idx ? 'is-past' : ''} ${s.id === p.stage ? 'is-now' : ''}`} title={s.label} disabled={!kroopyOn()} onClick={() => setStage(s.id)}>
            <span />
          </button>
        ))}
      </div>
      <div className="row-btns">
        {prev && (
          <button className="btn btn--soft" disabled={!kroopyOn()} onClick={() => setStage(prev)}>
            <ArrowLeft size={15} /> {stageLabel(prev)}
          </button>
        )}
        {next && (
          <button className="btn btn--primary" disabled={!kroopyOn()} onClick={() => setStage(next)}>
            {stageLabel(next)} <ArrowRight size={15} />
          </button>
        )}
      </div>

      <div className="kp-dates">
        <label>
          <span>Grabar</span>
          <input type="date" value={p.recordDate ?? ''} disabled={!kroopyOn()} onChange={(e) => setDate('recordDate', e.target.value)} />
        </label>
        <label>
          <span>Editar</span>
          <input type="date" value={p.editDate ?? ''} disabled={!kroopyOn()} onChange={(e) => setDate('editDate', e.target.value)} />
        </label>
        <label>
          <span>Publicar</span>
          <input type="date" value={p.publishDate ?? ''} disabled={!kroopyOn()} onChange={(e) => setDate('publishDate', e.target.value)} />
        </label>
        <label>
          <span>Hora</span>
          <input type="time" value={p.publishTime ?? ''} disabled={!kroopyOn()} onChange={(e) => setDate('publishTime', e.target.value)} />
        </label>
      </div>
      {cal.status?.configured && (p.recordDate || p.publishDate) && (
        <div className="kp-cal">
          <span className="muted small">Llevar a Google Calendar:</span>
          {p.recordDate && (
            <button className="btn btn--ghost btn--sm" onClick={() => void window.kroo?.gcal.add({ title: `Grabar: ${p.title}`, date: p.recordDate! })}>
              <CalendarPlus size={14} /> Grabar
            </button>
          )}
          {p.publishDate && (
            <button className="btn btn--ghost btn--sm" onClick={() => void window.kroo?.gcal.add({ title: `Publicar: ${p.title}`, date: p.publishDate!, startTime: p.publishTime || undefined })}>
              <CalendarPlus size={14} /> Publicar
            </button>
          )}
        </div>
      )}

      <div className="kp-ai">
        <button className="btn btn--soft" onClick={() => askKroo(`Escribe 3 hooks potentes para mi vídeo «${p.title}» y guarda el mejor en el guion del proyecto en KROOPY.`)}>
          <Wand2 size={15} /> 3 hooks
        </button>
        <button className="btn btn--soft" onClick={() => askKroo(`${hasScript ? 'Mejora' : 'Escribe'} el guion de mi vídeo «${p.title}» (hook, intro, cuerpo, puntos clave, CTA y cierre) y guárdalo en el proyecto de KROOPY.`)}>
          <Sparkles size={15} /> {hasScript ? 'Mejorar guion' : 'Escribir guion'}
        </button>
        <button className="btn btn--soft" onClick={() => askKroo(`Escribe el copy y los hashtags para publicar «${p.title}» y guárdalos en el proyecto de KROOPY.`)}>
          <Clapperboard size={15} /> Copy y hashtags
        </button>
      </div>

      <div className="kp-h-row">
        <h3 className="kp-h">Guion</h3>
        <div className="kp-h-actions">
          {hasScript && (
            <button className="btn btn--ghost btn--sm" onClick={() => void window.kroo?.prompter.open({ title: p.title, sections: SCRIPT.filter((s) => p.script[s.key]?.trim()).map((s) => ({ label: s.label, text: p.script[s.key] ?? '' })) })}>
              <ScrollText size={15} /> Teleprompter
            </button>
          )}
          <RecButton p={p} small />
        </div>
      </div>
      {hasScript ? (
        <dl className="kp-script">
          {SCRIPT.filter((s) => p.script[s.key]?.trim()).map((s) => (
            <div key={s.key}>
              <dt>{s.label}</dt>
              <dd>{p.script[s.key]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted small">Sin guion todavía. Pídeselo a KROO con los botones de arriba.</p>
      )}

      {(p.publication.caption || p.publication.hashtags) && (
        <>
          <h3 className="kp-h">Publicación</h3>
          {p.publication.caption && <p className="kp-pre">{p.publication.caption}</p>}
          {p.publication.hashtags && <p className="kp-pre kp-tags">{p.publication.hashtags}</p>}
        </>
      )}

      {(['production', 'editing'] as const).map((list) =>
        p[list].length ? (
          <div key={list}>
            <h3 className="kp-h">
              {list === 'production' ? 'Grabación' : 'Edición'} · {p[list].filter((x) => x.done).length}/{p[list].length}
            </h3>
            <ul className="kp-check">
              {p[list].map((x, i) => (
                <li key={i}>
                  <button className={`check ${x.done ? 'is-on' : ''}`} disabled={!kroopyOn()} onClick={() => tick(list, x.label, !x.done)} aria-label={x.label}>
                    {x.done && <Icon name="check" size={13} />}
                  </button>
                  <span className={x.done ? 'is-done' : ''}>{x.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </aside>
  );
}

export default function Content({ go }: { go: (p: Page) => void }) {
  const { snap } = useKroopy();
  useGcal();
  const [idea, setIdea] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  if (!snap) return null;
  const today = snap.today;
  const live = snap.projects.filter((p) => p.stage !== 'published');
  const published30 = snap.projects.filter((p) => p.stage === 'published' && p.publishedAt && p.publishedAt.slice(0, 10) >= addDays(today, -30)).length;
  const inbox = snap.ideas.filter((i) => ['inbox', 'interesting', 'developing', 'ready'].includes(i.status));
  const agenda = agendaOf(snap, today, 7);
  const current = open ? snap.projects.find((p) => p.id === open) : null;
  const sortP = (a: KroopyProject, b: KroopyProject) =>
    String(a.publishDate ?? a.recordDate ?? '9999').localeCompare(String(b.publishDate ?? b.recordDate ?? '9999')) || (PRIO[a.priority]?.rank ?? 2) - (PRIO[b.priority]?.rank ?? 2);

  return (
    <div className={`page page--content ${current ? 'has-drawer' : ''}`}>
      <PageHead
        title="Contenido"
        sub="Tu pipeline de KROOPY: de la idea al vídeo publicado. Pídele a KROO hooks, guiones y copys: los guarda en el proyecto."
        right={
          <div className="kp-head-actions">
            <RecButton />
            <button className="btn btn--soft" onClick={() => openKroopy('/studio')}>
              <ExternalLink size={15} /> Abrir el estudio
            </button>
          </div>
        }
      />

      <section className="stats stats--5">
        <div className="stat">
          <span className="stat__value"><CountUp value={inbox.length} /></span>
          <span className="stat__label">ideas por revisar</span>
        </div>
        <div className="stat">
          <span className="stat__value"><CountUp value={live.filter((p) => ['idea', 'planning', 'script', 'ready'].includes(p.stage)).length} /></span>
          <span className="stat__label">en preproducción</span>
        </div>
        <div className="stat">
          <span className="stat__value"><CountUp value={live.filter((p) => ['recording', 'editing', 'review'].includes(p.stage)).length} /></span>
          <span className="stat__label">en producción</span>
        </div>
        <div className="stat">
          <span className="stat__value"><CountUp value={live.filter((p) => p.stage === 'scheduled').length} /></span>
          <span className="stat__label">programados</span>
        </div>
        <div className="stat">
          <span className="stat__value"><CountUp value={published30} /></span>
          <span className="stat__label">publicados (30 días)</span>
        </div>
      </section>

      <ExportsPanel />

      <div className="grid2 grid2--content">
        <section className="card">
          <div className="card__head">
            <h2>
              <CalendarDays size={16} /> Próximos 7 días
            </h2>
            <button className="link" onClick={() => openKroopy('/calendar')}>
              Calendario
            </button>
          </div>
          {agenda.length === 0 ? (
            <p className="empty">Nada planificado. Pon fechas de grabar y publicar a tus proyectos (o díselo a KROO).</p>
          ) : (
            <ul className="kp-agenda">
              {agenda.map((a, i) => (
                <li key={i} className={a.date === today ? 'is-today' : ''}>
                  <span className="kp-agenda__when">
                    {dueLabel(a.date, today)}
                    {a.time ? ` · ${a.time}` : ''}
                  </span>
                  <span className={`kp-kind kp-kind--${a.kind}`}>{KIND_LABEL[a.kind]}</span>
                  {a.projectId ? (
                    <button className="kp-agenda__title link" onClick={() => setOpen(a.projectId!)}>
                      {a.title}
                    </button>
                  ) : (
                    <span className="kp-agenda__title">{a.title}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card__head">
            <h2>
              <Lightbulb size={16} /> Ideas
            </h2>
            <button className="link" onClick={() => openKroopy('/ideas')}>
              Ver todas
            </button>
          </div>
          <form
            className="quickadd"
            onSubmit={(e) => {
              e.preventDefault();
              if (!idea.trim()) return;
              void kroopyOp('idea.add', { title: idea.trim() });
              setIdea('');
            }}
          >
            <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Apunta una idea y pulsa Enter" disabled={!kroopyOn()} />
            <button className="btn btn--icon btn--primary" type="submit" aria-label="Guardar idea" disabled={!kroopyOn()}>
              <Icon name="plus" />
            </button>
          </form>
          {inbox.length === 0 ? (
            <p className="empty">Sin ideas pendientes. Dile a KROO «apunta una idea: …» cuando se te ocurra algo.</p>
          ) : (
            <ul className="list kp-ideas">
              {inbox.slice(0, 7).map((i) => (
                <li key={i.id} className="row">
                  <span className="row__title" title={i.description || undefined}>
                    {i.favorite ? '★ ' : ''}
                    {i.title}
                  </span>
                  <PlatformDots ids={i.platformIds} platforms={snap.platforms} />
                  <button className="chip-btn" disabled={!kroopyOn()} onClick={() => void kroopyOp('idea.convert', { id: i.id })} title="Crear un proyecto con esta idea">
                    A proyecto <ArrowRight size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="kp-board">
        {COLUMNS.map((col) => {
          const items = live.filter((p) => col.stages.includes(p.stage)).sort(sortP);
          return (
            <section key={col.title} className="kp-col">
              <h3>
                {col.title} <span className="tab__count">{items.length}</span>
              </h3>
              {items.length === 0 && <p className="muted small">Vacío.</p>}
              {items.map((p) => (
                <button key={p.id} className={`kp-card ${open === p.id ? 'is-open' : ''}`} onClick={() => setOpen(p.id === open ? null : p.id)}>
                  <span className="kp-card__top">
                    <span className={`kp-stage kp-stage--${p.stage}`}>{stageLabel(p.stage)}</span>
                    <PlatformDots ids={p.platformIds} platforms={snap.platforms} />
                  </span>
                  <b>{p.title}</b>
                  <span className="kp-card__dates">
                    {p.recordDate && <span>🎥 {dueLabel(p.recordDate, today)}</span>}
                    {p.editDate && <span>✂️ {dueLabel(p.editDate, today)}</span>}
                    {p.publishDate && (
                      <span>
                        🚀 {dueLabel(p.publishDate, today)}
                        {p.publishTime ? ` ${p.publishTime}` : ''}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </section>
          );
        })}
      </div>

      {current && <ProjectDrawer p={current} snap={snap} onClose={() => setOpen(null)} go={go} />}
    </div>
  );
}
