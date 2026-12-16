// Ajustes → «Gasto del mes» (lo que KROO usa de OpenAI y ElevenLabs, contado en tu PC) y las copias de seguridad automáticas.
import { AlertTriangle, ArchiveRestore, CheckCircle2, FolderOpen, OctagonAlert, RefreshCw, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const money = (n: number) => (n > 0 && n < 0.01 ? '< 0,01 $' : `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`);
const int = (n: number) => Math.round(n).toLocaleString('es-ES');
const mins = (sec: number) => (sec < 60 ? `${Math.round(sec)} s` : `${(sec / 60).toLocaleString('es-ES', { maximumFractionDigits: 1 })} min`);
const monthName = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
};

const PRICE_FIELDS: { key: keyof KrooPrices; label: string; unit: string }[] = [
  { key: 'chatIn', label: 'Conversación: lo que envías', unit: '$ / millón de tokens' },
  { key: 'chatOut', label: 'Conversación: lo que responde', unit: '$ / millón de tokens' },
  { key: 'web', label: 'Búsqueda web', unit: '$ / búsqueda' },
  { key: 'sttMin', label: 'Voz a texto', unit: '$ / minuto' },
  { key: 'whisperMin', label: 'Subtítulos', unit: '$ / minuto' },
  { key: 'ttsMChars', label: 'Voz de OpenAI', unit: '$ / millón de caracteres' },
];

function MoneyInput({ value, onCommit, label, step = 1, suffix }: { value: number; onCommit: (n: number) => void; label: string; step?: number; suffix: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || text.trim() === '') return setText(String(value));
    if (n !== value) onCommit(n);
  };
  return (
    <label className="field field--inline spend-input">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span className="muted">{suffix}</span>
    </label>
  );
}

/** Barras por día del mes: una sola serie, sin leyenda; al pasar por encima se lee el día. */
function DayBars({ month, byDay }: { month: string; byDay: Record<string, number> }) {
  const [hover, setHover] = useState<number | null>(null);
  const days = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    return Array.from({ length: total }, (_, i) => {
      const key = `${month}-${String(i + 1).padStart(2, '0')}`;
      return { day: i + 1, value: byDay[key] ?? 0, future: new Date(y, m - 1, i + 1) > new Date() };
    });
  }, [month, byDay]);
  const max = Math.max(...days.map((d) => d.value), 0);
  const top = days.reduce((a, b) => (b.value > a.value ? b : a), days[0]);
  const shown = hover != null ? days[hover - 1] : null;
  const [y, m] = month.split('-').map(Number);
  const dayLabel = (d: number) => new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <figure className="spend-days">
      <figcaption className="spend-days__head">
        <span>Por día</span>
        <span className="muted small" aria-live="polite">
          {shown ? `${dayLabel(shown.day)} · ${money(shown.value)}` : max > 0 ? `El que más: ${dayLabel(top.day)} · ${money(top.value)}` : 'Aún nada este mes'}
        </span>
      </figcaption>
      <div
        className="spend-days__plot"
        onMouseMove={(e) => {
          // Toda la franja del día cuenta (también el hueco entre barras): más fácil de apuntar.
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.min(days.length, Math.max(1, Math.floor(((e.clientX - r.left) / r.width) * days.length) + 1));
          if (i !== hover) setHover(i);
        }}
        onMouseLeave={() => setHover(null)}
        aria-hidden
      >
        {days.map((d) => (
          <span key={d.day} className={`spend-days__col ${hover === d.day ? 'is-hover' : ''} ${d.future ? 'is-future' : ''}`}>
            <i style={{ height: max > 0 && d.value > 0 ? `${Math.max(4, (d.value / max) * 100)}%` : 0 }} />
          </span>
        ))}
      </div>
      <div className="spend-days__axis muted small" aria-hidden>
        <span>1</span>
        <span>{Math.ceil(days.length / 2)}</span>
        <span>{days.length}</span>
      </div>
      <table className="sr-only">
        <caption>Gasto estimado por día</caption>
        <tbody>
          {days
            .filter((d) => d.value > 0)
            .map((d) => (
              <tr key={d.day}>
                <th scope="row">{dayLabel(d.day)}</th>
                <td>{money(d.value)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </figure>
  );
}

export function SpendSettings({ main, setSys }: { main: KrooMainSettings | null; setSys: (p: Partial<KrooMainSettings>) => void }) {
  const [u, setU] = useState<KrooUsage | null>(null);
  const [eleven, setEleven] = useState<Awaited<ReturnType<NonNullable<typeof window.kroo>['usage']['eleven']>> | null>(null);
  const [elevenBusy, setElevenBusy] = useState(false);

  const api = window.kroo?.usage;
  useEffect(() => {
    if (!api) return;
    const load = () => void api.get().then(setU);
    load();
    const t = window.setInterval(load, 20_000);
    window.addEventListener('focus', load);
    const off = api.onChange(load);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('focus', load);
      off();
    };
  }, [api, main?.prices, main?.spendLimit, main?.spendStop]);

  const checkEleven = async () => {
    if (!api) return;
    setElevenBusy(true);
    setEleven(await api.eleven());
    setElevenBusy(false);
  };
  useEffect(() => {
    void checkEleven();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!api) return <p className="muted small">El gasto se cuenta en la app de escritorio.</p>;
  if (!u || !main) return <p className="muted small">Cargando…</p>;

  const c = u.counters;
  const p = u.prices;
  const lines = [
    { label: 'Conversaciones', detail: `${int(c.chatCalls)} · ${int(c.chatIn + c.chatOut)} tokens`, cost: (c.chatIn / 1e6) * p.chatIn + (c.chatOut / 1e6) * p.chatOut },
    { label: 'Búsquedas web', detail: int(c.web), cost: c.web * p.web },
    { label: 'Voz a texto', detail: mins(c.sttSec), cost: (c.sttSec / 60) * p.sttMin },
    { label: 'Subtítulos', detail: mins(c.whisperSec), cost: (c.whisperSec / 60) * p.whisperMin },
    { label: 'Voz de OpenAI', detail: `${int(c.ttsChars)} caracteres`, cost: (c.ttsChars / 1e6) * p.ttsMChars },
  ];
  const pct = u.limit > 0 ? Math.min(100, (u.est / u.limit) * 100) : 0;
  const level = u.limit > 0 ? (u.est >= u.limit ? 'over' : u.est >= u.limit * 0.8 ? 'near' : 'ok') : 'none';
  const changedPrices = PRICE_FIELDS.some((f) => p[f.key] !== u.defaults[f.key]);

  return (
    <>
      <div className={`spend-hero spend-hero--${level}`}>
        <div className="spend-hero__num">
          <span className="muted small">Este mes ({monthName(u.month)})</span>
          <b>≈ {money(u.est)}</b>
        </div>
        {u.limit > 0 && (
          <span className={`spend-status spend-status--${level}`}>
            {level === 'over' ? <OctagonAlert size={14} /> : level === 'near' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
            {level === 'over' ? 'Límite alcanzado' : level === 'near' ? 'Cerca del límite' : 'Dentro del límite'}
          </span>
        )}
      </div>
      {u.limit > 0 && (
        <div className="spend-meter" role="meter" aria-label="Gasto del mes frente a tu límite" aria-valuemin={0} aria-valuemax={u.limit} aria-valuenow={Math.round(u.est * 100) / 100}>
          <span className={`spend-meter__track spend-meter__track--${level}`}>
            <i style={{ width: `${pct}%` }} />
            <em style={{ left: '80%' }} title="Aviso al 80 %" />
          </span>
          <span className="muted small">
            {Math.round((u.est / u.limit) * 100)} % de tu límite de {money(u.limit)}
          </span>
        </div>
      )}
      {u.blocked && <p className="note note--error">KROO no está usando OpenAI hasta el día 1: has llegado a tu límite. Habla con la voz de Windows. Puedes subir el límite aquí abajo.</p>}

      <ul className="spend-lines">
        {lines.map((l) => (
          <li key={l.label}>
            <span>{l.label}</span>
            <span className="muted small">{l.detail}</span>
            <b>{money(l.cost)}</b>
          </li>
        ))}
      </ul>

      <DayBars month={u.month} byDay={u.byDay ?? {}} />

      {u.history.length > 0 && (
        <details className="up-adv">
          <summary>Meses anteriores</summary>
          <ul className="spend-lines spend-lines--history">
            {u.history.map((h) => (
              <li key={h.month}>
                <span>{monthName(h.month)}</span>
                <span className="muted small">{h.elevenChars ? `${int(h.elevenChars)} car. de ElevenLabs` : ''}</span>
                <b>≈ {money(h.est)}</b>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="spend-eleven">
        <div>
          <b>ElevenLabs</b>
          <span className="muted small">
            Este mes KROO ha usado {int(c.elevenChars)} caracteres de tu voz.
            {eleven?.ok && eleven.limit ? ` Tu plan${eleven.tier ? ` (${eleven.tier})` : ''}: ${int(eleven.used ?? 0)} de ${int(eleven.limit)} usados en total.` : ''}
            {eleven?.ok && eleven.resetAt ? ` Se renueva el ${new Date(eleven.resetAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.` : ''}
          </span>
          {eleven?.ok && eleven.limit ? (
            <span className="up-bar__track spend-eleven__bar">
              <i style={{ width: `${Math.min(100, ((eleven.used ?? 0) / eleven.limit) * 100)}%` }} />
            </span>
          ) : null}
          {eleven && !eleven.ok && eleven.error !== 'Sin clave de ElevenLabs.' && <span className="muted small">{eleven.error}</span>}
        </div>
        <button className="btn btn--soft btn--sm" onClick={() => void checkEleven()} disabled={elevenBusy}>
          <RefreshCw size={14} className={elevenBusy ? 'spin' : ''} /> Mirar mi plan
        </button>
      </div>

      <MoneyInput label="Límite al mes" value={main.spendLimit} suffix="$ (0 = sin límite)" onCommit={(n) => setSys({ spendLimit: n })} />
      <label className="toggle">
        <input type="checkbox" checked={main.spendStop} onChange={(e) => setSys({ spendStop: e.target.checked })} />
        <span>Al llegar al límite, dejar de usar OpenAI hasta el mes que viene (te aviso al 80 % y al 100 %)</span>
      </label>

      <details className="up-adv">
        <summary>Precios de la estimación{changedPrices ? ' (cambiados)' : ''}</summary>
        <p className="muted small">Pon los de tu modelo en platform.openai.com/pricing si cambian.</p>
        <div className="spend-prices">
          {PRICE_FIELDS.map((f) => (
            <MoneyInput key={f.key} label={f.label} value={p[f.key]} step={0.001} suffix={f.unit} onCommit={(n) => setSys({ prices: { ...p, [f.key]: n } })} />
          ))}
        </div>
        {changedPrices && (
          <button className="link" onClick={() => setSys({ prices: { ...u.defaults } })}>
            Volver a los precios de serie
          </button>
        )}
      </details>

      <p className="muted small">
        Es una estimación hecha en este PC con lo que KROO gasta (nunca guarda lo que dices, solo las cuentas). Lo que te cobran de verdad está en{' '}
        <button className="link" onClick={() => window.kroo?.openUrl('https://platform.openai.com/usage')}>
          platform.openai.com/usage
        </button>
        . KROO en el móvil (KROOPY) usa la clave del servidor y no cuenta aquí.
      </p>
    </>
  );
}

const ago = (ts: number) => {
  const d = new Date(ts);
  const today = new Date();
  const time = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `hoy a las ${time}`;
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `ayer a las ${time}`;
  return `${d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
};
const REASON: Record<KrooBackupInfo['reason'], string> = { auto: 'Automática', manual: 'Manual', restore: 'Antes de restaurar' };

export function BackupSettings({ main, setSys }: { main: KrooMainSettings | null; setSys: (p: Partial<KrooMainSettings>) => void }) {
  const [list, setList] = useState<{ dir: string; items: KrooBackupInfo[] } | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [all, setAll] = useState(false);
  const api = window.kroo?.backup;

  useEffect(() => {
    if (!api) return;
    const load = () => void api.list().then(setList);
    load();
    return api.onChange(load);
  }, [api]);
  if (!api || !main) return null;

  const now = async () => {
    setBusy('now');
    setMsg(null);
    const r = await api.now();
    setBusy('');
    setMsg(r.ok ? { ok: true, text: 'Copia hecha.' } : { ok: false, text: r.error ?? 'No se pudo hacer la copia.' });
    void api.list().then(setList);
  };
  const restore = async (b: KrooBackupInfo) => {
    if (!confirm(`¿Volver a tus datos de ${ago(b.at)}?\n\nAntes guardo una copia de lo que tienes ahora, por si quieres deshacerlo. KROO se recargará.`)) return;
    setBusy(b.name);
    setMsg(null);
    const r = await api.restore(b.name);
    // Si ha ido bien, la ventana se recarga sola y esto no llega a verse.
    setBusy('');
    if (!r.ok) setMsg({ ok: false, text: r.error ?? 'No se pudo restaurar.' });
  };
  const items = list?.items ?? [];
  const shown = all ? items : items.slice(0, 4);

  return (
    <div className="backup">
      <h3 className="backup__title">Copias automáticas</h3>
      <label className="toggle">
        <input type="checkbox" checked={main.backupAuto} onChange={(e) => setSys({ backupAuto: e.target.checked })} />
        <span>Hacer una copia de seguridad cada día (se guardan las últimas 14)</span>
      </label>
      <div className="row-btns">
        <button className="btn btn--soft" onClick={() => void now()} disabled={!!busy}>
          <Save size={15} /> {busy === 'now' ? 'Guardando…' : 'Hacer copia ahora'}
        </button>
        <button className="btn btn--ghost" onClick={() => void api.open()}>
          <FolderOpen size={15} /> Abrir carpeta
        </button>
      </div>
      {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
      {items.length === 0 ? (
        <p className="muted small">Aún no hay copias. La primera se hace sola hoy{main.backupAuto ? '' : ' si activas la copia diaria'}.</p>
      ) : (
        <ul className="backup__list">
          {shown.map((b) => (
            <li key={b.name}>
              <span className="backup__when">
                <b>{ago(b.at)}</b>
                <span className="muted small">
                  {REASON[b.reason]} · {Math.max(1, Math.round(b.size / 1024)).toLocaleString('es-ES')} KB
                </span>
              </span>
              <button className="btn btn--ghost btn--sm" onClick={() => void restore(b)} disabled={!!busy}>
                <ArchiveRestore size={14} /> {busy === b.name ? 'Restaurando…' : 'Restaurar'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > 4 && (
        <button className="link" onClick={() => setAll((x) => !x)}>
          {all ? 'Ver menos' : `Ver las ${items.length}`}
        </button>
      )}
      <p className="muted small">
        Se guardan en {list?.dir || 'Documentos\\KROO\\Copias'}: tareas, notas, hábitos, rutinas, memoria, conversación, ajustes y recordatorios. Tus claves no (siguen cifradas aparte), y lo que vive
        en tu cuenta de KROOPY ya está en KROOPY.
      </p>
    </div>
  );
}
