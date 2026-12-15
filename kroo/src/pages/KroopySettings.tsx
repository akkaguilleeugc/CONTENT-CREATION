// Ajustes → KROOPY: inicia sesión con tu cuenta de KROOPY para que KROO vea y cambie tus datos.
import { ExternalLink, LogIn, LogOut, RefreshCw, UploadCloud } from 'lucide-react';
import { useEffect, useState } from 'react';
import { kroopyOp, lastSyncLabel, openKroopy, refreshKroopy, useKroopy } from '../kroopy';
import { actions, getData, useData } from '../store';

const PRIO_LOCAL = { alta: 'high', media: 'medium', baja: 'low' } as const;

export function KroopySettings() {
  const { status } = useKroopy();
  const data = useData();
  const [email, setEmail] = useState(status?.email ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    if (status?.email && !email) setEmail(status.email);
  }, [status?.email]);
  // «hace X min» se refresca solo.
  useEffect(() => {
    const t = window.setInterval(() => tick((x) => x + 1), 20_000);
    return () => window.clearInterval(t);
  }, []);

  const signIn = async () => {
    if (!window.kroo || !email.trim() || !password) return;
    setBusy(true);
    setMsg(null);
    const r = await window.kroo.kroopy.signIn(email.trim(), password);
    setPassword('');
    setBusy(false);
    await refreshKroopy();
    setMsg(r.ok ? { ok: true, text: '¡Conectado! KROO ya ve tus tareas, hábitos, ideas y proyectos de KROOPY.' } : { ok: false, text: r.error ?? 'No se pudo iniciar sesión.' });
  };

  const signOut = async () => {
    if (!window.kroo || !confirm('¿Cerrar la sesión de KROOPY en KROO? Tus datos siguen en KROOPY; aquí se borra la copia local.')) return;
    setBusy(true);
    await window.kroo.kroopy.signOut();
    await refreshKroopy();
    setBusy(false);
    setMsg({ ok: true, text: 'Sesión cerrada.' });
  };

  const syncNow = async () => {
    if (!window.kroo) return;
    setBusy(true);
    const s = await window.kroo.kroopy.sync();
    await refreshKroopy();
    setBusy(false);
    setMsg(s.error ? { ok: false, text: s.error } : { ok: true, text: 'Sincronizado.' });
  };

  // Pasar lo que tenías solo en KROO (tareas pendientes y hábitos) a tu cuenta de KROOPY.
  const localOpen = data.tasks.filter((t) => !t.done);
  const localHabits = data.habits;
  const migrate = async () => {
    const n = localOpen.length + localHabits.length;
    if (!n || !confirm(`Se pasarán a KROOPY ${localOpen.length} tareas pendientes y ${localHabits.length} hábitos (con sus días hechos) y se quitarán de la lista local de KROO. ¿Seguimos?`)) return;
    setBusy(true);
    let moved = 0;
    for (const t of localOpen) {
      const r = await kroopyOp('task.add', { title: t.title, priority: PRIO_LOCAL[t.priority], dueDate: t.due, category: 'personal' });
      if (r.ok) {
        actions.removeTask(t.id);
        moved++;
      }
    }
    for (const h of localHabits) {
      const r = await kroopyOp('habit.add', { name: `${h.emoji} ${h.name}`.trim(), frequency: 'daily' });
      if (!r.ok || !r.id) continue;
      for (const day of h.days) await window.kroo?.kroopy.op('habit.set', { id: r.id, date: day, done: true });
      actions.removeHabit(h.id);
      moved++;
    }
    setBusy(false);
    setMsg({ ok: true, text: `Listo: ${moved} elementos pasados a KROOPY.` });
  };

  if (!status) return <p className="muted">Cargando…</p>;

  if (status.connected)
    return (
      <>
        <p className="muted">
          Conectado como <b className="ok">{status.email}</b>. Última sincronización: {status.syncing ? 'sincronizando…' : lastSyncLabel(status.lastSync)}
          {status.pending ? ` · ${status.pending} cambios por subir` : ''}.
        </p>
        <p className="muted small">
          KROO usa tus tareas, hábitos (gym incluido), ideas, proyectos de contenido, calendario y objetivos de KROOPY. Lo que cambies aquí aparece en KROOPY en
          segundos, y al revés.
        </p>
        <div className="row-btns">
          <button className="btn btn--soft" onClick={syncNow} disabled={busy}>
            <RefreshCw size={15} className={status.syncing ? 'spin' : ''} /> Sincronizar ahora
          </button>
          <button className="btn btn--soft" onClick={() => openKroopy('/')}>
            <ExternalLink size={15} /> Abrir KROOPY
          </button>
          <button className="btn btn--ghost" onClick={signOut} disabled={busy}>
            <LogOut size={15} /> Cerrar sesión
          </button>
        </div>
        {localOpen.length + localHabits.length > 0 && (
          <div className="kp-migrate">
            <span>
              Tienes {localOpen.length} tareas y {localHabits.length} hábitos guardados solo en KROO.
            </span>
            <button className="btn btn--primary" onClick={migrate} disabled={busy}>
              <UploadCloud size={15} /> Pasarlos a KROOPY
            </button>
          </div>
        )}
        {status.error && <p className="note note--error">{status.error}</p>}
        {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
      </>
    );

  return (
    <>
      <p className="muted">
        {status.expired ? (
          <b className="warn">Tu sesión de KROOPY caducó. Vuelve a entrar para seguir sincronizando.</b>
        ) : (
          <>Entra con tu cuenta de KROOPY y KROO podrá ver y cambiar tus tareas, hábitos, ideas, proyectos, calendario y objetivos.</>
        )}
      </p>
      <form
        className="kp-login"
        onSubmit={(e) => {
          e.preventDefault();
          void signIn();
        }}
      >
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Tu email de KROOPY" autoComplete="username" aria-label="Email de KROOPY" />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Contraseña" autoComplete="current-password" aria-label="Contraseña de KROOPY" />
        <button className="btn btn--primary" type="submit" disabled={busy || !email.trim() || !password}>
          <LogIn size={15} /> {busy ? 'Entrando…' : 'Iniciar sesión'}
        </button>
      </form>
      <p className="muted small">
        La contraseña no se guarda: KROO guarda una sesión cifrada con Windows, como tus claves. ¿Sin cuenta?{' '}
        <button className="link" onClick={() => openKroopy('/account')}>
          Créala en KROOPY
        </button>
        .
      </p>
      {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
      {getData().tasks.length > 0 && !status.expired && <p className="muted small">Al conectar podrás pasar tus tareas y hábitos locales a KROOPY.</p>}
    </>
  );
}

/** Ajustes → Resumen del día y avisos. */
export function BriefingSettings({ main, setSys }: { main: KrooMainSettings | null; setSys: (p: Partial<KrooMainSettings>) => void }) {
  const { status } = useKroopy();
  const opts: { id: KrooMainSettings['briefing']; label: string }[] = [
    { id: 'voz', label: 'Con voz' },
    { id: 'texto', label: 'Solo en la isla' },
    { id: 'off', label: 'No' },
  ];
  return (
    <>
      <div className="field">
        <span>Resumen del día (tareas, gym, qué grabar o publicar, agenda)</span>
        <div className="seg">
          {opts.map((o) => (
            <button key={o.id} className={main?.briefing === o.id ? 'is-active' : ''} onClick={() => setSys({ briefing: o.id })} disabled={!main}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <label className="field field--inline">
        <span>A partir de las</span>
        <input type="time" value={main?.briefingTime ?? '08:30'} onChange={(e) => e.target.value && setSys({ briefingTime: e.target.value })} disabled={!main || main.briefing === 'off'} />
        <span className="muted">una vez al día, cuando enciendas el PC</span>
      </label>
      <div className="field">
        <span>Avisos de KROOPY: gym a su hora, publicaciones 30 min antes, tareas y eventos con aviso</span>
        <div className="seg">
          {opts.map((o) => (
            <button key={o.id} className={main?.nudges === o.id ? 'is-active' : ''} onClick={() => setSys({ nudges: o.id })} disabled={!main}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Revisión semanal (domingo): cómo ha ido la semana y tu foco para la siguiente</span>
        <div className="seg">
          {opts.map((o) => (
            <button key={o.id} className={main?.review === o.id ? 'is-active' : ''} onClick={() => setSys({ review: o.id })} disabled={!main}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <label className="field field--inline">
        <span>El domingo a las</span>
        <input type="time" value={main?.reviewTime ?? '19:00'} onChange={(e) => e.target.value && setSys({ reviewTime: e.target.value })} disabled={!main || main.review === 'off'} />
        <span className="muted">o cuando quieras en «Tu semana»</span>
      </label>
      {!status?.connected && <p className="muted small">Los avisos usan tus datos de KROOPY: conecta tu cuenta arriba.</p>}
      <p className="muted small">El aviso del gym sale a la «hora de aviso» del hábito en KROOPY (pídeselo a KROO: «avísame del gym a las 19:00»).</p>
    </>
  );
}
