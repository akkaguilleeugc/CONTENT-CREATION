// «Tu PC»: KROO conectado a tu ordenador. Controles rápidos, notificaciones de Windows, archivos, estado del equipo
// y el registro de todo lo que KROO ha hecho en tu PC. Lo que puede hacer lo decides en Ajustes → Permisos.
import {
  Activity,
  AtSign,
  Bell,
  BellOff,
  Bluetooth,
  Camera,
  Check,
  ClipboardList,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Lightbulb,
  Link2,
  Lock,
  Monitor,
  Moon,
  NotebookPen,
  Pause,
  Power,
  RotateCcw,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sun,
  Trash2,
  Type,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Page } from '../App';
import { PageHead } from '../components/Brand';
import { kroopyOn, kroopyOp, useKroopy } from '../kroopy';
import { actions } from '../store';

export function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

/** Ajustes del proceso principal (permisos incluidos), siempre al día. */
export function useMainSettings() {
  const [m, setM] = useState<KrooMainSettings | null>(null);
  useEffect(() => {
    window.kroo?.mainSettings().then(setM);
    return window.kroo?.onMainSettings((s) => setM(s));
  }, []);
  return m;
}

export const setPerm = (key: KrooPermKey, on: boolean) => window.kroo?.setMainSettings({ perms: { [key]: on } as KrooPerms });

/** Un mensaje corto que aparece y se va (resultado de una acción). */
function useToast() {
  const [toast, setToast] = useState<{ ok: boolean; text: string; id: number } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);
  const show = (r: KrooPcResult | undefined, okText: string) => setToast({ ok: !!r?.ok, text: r?.ok ? okText : String(r?.error ?? 'No se pudo.'), id: Date.now() });
  const node = toast ? (
    <div key={toast.id} className={`pc-toast ${toast.ok ? '' : 'pc-toast--error'}`} role="status">
      {toast.ok ? <Check size={15} /> : <X size={15} />} <span>{toast.text}</span>
    </div>
  ) : null;
  return { show, node };
}

function Ctl({ icon, label, onClick, disabled, title }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean; title?: string }) {
  return (
    <button className="pc-ctl" onClick={onClick} disabled={disabled} title={title ?? label}>
      <span className="pc-ctl__icon">{icon}</span>
      <span className="pc-ctl__label">{label}</span>
    </button>
  );
}

const WIN_PAGES: { id: string; label: string; icon: ReactNode }[] = [
  { id: 'wifi', label: 'Wi-Fi', icon: <Wifi size={14} /> },
  { id: 'bluetooth', label: 'Bluetooth', icon: <Bluetooth size={14} /> },
  { id: 'sound', label: 'Sonido', icon: <Volume2 size={14} /> },
  { id: 'display', label: 'Pantalla', icon: <Monitor size={14} /> },
  { id: 'focus', label: 'No molestar', icon: <Moon size={14} /> },
  { id: 'notifications', label: 'Notificaciones', icon: <Bell size={14} /> },
  { id: 'update', label: 'Windows Update', icon: <RotateCcw size={14} /> },
];

function Controls({ perms }: { perms: KrooPerms | null }) {
  const { show, node } = useToast();
  const [vol, setVol] = useState<number | null>(null);
  const [bright, setBright] = useState(70);
  const can = !!perms?.control;
  const canPower = !!perms?.power;
  const act = async (name: Parameters<NonNullable<typeof window.kroo>['pc']['action']>[0], arg: unknown, okText: string) => {
    const r = await window.kroo?.pc.action(name, arg);
    if (r && typeof r.volume === 'number') setVol(r.volume);
    show(r, typeof r?.volume === 'number' ? `${okText} · volumen ${r.volume} %${r.muted ? ' (silenciado)' : ''}` : okText);
  };
  useEffect(() => {
    if (can) window.kroo?.pc.action('volume', { action: 'get' }).then((r) => typeof r?.volume === 'number' && setVol(r.volume));
  }, [can]);

  return (
    <section className="card pc-card pc-controls">
      <div className="card__head">
        <h2>Controles rápidos</h2>
        {!can && <span className="chip">Permiso desactivado</span>}
      </div>
      <div className="pc-group">
        <span className="pc-group__label">Música</span>
        <div className="pc-row">
          <Ctl icon={<SkipBack size={17} />} label="Anterior" disabled={!can} onClick={() => act('media', 'previous', 'Canción anterior')} />
          <Ctl icon={<Pause size={17} />} label="Play / pausa" disabled={!can} onClick={() => act('media', 'play_pause', 'Hecho')} />
          <Ctl icon={<SkipForward size={17} />} label="Siguiente" disabled={!can} onClick={() => act('media', 'next', 'Siguiente canción')} />
        </div>
      </div>
      <div className="pc-group">
        <span className="pc-group__label">
          <span>Volumen</span> {vol !== null && <b className="pc-group__value">{vol} %</b>}
        </span>
        <div className="pc-row">
          <Ctl icon={<Volume1 size={17} />} label="−10" disabled={!can} onClick={() => act('volume', { action: 'down', level: 10 }, 'Volumen bajado')} />
          <Ctl icon={<Volume2 size={17} />} label="+10" disabled={!can} onClick={() => act('volume', { action: 'up', level: 10 }, 'Volumen subido')} />
          <Ctl icon={<VolumeX size={17} />} label="Silenciar" disabled={!can} onClick={() => act('volume', { action: 'mute' }, 'Silenciado')} />
        </div>
      </div>
      <div className="pc-group">
        <span className="pc-group__label">
          <span>Brillo</span> <b className="pc-group__value">{bright} %</b>
        </span>
        <div className="pc-row pc-row--range">
          <Sun size={16} className="muted" />
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={bright}
            disabled={!can}
            onChange={(e) => setBright(Number(e.target.value))}
            onPointerUp={() => act('brightness', bright, `Brillo al ${bright} %`)}
            onKeyUp={(e) => (e.key.startsWith('Arrow') ? act('brightness', bright, `Brillo al ${bright} %`) : undefined)}
            aria-label="Brillo de la pantalla"
          />
        </div>
      </div>
      <div className="pc-group">
        <span className="pc-group__label">Equipo</span>
        <div className="pc-row pc-row--4">
          <Ctl icon={<Lock size={17} />} label="Bloquear" disabled={!can} onClick={() => act('lock', undefined, 'PC bloqueado')} />
          <Ctl icon={<Camera size={17} />} label="Captura" disabled={!can} onClick={() => act('screenshot', undefined, 'Captura guardada en Imágenes\\KROO y copiada')} />
          <Ctl icon={<Moon size={17} />} label="Suspender" disabled={!canPower} onClick={() => act('power', 'sleep', 'Suspendiendo…')} title="Pide confirmación" />
          <Ctl icon={<Power size={17} />} label="Apagar" disabled={!canPower} onClick={() => act('power', 'shutdown', 'Se apagará en 1 minuto')} title="Pide confirmación; se apaga en 1 minuto" />
        </div>
      </div>
      <div className="pc-group">
        <span className="pc-group__label">Configuración de Windows</span>
        <div className="chips">
          {WIN_PAGES.map((p) => (
            <button key={p.id} className="chip-btn" disabled={!can} onClick={() => act('settings', p.id, `Abierto: ${p.label}`)}>
              {p.icon} {p.label}
            </button>
          ))}
        </div>
      </div>
      {node}
    </section>
  );
}

function Notifications({ m }: { m: KrooMainSettings | null }) {
  const [st, setSt] = useState<KrooNotifState | null>(null);
  const [app, setApp] = useState<string>('');
  const [, tick] = useState(0);
  useEffect(() => {
    const load = () => window.kroo?.notifs.list().then(setSt);
    load();
    const off = window.kroo?.notifs.onChange(load);
    const t = window.setInterval(() => tick((x) => x + 1), 30_000);
    return () => {
      off?.();
      window.clearInterval(t);
    };
  }, []);
  const on = !!m?.perms?.notifications;
  const apps = useMemo(() => {
    const c = new Map<string, number>();
    for (const n of st?.list ?? []) c.set(n.app, (c.get(n.app) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [st]);
  const list = (st?.list ?? []).filter((n) => !app || n.app === app).slice(0, 60);
  const muted = new Set(st?.muted ?? m?.notifsMuted ?? []);

  return (
    <section className="card pc-card pc-notifs">
      <div className="card__head">
        <h2>
          <Bell size={17} /> Notificaciones
        </h2>
        {on && (
          <div className="pc-head-actions">
            <label className="toggle toggle--sm" title="Que salgan en la isla al llegar">
              <input type="checkbox" checked={m?.notifsIsland ?? true} onChange={(e) => window.kroo?.setMainSettings({ notifsIsland: e.target.checked })} />
              <span>En la isla</span>
            </label>
            {!!st?.list.length && (
              <button className="icon-btn" title="Vaciar la lista" aria-label="Vaciar la lista" onClick={() => window.kroo?.notifs.clear()}>
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      </div>

      {!on ? (
        <div className="pc-locked">
          <ShieldCheck size={22} />
          <div>
            <b>KROO aún no puede ver tus notificaciones</b>
            <p className="muted small">
              Si lo permites, las de WhatsApp, Instagram, correo, Teams… aparecerán en la isla y podrás preguntarle «¿qué me ha llegado?». Se quedan en la memoria de
              KROO (no se guardan en disco) y solo salen de tu PC cuando le preguntas por ellas.
            </p>
            <button className="btn btn--lime" onClick={() => setPerm('notifications', true)} disabled={!m}>
              <Bell size={15} /> Permitir leer notificaciones
            </button>
          </div>
        </div>
      ) : st?.status.error ? (
        <p className="note note--error">{st.status.error}</p>
      ) : !st?.status.supported ? (
        <p className="muted">Esto funciona en Windows 10 y 11.</p>
      ) : (
        <>
          {apps.length > 1 && (
            <div className="chips pc-filter">
              <button className={`chip-btn ${!app ? 'is-active' : ''}`} onClick={() => setApp('')}>
                Todas <span className="pc-filter__n">{st?.list.length}</span>
              </button>
              {apps.slice(0, 8).map(([a, n]) => (
                <button key={a} className={`chip-btn ${app === a ? 'is-active' : ''}`} onClick={() => setApp(app === a ? '' : a)}>
                  <span className="pc-filter__name">{a}</span> <span className="pc-filter__n">{n}</span>
                </button>
              ))}
            </div>
          )}
          {!list.length ? (
            <p className="empty">{st?.status.running ? 'Nada nuevo. Las notificaciones que lleguen aparecerán aquí.' : 'Conectando con las notificaciones de Windows…'}</p>
          ) : (
            <ul className="list pc-nlist">
              {list.map((n) => (
                <li key={n.id} className={`pc-n ${muted.has(n.app) ? 'is-muted' : ''}`}>
                  <span className="pc-n__avatar" style={{ '--hue': hue(n.app) } as React.CSSProperties} aria-hidden>
                    {n.app.charAt(0).toUpperCase()}
                  </span>
                  <div className="pc-n__body">
                    <div className="pc-n__meta">
                      <b>{n.app}</b>
                      <span>{ago(n.at)}</span>
                    </div>
                    <div className="pc-n__title">{n.title}</div>
                    {n.body && <div className="pc-n__text">{n.body}</div>}
                  </div>
                  <div className="pc-n__actions">
                    <button className="icon-btn" title={`Abrir ${n.app}`} aria-label={`Abrir ${n.app}`} onClick={() => window.kroo?.notifs.open(n.appId, n.app)}>
                      <ExternalLink size={15} />
                    </button>
                    <button
                      className="icon-btn"
                      title={muted.has(n.app) ? `Volver a mostrar ${n.app} en la isla` : `No mostrar ${n.app} en la isla`}
                      aria-label={muted.has(n.app) ? `Mostrar ${n.app} en la isla` : `Silenciar ${n.app} en la isla`}
                      onClick={() => window.kroo?.notifs.mute(n.app, !muted.has(n.app))}
                    >
                      {muted.has(n.app) ? <Bell size={15} /> : <BellOff size={15} />}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

type FileHit = { path: string; name: string; folder: string; size: number; modified: string; isDir: boolean };
const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b > 1e3 ? `${Math.round(b / 1e3)} KB` : `${b} B`);

function Files({ perms }: { perms: KrooPerms | null }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ title: string; files: FileHit[]; error?: string } | null>(null);
  const can = !!perms?.files;
  const run = async (kind: 'search' | 'recent', arg: string, title: string) => {
    setBusy(true);
    const r = await window.kroo?.pc.action(kind, arg);
    setBusy(false);
    setRes({ title, files: (r?.files as FileHit[]) ?? [], error: r?.ok ? undefined : String(r?.error ?? 'No se pudo.') });
  };
  useEffect(() => {
    if (can) void run('recent', 'descargas', 'Descargas recientes');
  }, [can]);

  return (
    <section className="card pc-card pc-files">
      <div className="card__head">
        <h2>
          <FolderOpen size={17} /> Archivos
        </h2>
        {!can && <span className="chip">Permiso desactivado</span>}
      </div>
      <form
        className="search pc-search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) void run('search', q.trim(), `Resultados de «${q.trim()}»`);
        }}
      >
        <Search size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca en tus carpetas: factura, guion, logo…" disabled={!can} aria-label="Buscar archivos" />
        {busy && <span className="pc-spin" aria-label="Buscando" />}
      </form>
      <div className="chips pc-quick">
        {(['descargas', 'escritorio', 'documentos', 'videos'] as const).map((f) => (
          <button key={f} className="chip-btn" disabled={!can} onClick={() => run('recent', f, `Recientes en ${f[0].toUpperCase()}${f.slice(1)}`)}>
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>
      {res && (
        <>
          <div className="pc-sub">{res.title}</div>
          {res.error ? (
            <p className="note note--error">{res.error}</p>
          ) : !res.files.length ? (
            <p className="empty">No hay nada.</p>
          ) : (
            <ul className="list pc-flist">
              {res.files.slice(0, 12).map((f) => (
                <li key={f.path} className="pc-f">
                  <span className="pc-f__icon">{f.isDir ? <FolderOpen size={16} /> : <FileText size={16} />}</span>
                  <button className="pc-f__main" title={f.path} onClick={() => window.kroo?.pc.action('open', { path: f.path })}>
                    <span className="pc-f__name">{f.name}</span>
                    <span className="pc-f__meta">
                      {f.modified}
                      {!f.isDir && ` · ${size(f.size)}`}
                    </span>
                  </button>
                  <button className="icon-btn" title="Mostrar en su carpeta" aria-label={`Mostrar ${f.name} en su carpeta`} onClick={() => window.kroo?.pc.action('open', { path: f.path, reveal: true })}>
                    <FolderOpen size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

// ---------- portapapeles ----------

const CLIP_ICON = { link: Link2, email: AtSign, code: Code2, text: Type } as const;
const firstLine = (t: string) => t.trim().split('\n')[0].trim().slice(0, 90);

function ClipHistory({ m }: { m: KrooMainSettings | null }) {
  const kp = useKroopy();
  const [st, setSt] = useState<{ items: KrooClipItem[]; on: boolean; skipped: number; hotkey: string; hotkeyOk: boolean } | null>(null);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [flash, setFlash] = useState<{ id: string; text: string } | null>(null);
  const card = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const on = m ? m.clipHistory !== false : true;
  useEffect(() => {
    const load = () => window.kroo?.clip.list().then(setSt);
    load();
    return window.kroo?.clip.onChange(load);
  }, [on]);
  // Con el atajo (Alt+Shift+V) se abre aquí, con el buscador listo.
  useEffect(() => {
    const go = () => {
      card.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      card.current?.classList.remove('is-flash');
      void card.current?.offsetWidth;
      card.current?.classList.add('is-flash');
      window.setTimeout(() => input.current?.focus(), 250);
      setQ('');
      setSel(0);
    };
    const onArg = (e: Event) => (e as CustomEvent<string>).detail === 'clip' && go();
    window.addEventListener('kroo:page-arg', onArg);
    if (sessionStorage.getItem('kroo.pageArg') === 'pc:clip') {
      sessionStorage.removeItem('kroo.pageArg');
      window.setTimeout(go, 120);
    }
    return () => window.removeEventListener('kroo:page-arg', onArg);
  }, []);
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 1800);
    return () => window.clearTimeout(t);
  }, [flash]);
  const items = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (st?.items ?? []).filter((x) => !n || x.text.toLowerCase().includes(n));
  }, [st, q]);
  const copy = async (x: KrooClipItem) => {
    const r = await window.kroo?.clip.copy(x.id);
    setFlash({ id: x.id, text: r?.ok ? 'Copiado: pega con Ctrl+V' : (r?.error ?? 'No se pudo copiar.') });
  };
  const toNote = (x: KrooClipItem) => {
    const id = actions.addNote();
    actions.editNote(id, { title: firstLine(x.text) || 'Del portapapeles', body: x.text });
    setFlash({ id: x.id, text: 'Guardado en Notas' });
  };
  const toIdea = async (x: KrooClipItem) => {
    const link = x.kind === 'link';
    const r = await kroopyOp('idea.add', link ? { title: `Idea de ${firstLine(x.text).replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}`, reference: x.text.trim().slice(0, 1000) } : { title: firstLine(x.text), description: x.text.slice(0, 4000) });
    setFlash({ id: x.id, text: (r as { ok?: boolean })?.ok ? 'Idea guardada en KROOPY' : 'No se pudo guardar en KROOPY' });
  };
  const keys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') setSel((i) => Math.min(items.length - 1, i + 1));
    else if (e.key === 'ArrowUp') setSel((i) => Math.max(0, i - 1));
    else if (e.key === 'Enter' && items[sel]) void copy(items[sel]);
    else if (e.key === 'Escape') setQ('');
    else return;
    e.preventDefault();
  };
  const kpOn = kroopyOn() && !!kp.snap;
  return (
    <section className="card pc-card pc-clip" ref={card}>
      <div className="card__head">
        <h2>
          <ClipboardList size={17} /> Portapapeles
        </h2>
        <span className="pc-clip__head">
          {on && st?.hotkey && (
            <kbd className="pc-kbd" title={st.hotkeyOk ? 'Atajo para abrirlo desde cualquier sitio' : 'Otra app usa este atajo'}>
              {st.hotkey}
            </kbd>
          )}
          {on && !!st?.items.length && (
            <button className="icon-btn" title="Borrar el historial" aria-label="Borrar el historial" onClick={() => window.kroo?.clip.clear()}>
              <Trash2 size={15} />
            </button>
          )}
          <label className="switch" title={on ? 'Guardando lo que copias' : 'Apagado'}>
            <input type="checkbox" checked={on} disabled={!m} onChange={(e) => window.kroo?.setMainSettings({ clipHistory: e.target.checked })} aria-label="Historial del portapapeles" />
            <span className="switch__track" aria-hidden />
          </label>
        </span>
      </div>
      {!on ? (
        <p className="empty">Apagado. Al encenderlo, KROO recuerda lo último que copies (texto) para volver a copiarlo o guardarlo como nota o idea.</p>
      ) : (
        <>
          <div className="search pc-search">
            <Search size={16} />
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSel(0);
              }}
              onKeyDown={keys}
              placeholder="Busca en lo que has copiado…"
              aria-label="Buscar en el portapapeles"
            />
          </div>
          {!items.length ? (
            <p className="empty">{q ? 'Nada coincide.' : 'Lo que copies aparecerá aquí (lo último, hasta 30).'}</p>
          ) : (
            <ul className="list pc-clist" role="listbox" aria-label="Lo que has copiado">
              {items.slice(0, 30).map((x, i) => {
                const I = CLIP_ICON[x.kind] ?? Type;
                return (
                  <li key={x.id} className={`pc-c ${i === sel && q ? 'is-sel' : ''} ${flash?.id === x.id ? 'is-done' : ''}`} role="option" aria-selected={i === sel}>
                    <span className="pc-c__icon">
                      <I size={15} />
                    </span>
                    <button className="pc-c__main" onClick={() => copy(x)} title="Copiar otra vez">
                      <span className={`pc-c__text ${x.kind === 'code' ? 'is-code' : ''}`}>{x.text.length > 400 ? x.text.slice(0, 400) + '…' : x.text}</span>
                      <span className="pc-c__meta">
                        {flash?.id === x.id ? (
                          <b className="pc-c__ok">
                            <Check size={12} /> {flash.text}
                          </b>
                        ) : (
                          <>
                            {ago(x.at)} · {x.chars.toLocaleString('es-ES')} caracteres{x.cut ? ' (cortado)' : ''}
                          </>
                        )}
                      </span>
                    </button>
                    <span className="pc-c__tools">
                      <button className="icon-btn" title="Copiar" aria-label="Copiar" onClick={() => copy(x)}>
                        <Copy size={14} />
                      </button>
                      <button className="icon-btn" title="Guardar en Notas" aria-label="Guardar en Notas" onClick={() => toNote(x)}>
                        <NotebookPen size={14} />
                      </button>
                      {kpOn && (
                        <button className="icon-btn" title="Guardar como idea en KROOPY" aria-label="Guardar como idea en KROOPY" onClick={() => void toIdea(x)}>
                          <Lightbulb size={14} />
                        </button>
                      )}
                      <button className="icon-btn" title="Quitar" aria-label="Quitar" onClick={() => window.kroo?.clip.remove(x.id)}>
                        <X size={14} />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="muted small pc-clip__note">
            Solo en memoria: se borra al cerrar KROO. Nunca guarda lo que copias desde un gestor de contraseñas ni lo que parece una contraseña, una clave o un número de tarjeta
            {st?.skipped ? ` (${st.skipped} ${st.skipped === 1 ? 'cosa no se ha guardado' : 'cosas no se han guardado'} por eso)` : ''}.
          </p>
        </>
      )}
    </section>
  );
}

type Sys = { cpuPercent?: number; memory?: { usedGB: number; totalGB: number; percent: number }; disk?: { freeGB: number; totalGB: number } | null; uptime?: string; computer?: string };

function Meter({ label, value, pct, icon }: { label: string; value: string; pct: number; icon: ReactNode }) {
  return (
    <div className="pc-meter">
      <div className="pc-meter__top">
        <span className="pc-meter__label">
          {icon} {label}
        </span>
        <b>{value}</b>
      </div>
      <div className="pc-meter__track">
        <span className={`pc-meter__bar ${pct > 85 ? 'is-hot' : ''}`} style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, pct / 100))})` }} />
      </div>
    </div>
  );
}

function Status() {
  const [s, setS] = useState<Sys | null>(null);
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => window.kroo?.system().then((r) => alive && setS(r as Sys));
    load();
    const t = window.setInterval(load, 5000);
    (navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> }).getBattery?.().then((b) => alive && setBattery({ level: b.level, charging: b.charging })).catch(() => {});
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);
  const disk = s?.disk;
  return (
    <section className="card pc-card pc-status">
      <div className="card__head">
        <h2>
          <Monitor size={17} /> Tu equipo
        </h2>
        {s?.uptime && <span className="muted small">encendido {s.uptime}</span>}
      </div>
      {!s ? (
        <p className="empty">Midiendo…</p>
      ) : (
        <div className="pc-meters">
          <Meter label="Procesador" icon={<Cpu size={14} />} value={`${s.cpuPercent ?? 0} %`} pct={s.cpuPercent ?? 0} />
          {s.memory && <Meter label="Memoria" icon={<Activity size={14} />} value={`${s.memory.usedGB} / ${s.memory.totalGB} GB`} pct={s.memory.percent} />}
          {disk && <Meter label="Disco" icon={<HardDrive size={14} />} value={`${disk.freeGB} GB libres`} pct={100 - (disk.freeGB / Math.max(1, disk.totalGB)) * 100} />}
          {battery && battery.level < 1 && <Meter label={battery.charging ? 'Batería (cargando)' : 'Batería'} icon={<Power size={14} />} value={`${Math.round(battery.level * 100)} %`} pct={battery.level * 100} />}
        </div>
      )}
    </section>
  );
}

function ActivityLog() {
  const [items, setItems] = useState<KrooActivity[]>([]);
  useEffect(() => {
    const load = () => window.kroo?.pc.activity().then(setItems);
    load();
    return window.kroo?.pc.onActivity(load);
  }, []);
  return (
    <section className="card pc-card pc-activity">
      <div className="card__head">
        <h2>
          <Activity size={17} /> Lo que KROO ha hecho
        </h2>
        {!!items.length && (
          <button className="icon-btn" title="Borrar el registro" aria-label="Borrar el registro" onClick={() => window.kroo?.pc.clearActivity()}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {!items.length ? (
        <p className="empty">Aquí verás cada cosa que KROO haga en tu PC (volumen, archivos, capturas…), quién la pidió y si salió bien.</p>
      ) : (
        <ul className="list pc-alist">
          {items.slice(0, 25).map((x, i) => (
            <li key={`${x.at}-${i}`} className={`pc-a ${x.ok ? '' : 'is-fail'}`}>
              <span className={`pc-a__dot ${x.ok ? '' : 'pc-a__dot--fail'}`} aria-hidden />
              <span className="pc-a__what">
                <b>{x.action}</b> <span className="pc-a__detail">{x.detail}</span>
              </span>
              <span className="pc-a__when">
                {x.by === 'kroo' ? 'KROO' : 'Tú'} · {ago(x.at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Pc({ go }: { go: (p: Page, section?: string) => void }) {
  const m = useMainSettings();
  const perms = m?.perms ?? null;
  return (
    <div className="page page--pc">
      <PageHead
        title="Tu PC"
        sub="KROO conectado a tu ordenador. Pídeselo con la voz («sube el volumen», «busca la factura de marzo», «¿qué me ha llegado?») o usa estos atajos."
        right={
          <button className="btn btn--soft" onClick={() => go('settings', 'permisos')}>
            <ShieldCheck size={15} /> Permisos
          </button>
        }
      />
      <div className="pc-grid">
        <div className="pc-col pc-col--main">
          <Notifications m={m} />
          <ClipHistory m={m} />
          <ActivityLog />
        </div>
        <div className="pc-col">
          <Controls perms={perms} />
          <Files perms={perms} />
          <Status />
        </div>
      </div>
    </div>
  );
}
