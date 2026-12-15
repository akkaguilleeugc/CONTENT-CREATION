// Ajustes → Actualizaciones: buscar, descargar (comprobando la huella SHA-256) e instalar versiones nuevas de KROO.
import { CheckCircle2, Download, RefreshCw, Rocket } from 'lucide-react';
import { useEffect, useState } from 'react';

const ago = (t?: number) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : `a las ${new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
};
const mb = (b?: number) => (b ? `${(b / 1048576).toLocaleString('es', { maximumFractionDigits: 0 })} MB` : '');
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'long' }) : '');

export function UpdateSettings({ main, setSys }: { main: KrooMainSettings | null; setSys: (p: Partial<KrooMainSettings>) => void }) {
  const [s, setS] = useState<KrooUpdateStatus | null>(null);
  const [repo, setRepo] = useState('');
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const api = window.kroo?.update;
    if (!api) return;
    void api.status().then((x) => {
      setS(x);
      setRepo(x.repo);
    });
    return api.onChange(setS);
  }, []);
  if (!window.kroo?.update) return <p className="muted small">Las actualizaciones funcionan en la app de escritorio.</p>;
  const api = window.kroo.update;
  const busy = s?.state === 'checking' || s?.state === 'downloading';

  const saveRepo = async () => {
    const r = await api.setRepo(repo);
    setS(r.status);
    setMsg(r.ok ? { ok: true, text: 'Repositorio guardado.' } : { ok: false, text: r.error ?? 'No se pudo guardar.' });
    if (r.ok) void api.check();
  };
  const saveToken = async (value: string) => {
    const r = await api.setToken(value);
    setS(r.status);
    setToken('');
    setMsg(r.ok ? { ok: true, text: value ? 'Token guardado (cifrado en este PC).' : 'Token borrado.' } : { ok: false, text: r.error ?? 'No se pudo guardar.' });
  };

  return (
    <>
      <div className={`up-card up-card--${s?.state ?? 'idle'}`}>
        <span className="up-card__icon" aria-hidden>
          {s?.state === 'available' || s?.state === 'downloading' ? <Download size={18} /> : s?.state === 'ready' ? <Rocket size={18} /> : <CheckCircle2 size={18} />}
        </span>
        <div className="up-card__text" role="status">
          {s?.state === 'available' || s?.state === 'downloading' || s?.state === 'ready' ? (
            <>
              <b>KROO {s.latest} está disponible</b>
              <span className="muted small">
                Tienes la {s.current}
                {s.publishedAt ? ` · publicada el ${day(s.publishedAt)}` : ''}
                {s.size ? ` · ${mb(s.size)}` : ''}
              </span>
            </>
          ) : (
            <>
              <b>Tienes KROO {s?.current ?? __APP_VERSION__}</b>
              <span className="muted small">
                {s?.state === 'checking'
                  ? 'Buscando versiones nuevas…'
                  : s?.state === 'none'
                    ? `Es la última${s.checkedAt ? ` · comprobado ${ago(s.checkedAt)}` : ''}`
                    : s?.state === 'error'
                      ? 'No se pudo comprobar'
                      : 'Aún no se ha comprobado'}
              </span>
            </>
          )}
        </div>
        {(!s || ['idle', 'none', 'error', 'checking'].includes(s.state)) && (
          <button className="btn btn--soft btn--sm" disabled={busy || !s?.repo} onClick={() => void api.check()}>
            <RefreshCw size={14} className={s?.state === 'checking' ? 'spin' : ''} /> Buscar
          </button>
        )}
        {s?.state === 'available' && (
          <button className="btn btn--lime btn--sm" onClick={() => void api.download()}>
            <Download size={14} /> Descargar
          </button>
        )}
        {s?.state === 'downloading' && (
          <button className="btn btn--ghost btn--sm" onClick={() => void api.cancel()}>
            Cancelar
          </button>
        )}
        {s?.state === 'ready' && (
          <button
            className="btn btn--lime btn--sm"
            onClick={async () => {
              const r = await api.install();
              setMsg(r.ok ? { ok: true, text: 'Instalando… KROO se cerrará y volverá a abrirse en unos segundos.' } : { ok: false, text: r.error ?? 'No se pudo instalar.' });
            }}
          >
            <Rocket size={14} /> Reiniciar y actualizar
          </button>
        )}
      </div>
      {s?.state === 'downloading' && (
        <div className="up-bar" role="progressbar" aria-label="Descargando la actualización" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((s.progress ?? 0) * 100)}>
          <span className="up-bar__track">
            <i style={{ width: `${Math.round((s.progress ?? 0) * 100)}%` }} />
          </span>
          <span className="muted small">Descargando… {Math.round((s.progress ?? 0) * 100)} %</span>
        </div>
      )}
      {s?.state === 'ready' && <p className="muted small">Descargada y comprobada (huella SHA-256 correcta). Al pulsar, KROO se cierra, se instala la nueva y se vuelve a abrir. Tus datos no se tocan.</p>}
      {s?.error && <p className="note note--error">{s.error}</p>}
      {s?.notes && (s.state === 'available' || s.state === 'downloading' || s.state === 'ready') && (
        <details className="up-notes" open>
          <summary>Novedades</summary>
          <div className="up-notes__body">{s.notes}</div>
        </details>
      )}

      <label className="toggle">
        <input type="checkbox" checked={main?.updateAuto ?? true} disabled={!main} onChange={(e) => setSys({ updateAuto: e.target.checked })} />
        <span>Buscar versiones nuevas al encender KROO y cada 6 horas (te aviso; no instala nada sin que lo pulses)</span>
      </label>
      <details className="up-adv">
        <summary>De dónde salen las versiones</summary>
        <form
          className="cal-form"
          onSubmit={(e) => {
            e.preventDefault();
            void saveRepo();
          }}
        >
          <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="usuario/repositorio" aria-label="Repositorio de GitHub" spellCheck={false} />
          <button className="btn btn--soft" type="submit" disabled={repo.trim() === (s?.repo ?? '')}>
            Guardar
          </button>
        </form>
        <p className="muted small">
          KROO mira las «Releases» de ese repositorio de GitHub: versiones con etiqueta <code>kroo-v1.4.1</code> (o <code>v1.4.1</code>) que traigan el instalador y su huella
          SHA-256. Si el repositorio es privado, pega un token de solo lectura (GitHub → Settings → Developer settings → Fine-grained tokens, con «Contents: Read-only» en ese
          repositorio). Se guarda cifrado y solo se envía a GitHub.
        </p>
        <form
          className="cal-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (token.trim()) void saveToken(token);
          }}
        >
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={s?.hasToken ? 'Token guardado ••••••' : 'github_pat_…'} aria-label="Token de GitHub" autoComplete="off" spellCheck={false} />
          <button className="btn btn--soft" type="submit" disabled={!token.trim()}>
            Guardar token
          </button>
          {s?.hasToken && (
            <button className="btn btn--ghost" type="button" onClick={() => void saveToken('')}>
              Borrar
            </button>
          )}
        </form>
      </details>
      {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
    </>
  );
}
