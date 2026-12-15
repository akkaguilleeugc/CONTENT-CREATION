// Ajustes → Calendario: conectar Google Calendar con su dirección secreta iCal (solo lectura).
import { CalendarDays, ExternalLink, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useGcal } from '../gcal';

const ago = (t: number | null) => {
  if (!t) return 'nunca';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'ahora mismo' : m === 1 ? 'hace 1 min' : m < 60 ? `hace ${m} min` : `a las ${new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
};

export function CalendarSettings({ main, setSys }: { main: KrooMainSettings | null; setSys: (p: Partial<KrooMainSettings>) => void }) {
  const { status } = useGcal();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const connect = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    const r = await window.kroo?.gcal.connect(url);
    setBusy(false);
    if (r?.ok) {
      setUrl('');
      setMsg({ ok: true, text: `Conectado${r.name ? ` a «${r.name}»` : ''}: ${r.count} ${r.count === 1 ? 'evento' : 'eventos'} en las próximas semanas.` });
    } else setMsg({ ok: false, text: r?.error ?? 'No se pudo conectar.' });
  };

  if (status?.configured)
    return (
      <>
        <div className="cal-on">
          <span className="cal-on__icon" aria-hidden>
            <CalendarDays size={18} />
          </span>
          <div className="cal-on__text">
            <b>{status.name || 'Google Calendar'}</b>
            <span className="muted small">
              {status.count} {status.count === 1 ? 'evento' : 'eventos'} · actualizado {ago(status.lastSync)}
            </span>
          </div>
          <button className="btn btn--soft btn--sm" disabled={status.syncing} onClick={() => void window.kroo?.gcal.sync()} title="Actualizar ahora">
            <RefreshCw size={14} className={status.syncing ? 'spin' : ''} /> Actualizar
          </button>
        </div>
        {status.error && <p className="note note--error">{status.error}</p>}
        <label className="field field--inline">
          <span>Avisarme antes de cada evento</span>
          <select value={String(main?.gcalRemind ?? 10)} onChange={(e) => setSys({ gcalRemind: Number(e.target.value) })} disabled={!main}>
            <option value="0">No avisar</option>
            <option value="5">5 min antes</option>
            <option value="10">10 min antes</option>
            <option value="15">15 min antes</option>
            <option value="30">30 min antes</option>
          </select>
        </label>
        <p className="muted small">
          Tus eventos salen en Hoy, en «Tu semana» y en el resumen del día, y KROO los consulta cuando le preguntas por tu agenda. Para añadir uno, KROO abre Google Calendar
          con el evento relleno y tú pulsas «Guardar». El aviso usa el modo de «Avisos» de arriba (con voz o solo en la isla).
        </p>
        <button
          className="btn btn--ghost btn--sm"
          onClick={() => {
            if (confirm('¿Desconectar el calendario? KROO borrará la dirección guardada.')) {
              void window.kroo?.gcal.disconnect();
              setMsg(null);
            }
          }}
        >
          Desconectar
        </button>
      </>
    );

  return (
    <>
      <p className="muted small">KROO lee tu Google Calendar con su dirección secreta en formato iCal. Es de solo lectura y se guarda cifrada en este PC; no se manda a OpenAI ni a KROOPY.</p>
      <ol className="cal-steps">
        <li>
          Abre{' '}
          <button className="link" onClick={() => void window.kroo?.openUrl('https://calendar.google.com/calendar/r/settings')}>
            Google Calendar → Configuración <ExternalLink size={12} />
          </button>
        </li>
        <li>En «Configuración de mis calendarios», elige tu calendario y baja a «Integrar el calendario».</li>
        <li>Copia la «Dirección secreta en formato iCal» y pégala aquí.</li>
      </ol>
      <form
        className="cal-form"
        onSubmit={(e) => {
          e.preventDefault();
          void connect();
        }}
      >
        <input type="password" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label="Dirección secreta iCal" autoComplete="off" spellCheck={false} />
        <button className="btn btn--lime" type="submit" disabled={!url.trim() || busy}>
          {busy ? 'Comprobando…' : 'Conectar'}
        </button>
      </form>
      {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
      <p className="muted small">También vale la dirección iCal de Outlook o iCloud. Trátala como una contraseña: quien la tenga puede ver tus eventos.</p>
    </>
  );
}
