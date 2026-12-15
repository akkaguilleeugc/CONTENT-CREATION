// «Rutinas»: dices una frase («modo grabar») y KROO hace varias cosas seguidas.
import {
  AppWindow,
  ArrowDown,
  ArrowUp,
  BellRing,
  CalendarClock,
  Check,
  Globe,
  ListChecks,
  Lock,
  MessageSquareText,
  Music,
  Pencil,
  Play,
  Plus,
  SquareX,
  Timer,
  Trash2,
  Video,
  Volume2,
  Workflow,
  X,
} from 'lucide-react';
import { useState, type ComponentType, type CSSProperties } from 'react';
import { launchRoutine } from '../assistant';
import { PageHead } from '../components/Brand';
import {
  cleanRoutine,
  describeStep,
  fromTemplate,
  matchRoutine,
  newStep,
  norm,
  removeRoutine,
  saveRoutine,
  STEP_TYPES,
  stepMeta,
  TEMPLATES,
  toggleRoutine,
  useRoutines,
  type Routine,
  type Step,
  type StepResult,
  type StepType,
} from '../routines';
import { uid } from '../store';
import { ago } from './Pc';

const ICON: Record<StepType, ComponentType<{ size?: number }>> = {
  open_app: AppWindow,
  open_web: Globe,
  close_app: SquareX,
  music: Music,
  volume: Volume2,
  focus: Timer,
  recording: Video,
  plan_day: CalendarClock,
  lock: Lock,
  reminder: BellRing,
  say: MessageSquareText,
  summary: ListChecks,
};
const StepIcon = ({ type, size = 15 }: { type: StepType; size?: number }) => {
  const I = ICON[type] ?? Workflow;
  return <I size={size} />;
};

type Prog = Record<number, 'run' | 'ok' | 'fail'>;

function RoutineCard({ r, onEdit }: { r: Routine; onEdit: () => void }) {
  const [prog, setProg] = useState<Prog | null>(null);
  const [fails, setFails] = useState<string[]>([]);
  const [confirmDel, setConfirmDel] = useState(false);
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    setProg({});
    setFails([]);
    const failed: string[] = [];
    await launchRoutine(r, {
      voice: true,
      onStep: (i, res: StepResult | null) => {
        if (res && !res.ok) failed.push(res.text);
        setProg((p) => ({ ...(p ?? {}), [i]: res ? (res.ok ? 'ok' : 'fail') : 'run' }));
      },
    });
    setFails(failed);
    setRunning(false);
    window.setTimeout(() => setProg(null), 6000);
  };
  const said = [r.name, ...r.phrases].filter((p, i, all) => all.findIndex((x) => norm(x) === norm(p)) === i);
  return (
    <article className={`card rt ${r.on ? '' : 'is-off'} ${running ? 'is-running' : ''}`}>
      <header className="rt__head">
        <span className="rt__icon" aria-hidden>
          <Workflow size={18} />
        </span>
        <div className="rt__title">
          <h3>{r.name}</h3>
          <span className="rt__meta">{r.lastRun ? `Última vez ${ago(r.lastRun)}` : 'Aún no la has usado'}</span>
        </div>
        <label className="switch" title={r.on ? 'Activada' : 'Desactivada'}>
          <input type="checkbox" checked={r.on} onChange={(e) => toggleRoutine(r.id, e.target.checked)} aria-label={`Activar ${r.name}`} />
          <span className="switch__track" aria-hidden />
        </label>
      </header>
      <div className="rt__phrases" aria-label="Frases que la lanzan">
        {said.map((p) => (
          <span key={p} className="rt__say">
            «{p}»
          </span>
        ))}
      </div>
      <ol className="rt__steps">
        {r.steps.map((s, i) => (
          <li key={i} className={`rt__step ${prog?.[i] ? `is-${prog[i]}` : ''}`} style={{ '--i': i } as CSSProperties}>
            <span className="rt__dot">{prog?.[i] === 'ok' ? <Check size={13} /> : prog?.[i] === 'fail' ? <X size={13} /> : <StepIcon type={s.type} size={13} />}</span>
            <span className="rt__text">{describeStep(s)}</span>
          </li>
        ))}
      </ol>
      {!!fails.length && !running && (
        <p className="note note--error rt__fail" role="status">
          {fails.join(' · ')}
        </p>
      )}
      <footer className="rt__foot">
        <button className="btn btn--soft btn--sm" onClick={run} disabled={running || !r.steps.length}>
          <Play size={14} /> {running ? 'Haciéndola…' : 'Probar'}
        </button>
        <span className="rt__spacer" />
        {confirmDel ? (
          <>
            <span className="rt__ask">¿Borrarla?</span>
            <button className="btn btn--danger btn--sm" onClick={() => removeRoutine(r.id)}>
              Borrar
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => setConfirmDel(false)}>
              No
            </button>
          </>
        ) : (
          <>
            <button className="icon-btn" title="Editar" aria-label={`Editar ${r.name}`} onClick={onEdit}>
              <Pencil size={15} />
            </button>
            <button className="icon-btn" title="Borrar" aria-label={`Borrar ${r.name}`} onClick={() => setConfirmDel(true)}>
              <Trash2 size={15} />
            </button>
          </>
        )}
      </footer>
    </article>
  );
}

function StepRow({ s, i, n, set, move, drop }: { s: Step; i: number; n: number; set: (s: Step) => void; move: (d: -1 | 1) => void; drop: () => void }) {
  const m = stepMeta(s.type);
  return (
    <li className="rt-row" style={{ '--i': i } as CSSProperties}>
      <span className="rt-row__n">{i + 1}</span>
      <span className="rt-row__icon">
        <StepIcon type={s.type} />
      </span>
      <span className="rt-row__label">{m.label}</span>
      <span className="rt-row__fields">
        {m.actions && (
          <select value={s.action} onChange={(e) => set({ ...s, action: e.target.value })} aria-label={`${m.label}: qué hacer`}>
            {m.actions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        )}
        {m.field === 'text' && (
          <input value={s.text ?? ''} onChange={(e) => set({ ...s, text: e.target.value })} placeholder={m.placeholder} maxLength={s.type === 'open_web' ? 300 : 160} aria-label={m.label} />
        )}
        {(s.type === 'volume' || (s.type === 'focus' && s.action !== 'stop') || s.type === 'reminder') && (
          <span className="rt-row__num">
            <input
              type="number"
              min={s.type === 'volume' ? 0 : 1}
              max={s.type === 'volume' ? 100 : 600}
              value={s.n ?? ''}
              onChange={(e) => set({ ...s, n: e.target.value === '' ? undefined : Number(e.target.value) })}
              aria-label={s.type === 'volume' ? 'Volumen' : 'Minutos'}
            />
            <small>{s.type === 'volume' ? '%' : 'min'}</small>
          </span>
        )}
      </span>
      <span className="rt-row__tools">
        <button className="icon-btn" disabled={i === 0} onClick={() => move(-1)} title="Subir" aria-label="Subir paso">
          <ArrowUp size={14} />
        </button>
        <button className="icon-btn" disabled={i === n - 1} onClick={() => move(1)} title="Bajar" aria-label="Bajar paso">
          <ArrowDown size={14} />
        </button>
        <button className="icon-btn" onClick={drop} title="Quitar" aria-label="Quitar paso">
          <X size={14} />
        </button>
      </span>
    </li>
  );
}

function Editor({ initial, list, onDone }: { initial: Routine | null; list: Routine[]; onDone: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [phrases, setPhrases] = useState(initial?.phrases.join(', ') ?? '');
  const [steps, setSteps] = useState<Step[]>(initial?.steps.map((s) => ({ ...s })) ?? []);
  const [error, setError] = useState('');
  const setAt = (i: number, s: Step) => setSteps((x) => x.map((y, j) => (j === i ? s : y)));
  const move = (i: number, d: -1 | 1) =>
    setSteps((x) => {
      const y = [...x];
      [y[i], y[i + d]] = [y[i + d], y[i]];
      return y;
    });
  const save = () => {
    const c = cleanRoutine({ name, phrases: phrases.split(/[,\n]/), steps });
    if (!c.name) return setError('Ponle un nombre (es también una de las frases que la lanzan).');
    if (!c.steps.length) return setError('Añade al menos un paso (y rellena lo que pide: la app, la web o la frase).');
    const others = list.filter((x) => x.id !== initial?.id);
    const clash = [c.name, ...c.phrases].map((p) => matchRoutine(p, others)).find(Boolean);
    if (clash) return setError(`«${clash.name}» ya usa una de esas frases. Elige otra.`);
    saveRoutine({ ...(initial ?? { id: uid(), on: true, createdAt: Date.now() }), name: c.name, phrases: c.phrases, steps: c.steps });
    onDone();
  };
  return (
    <article className="card rt rt--edit" onKeyDown={(e) => e.key === 'Escape' && onDone()}>
      <h3 className="rt-edit__title">{initial ? `Editar «${initial.name}»` : 'Nueva rutina'}</h3>
      <div className="rt-edit__grid">
        <label className="field">
          <span>Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Modo stream" autoFocus />
        </label>
        <label className="field">
          <span>También se lanza con</span>
          <input value={phrases} onChange={(e) => setPhrases(e.target.value)} placeholder="empieza el directo, a streamear" maxLength={300} />
        </label>
      </div>
      <p className="muted small rt-edit__hint">Separadas por comas. Tienes que decir la frase tal cual: «oye KROO», «por favor» o «ya» no cuentan, pero «modo stream el viernes» no la lanza.</p>
      {steps.length ? (
        <ol className="rt-rows">
          {steps.map((s, i) => (
            <StepRow key={i} s={s} i={i} n={steps.length} set={(x) => setAt(i, x)} move={(d) => move(i, d)} drop={() => setSteps((x) => x.filter((_, j) => j !== i))} />
          ))}
        </ol>
      ) : (
        <p className="empty rt-edit__empty">Aún no hay pasos. Añade el primero abajo.</p>
      )}
      <div className="rt-add">
        <Plus size={15} aria-hidden />
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) setSteps((x) => [...x, newStep(e.target.value as StepType)].slice(0, 12));
            setError('');
          }}
          aria-label="Añadir un paso"
          disabled={steps.length >= 12}
        >
          <option value="">{steps.length >= 12 ? 'Máximo 12 pasos' : 'Añadir un paso…'}</option>
          {STEP_TYPES.map((t) => (
            <option key={t.type} value={t.type}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      {steps.some((s) => s.type === 'close_app') && (
        <p className="muted small">
          Cerrar una app necesita el permiso «Apagar, reiniciar, suspender y cerrar apps» y te pide confirmación cada vez. La música, el volumen y bloquear necesitan «Controlar el PC».
        </p>
      )}
      {steps.some((s) => s.type === 'lock') && <p className="muted small">Bloquear el PC va siempre al final, aunque lo pongas antes.</p>}
      {error && (
        <p className="note note--error" role="alert">
          {error}
        </p>
      )}
      <footer className="rt__foot">
        <span className="rt__spacer" />
        <button className="btn btn--ghost btn--sm" onClick={onDone}>
          Cancelar
        </button>
        <button className="btn btn--lime btn--sm" onClick={save}>
          <Check size={14} /> Guardar
        </button>
      </footer>
    </article>
  );
}

export default function Routines() {
  const list = useRoutines();
  const [editing, setEditing] = useState<string | null>(null);
  const missing = TEMPLATES.filter((t) => !list.some((r) => r.template === t.template || r.name === t.name));
  return (
    <div className="page page--rt">
      <PageHead
        title="Rutinas"
        sub="Di una frase y KROO hace varias cosas seguidas: al instante y sin gastar IA. También vale escribirla en el chat."
        right={
          <button className="btn btn--lime" onClick={() => setEditing('new')} disabled={editing === 'new'}>
            <Plus size={15} /> Nueva rutina
          </button>
        }
      />
      <div className="rt-grid">
        {editing === 'new' && <Editor initial={null} list={list} onDone={() => setEditing(null)} />}
        {list.map((r) => (editing === r.id ? <Editor key={r.id} initial={r} list={list} onDone={() => setEditing(null)} /> : <RoutineCard key={r.id} r={r} onEdit={() => setEditing(r.id)} />))}
      </div>
      {!list.length && editing !== 'new' && <p className="empty">No tienes rutinas. Crea una o empieza con una idea de abajo.</p>}
      {!!missing.length && (
        <section className="rt-ideas">
          <h2 className="rt-ideas__title">Ideas para empezar</h2>
          <div className="rt-ideas__grid">
            {missing.map((t) => (
              <button key={t.template} className="rt-idea" onClick={() => saveRoutine(fromTemplate(t))}>
                <span className="rt-idea__name">
                  <Plus size={14} /> {t.name}
                </span>
                <span className="rt-idea__about">{t.about}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <p className="muted small rt-tip">
        También puedes pedírselo a KROO: «crea una rutina que cuando diga <i>modo stream</i> abra OBS y ponga el volumen al 30».
      </p>
    </div>
  );
}
