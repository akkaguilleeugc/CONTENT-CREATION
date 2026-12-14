import { CheckSquare, HeartPulse, LayoutGrid, Minimize2, NotebookPen, Settings as SettingsIcon, Sparkles, Timer } from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { useAssistant } from './assistant';
import { BrandMark, Wordmark } from './components/Brand';
import { Mascot } from './components/Mascot';
import { statusLabel } from './components/Core';
import { fmt, useFocus } from './focus';
import Assistant from './pages/Assistant';
import Focus from './pages/Focus';
import Habits from './pages/Habits';
import Home from './pages/Home';
import Notes from './pages/Notes';
import Onboarding from './pages/Onboarding';
import Island from './pages/Island';
import Settings from './pages/Settings';
import Tasks from './pages/Tasks';
import { useData } from './store';

export type Page = 'kroo' | 'home' | 'tasks' | 'habits' | 'focus' | 'notes' | 'settings';

type Item = { id: Page; label: string; icon: ComponentType<{ size?: number }>; key: string };
const groups: { label: string; items: Item[] }[] = [
  {
    label: 'Asistente',
    items: [
      { id: 'kroo', label: 'KROO', icon: Sparkles, key: '1' },
      { id: 'home', label: 'Panel', icon: LayoutGrid, key: '2' },
    ],
  },
  {
    label: 'Productividad',
    items: [
      { id: 'tasks', label: 'Tareas', icon: CheckSquare, key: '3' },
      { id: 'habits', label: 'Hábitos', icon: HeartPulse, key: '4' },
      { id: 'focus', label: 'Enfoque', icon: Timer, key: '5' },
      { id: 'notes', label: 'Notas', icon: NotebookPen, key: '6' },
    ],
  },
];
const all = [...groups.flatMap((g) => g.items), { id: 'settings' as Page, label: 'Ajustes', icon: SettingsIcon, key: '7' }];

export default function App() {
  if (typeof location !== 'undefined' && location.hash === '#island') return <Island />;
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
  const focus = useFocus();
  const a = useAssistant();
  const [page, setPage] = useState<Page>('kroo');
  const [keyReady, setKeyReady] = useState<boolean | null>(null);
  const [hotkey, setHotkey] = useState('Alt+K');
  const unfold = useUnfold();
  const [settingsFocus, setSettingsFocus] = useState<string | undefined>();

  // Desde el menú de la isla: «Ajustes de la isla…».
  useEffect(
    () =>
      window.kroo?.onOpenSettings((section) => {
        setPage('settings');
        setSettingsFocus(undefined);
        window.setTimeout(() => setSettingsFocus(section), 60);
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

  // Atajos: Ctrl+1…7 para cambiar de sección.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const item = all.find((n) => n.key === e.key);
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
        <Onboarding onDone={refreshKey} />
      </div>
    );

  const pending = data.tasks.filter((t) => !t.done).length;
  const NavItem = ({ n }: { n: Item }) => (
    <button className={`nav__item ${page === n.id ? 'nav__item--active' : ''}`} onClick={() => setPage(n.id)} title={`${n.label} (Ctrl+${n.key})`}>
      <n.icon size={18} />
      <span>{n.label}</span>
      {n.id === 'tasks' && pending > 0 && <span className="nav__count">{pending}</span>}
      {n.id === 'focus' && focus.running && <span className="nav__count nav__count--live">{fmt(focus.remaining)}</span>}
      {n.id === 'kroo' && a.status !== 'idle' && <span className="nav__live" title={statusLabel[a.status]} />}
    </button>
  );

  return (
    <div className={`app ${unfold}`}>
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
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        {page === 'kroo' && <Assistant go={setPage} keyReady={keyReady} hotkey={hotkey} />}
        {page === 'home' && <Home go={setPage} />}
        {page === 'tasks' && <Tasks />}
        {page === 'habits' && <Habits />}
        {page === 'focus' && <Focus />}
        {page === 'notes' && <Notes />}
        {page === 'settings' && <Settings onKeyChange={refreshKey} onHotkey={setHotkey} focusSection={settingsFocus} />}
      </main>
    </div>
  );
}
