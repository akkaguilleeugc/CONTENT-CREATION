import { BarChart3, CalendarCheck, CheckSquare, Clapperboard, Dumbbell, HeartPulse, LayoutGrid, Minimize2, Monitor, NotebookPen, Settings as SettingsIcon, Sparkles, Timer, Workflow } from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { useAssistant } from './assistant';
import { BrandMark, Wordmark } from './components/Brand';
import { ExportsPanel } from './components/Exports';
import { CustomCursor, PointerGlow } from './components/PointerFX';
import { useKroopy } from './kroopy';
import Content from './pages/Content';
import KHabits from './pages/KHabits';
import KTasks from './pages/KTasks';
import { Mascot } from './components/Mascot';
import { statusLabel } from './components/Core';
import { fmt, useFocus } from './focus';
import Assistant from './pages/Assistant';
import Focus from './pages/Focus';
import Habits from './pages/Habits';
import Home from './pages/Home';
import Notes from './pages/Notes';
import Pc from './pages/Pc';
import Onboarding from './pages/Onboarding';
import Island from './pages/Island';
import Prompter from './pages/Prompter';
import Review from './pages/Review';
import Routines from './pages/Routines';
import Settings from './pages/Settings';
import Tasks from './pages/Tasks';
import Workouts from './pages/Workouts';
import Metrics from './pages/Metrics';
import { buildReview, reviewText } from './review';
import { startMusic } from './music';
import { actions, useData } from './store';
import { uploadLocalGym } from './workouts';

export type Page = 'kroo' | 'home' | 'review' | 'pc' | 'routines' | 'tasks' | 'habits' | 'workouts' | 'content' | 'metrics' | 'focus' | 'notes' | 'settings';

type Item = { id: Page; label: string; icon: ComponentType<{ size?: number }>; key?: string };
const groups: { label: string; items: Item[] }[] = [
  {
    label: 'Asistente',
    items: [
      { id: 'kroo', label: 'KROO', icon: Sparkles, key: '1' },
      { id: 'home', label: 'Hoy', icon: LayoutGrid, key: '2' },
      { id: 'review', label: 'Tu semana', icon: CalendarCheck },
      { id: 'pc', label: 'Tu PC', icon: Monitor, key: '3' },
      { id: 'routines', label: 'Rutinas', icon: Workflow },
    ],
  },
  {
    label: 'Tu día',
    items: [
      { id: 'tasks', label: 'Tareas', icon: CheckSquare, key: '4' },
      { id: 'habits', label: 'Hábitos y gym', icon: HeartPulse, key: '5' },
      { id: 'workouts', label: 'Entrenos', icon: Dumbbell, key: '0' },
      { id: 'content', label: 'Contenido', icon: Clapperboard, key: '6' },
      { id: 'metrics', label: 'Métricas', icon: BarChart3 },
      { id: 'focus', label: 'Enfoque', icon: Timer, key: '7' },
      { id: 'notes', label: 'Notas', icon: NotebookPen, key: '8' },
    ],
  },
];
const all = [...groups.flatMap((g) => g.items), { id: 'settings' as Page, label: 'Ajustes', icon: SettingsIcon, key: '9' }];

/** Contenido necesita tu cuenta de KROOPY (es donde viven tus ideas y vídeos). */
function ContentLocked({ go }: { go: (p: Page) => void }) {
  return (
    <div className="page">
      <section className="card kp-connect kp-connect--big">
        <Clapperboard size={26} />
        <div>
          <h3>Tu contenido vive en KROOPY</h3>
          <p className="muted">
            Conecta tu cuenta y aquí verás tus ideas, el pipeline (guion → grabar → editar → publicar), lo que toca esta semana, y KROO podrá escribir hooks, guiones y
            copys directamente en tus proyectos.
          </p>
        </div>
        <button className="btn btn--lime" onClick={() => go('settings')}>
          Conectar KROOPY
        </button>
      </section>
      <ExportsPanel />
    </div>
  );
}

export default function App() {
  if (typeof location !== 'undefined' && location.hash === '#island') return <Island />;
  if (typeof location !== 'undefined' && location.hash === '#prompter') return <Prompter />;
  return <MainApp />;
}

/** Animación de la ventana principal al abrirse desde la isla (se despliega) y al volver a ella (se pliega). */
function useUnfold() {
  const [anim, setAnim] = useState<'' | 'reveal' | 'collapse'>('');
  useEffect(() => {
    let t = 0;
    const play = (a: 'reveal' | 'collapse', ms: number) => {
      window.clearTimeout(t);
      setAnim(a);
      t = window.setTimeout(() => setAnim(''), ms);
    };
    const offs = [window.kroo?.main.onReveal(() => play('reveal', 700)), window.kroo?.main.onCollapse(() => play('collapse', 600))];
    return () => {
      window.clearTimeout(t);
      offs.forEach((o) => o?.());
    };
  }, []);
  return anim ? `app--${anim}` : '';
}

function MainApp() {
  const data = useData();
  const kp = useKroopy();
  // Al conectar KROOPY, los entrenos y medidas que había en este PC se suben una vez a tu cuenta.
  const kpOn = !!kp.status?.connected && !!kp.snap;
  useEffect(() => {
    if (kpOn) void uploadLocalGym();
  }, [kpOn]);
  const focus = useFocus();
  const a = useAssistant();
  const [page, setPageRaw] = useState<Page>('kroo');
  // «Tu semana» abierta desde el aviso del domingo: empieza en la semana del aviso.
  const [reviewWeek, setReviewWeek] = useState<'this' | 'last' | undefined>();
  // Cambiar de sección con una transición: la página sale y entra suave y la «píldora» del menú se desliza
  // hasta la sección nueva (View Transitions de Chromium).
  const setPage = (p: Page, week?: 'this' | 'last') => {
    const apply = () => {
      setReviewWeek(week);
      setPageRaw(p);
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
    doc.startViewTransition(() => flushSync(apply));
  };
  const [keyReady, setKeyReady] = useState<boolean | null>(null);
  const [hotkey, setHotkey] = useState('Alt+K');
  const unfold = useUnfold();
  const [settingsFocus, setSettingsFocus] = useState<string | undefined>();

  // Ir a una página (y, en Ajustes, a una sección concreta).
  const go = (p: Page, section?: string) => {
    setPage(p);
    if (p === 'settings' && section) {
      setSettingsFocus(undefined);
      window.setTimeout(() => setSettingsFocus(section), 60);
    }
  };
  // Lo que suena en el PC (para Inicio y para que KROO pueda decir qué canción es).
  useEffect(startMusic, []);
  // Desde el menú de la isla: «Ajustes de la isla…».
  useEffect(() => window.kroo?.onOpenSettings((section) => go('settings', section)), []);
  // Desde la isla o una notificación: abrir una sección («Ver» en la revisión del domingo…).
  useEffect(
    () =>
      window.kroo?.main.onGo?.((p) => {
        const [name, arg] = p.split(':');
        // «content:export» (desde la isla): la página abre el último vídeo exportado.
        if (arg && arg !== 'this' && arg !== 'last') {
          sessionStorage.setItem('kroo.pageArg', p);
          window.setTimeout(() => window.dispatchEvent(new CustomEvent('kroo:page-arg', { detail: arg })), 80);
        }
        setPage(name as Page, arg === 'this' || arg === 'last' ? arg : undefined);
      }),
    [],
  );
  // Revisión del domingo sin isla: solo la notificación (al pulsarla se abre «Tu semana»).
  useEffect(
    () =>
      window.kroo?.onReview?.(() => {
        window.kroo?.notify('Tu revisión semanal', reviewText(buildReview('this')), 'review:this');
      }),
    [],
  );
  // Ideas guardadas con el atajo cuando no hay KROOPY: van a Notas.
  useEffect(
    () =>
      window.kroo?.idea?.onNote(({ title, body }) => {
        const id = actions.addNote();
        actions.editNote(id, { title, body });
      }),
    [],
  );

  const refreshKey = () => window.kroo?.key.status().then((s) => setKeyReady(s.configured));
  useEffect(() => {
    refreshKey();
    window.kroo?.mainSettings().then((s) => setHotkey(s.hotkey));
  }, [page]);

  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme;
  }, [data.settings.theme]);

  // Atajos: Ctrl+1…9 para cambiar de sección.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const item = all.find((n) => n.key && n.key === e.key);
      if (item) {
        e.preventDefault();
        setPage(item.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!data.onboarded)
    return (
      <div className={unfold}>
        <CustomCursor />
        <Onboarding onDone={refreshKey} />
      </div>
    );

  const snap = kp.snap;
  const pending = snap
    ? snap.tasks.filter((t) => t.status !== 'done' && (t.myDay === snap.today || (!!t.dueDate && t.dueDate <= snap.today))).length
    : data.tasks.filter((t) => !t.done).length;
  const gymDue = !!snap?.habits.some((h) => h.gym && h.stats.scheduledToday && !h.stats.todayDone);
  const NavItem = ({ n }: { n: Item }) => (
    <button className={`nav__item ${page === n.id ? 'nav__item--active' : ''}`} onClick={() => page !== n.id && setPage(n.id)} title={n.key ? `${n.label} (Ctrl+${n.key})` : n.label}>
      {page === n.id && <span className="nav__pill" aria-hidden />}
      <n.icon size={18} />
      <span>{n.label}</span>
      {n.id === 'tasks' && pending > 0 && <span className="nav__count" title={snap ? 'Para hoy' : 'Pendientes'}>{pending}</span>}
      {n.id === 'habits' && gymDue && <span className="nav__count nav__count--live" title="Hoy toca gym">gym</span>}
      {n.id === 'focus' && focus.running && <span className="nav__count nav__count--live">{fmt(focus.remaining)}</span>}
      {n.id === 'kroo' && a.status !== 'idle' && <span className="nav__live" title={statusLabel[a.status]} />}
    </button>
  );

  return (
    <div className={`app ${unfold}`}>
      <PointerGlow />
      <CustomCursor />
      <aside className="sidebar">
        <div className="brand">
          <BrandMark size={40} />
          <div className="brand__text">
            <Wordmark height={24} />
            <span className="brand__tag">
              tu <em>asistente</em>
            </span>
          </div>
        </div>
        <div className="sidebar__actions">
          <button className="btn btn--primary btn--block" onClick={() => window.kroo?.summon()} title={`También desde cualquier sitio: ${hotkey}${data.settings.wakeWord ? ' o diciendo «KROO»' : ''}`}>
            <Sparkles size={16} /> Hablar con KROO <span className="kbd">{hotkey}</span>
          </button>
          <button className="btn btn--soft btn--icon" onClick={() => window.kroo?.main.collapse()} title="Volver a la isla (la ventana se recoge arriba)" aria-label="Volver a la isla">
            <Minimize2 size={16} />
          </button>
        </div>
        <nav className="nav">
          {groups.map((g) => (
            <div className="nav__group" key={g.label}>
              <div className="nav__label">{g.label}</div>
              {g.items.map((n) => (
                <NavItem key={n.id} n={n} />
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar__foot">
          <NavItem n={all[all.length - 1]} />
          <div className="me">
            <Mascot size={34} state={a.status === 'idle' ? 'idle' : 'thinking'} settleAfterMs={4000} />
            <div>
              <div className="me__name">{data.settings.name || 'Tú'}</div>
              <div className="me__status">
                <span className={`dot ${keyReady ? 'dot--on' : ''}`} /> {keyReady ? 'Cerebro conectado' : 'Sin cerebro conectado'}
              </div>
              <button className="me__status me__kroopy" onClick={() => setPage('settings')} title={kp.status?.connected ? kp.status.email : 'Conecta tu cuenta de KROOPY'}>
                <span className={`dot ${kp.status?.connected ? 'dot--on' : kp.status?.expired ? 'dot--warn' : ''}`} />{' '}
                {kp.status?.connected ? (kp.status.syncing ? 'KROOPY · sincronizando' : 'KROOPY conectado') : kp.status?.expired ? 'KROOPY: entra de nuevo' : 'KROOPY sin conectar'}
              </button>
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        {page === 'kroo' && <Assistant go={setPage} keyReady={keyReady} hotkey={hotkey} />}
        {page === 'home' && <Home go={setPage} />}
        {page === 'review' && <Review key={reviewWeek ?? 'auto'} go={setPage} week={reviewWeek} />}
        {page === 'pc' && <Pc go={go} />}
        {page === 'routines' && <Routines />}
        {page === 'tasks' && (snap ? <KTasks /> : <Tasks />)}
        {page === 'habits' && (snap ? <KHabits go={setPage} /> : <Habits />)}
        {page === 'workouts' && <Workouts />}
        {page === 'metrics' && <Metrics go={setPage} />}
        {page === 'content' && (snap ? <Content go={setPage} /> : <ContentLocked go={setPage} />)}
        {page === 'focus' && <Focus />}
        {page === 'notes' && <Notes />}
        {page === 'settings' && <Settings onKeyChange={refreshKey} onHotkey={setHotkey} focusSection={settingsFocus} />}
      </main>
    </div>
  );
}
