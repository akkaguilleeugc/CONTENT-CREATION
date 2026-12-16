import { Brain, CalendarDays, Database, Wallet, Download, Info, Keyboard, KeyRound, Palette, Timer, Trash2, User, Volume2, BellRing, Sparkles, Link2, Sunrise, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PageHead } from '../components/Brand';
import { Icon } from '../components/Icon';
import { focus } from '../focus';
import { actions, dayKey, getData, replaceAll, resetAll, useData } from '../store';
import { IslandSettings } from './IslandSettings';
import { BriefingSettings, KroopySettings } from './KroopySettings';
import { CalendarSettings } from './CalendarSettings';
import { UpdateSettings } from './UpdateSettings';
import { PermSettings } from './PermSettings';
import { VoiceSettings } from './VoiceSettings';
import { BackupSettings, SpendSettings } from './CareSettings';

const HOTKEYS = ['Alt+K', 'Ctrl+Alt+K', 'Ctrl+Shift+Space', 'Alt+Space', 'Ctrl+Alt+J', 'F9'];
const IDEA_HOTKEYS = ['Alt+I', 'Ctrl+Alt+I', 'Alt+N', 'F8'];

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = Math.round(Number(text));
    const v = Number.isFinite(n) && text.trim() !== '' ? Math.min(max, Math.max(min, n)) : value;
    setText(String(v));
    if (v !== value) onChange(v);
  };
  return (
    <label className="field field--inline">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span className="muted">min</span>
    </label>
  );
}

function Section({ icon, title, children, wide, id }: { icon: ReactNode; title: string; children: ReactNode; wide?: boolean; id?: string }) {
  return (
    <section className={`card settings ${wide ? 'settings--wide' : ''}`} id={id}>
      <h2>
        <span className="settings__icon">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function fmtWhen(ts: number) {
  const d = new Date(ts);
  const same = dayKey(d) === dayKey();
  return same
    ? `hoy a las ${d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function Settings({ onKeyChange, onHotkey, focusSection }: { onKeyChange: () => void; onHotkey: (h: string) => void; focusSection?: string }) {
  const { settings, memories } = useData();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');

  // Cerebro
  const [keyInfo, setKeyInfo] = useState<{ configured: boolean; hint: string } | null>(null);
  const [keyText, setKeyText] = useState('');
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [keyBusy, setKeyBusy] = useState(false);

  // Sistema
  const [main, setMain] = useState<KrooMainSettings | null>(null);
  const [hotkeyErr, setHotkeyErr] = useState('');
  const [ideaErr, setIdeaErr] = useState('');
  const [reminders, setReminders] = useState<KrooReminder[]>([]);

  useEffect(() => {
    if (!focusSection) return;
    const el = document.getElementById(`ajustes-${focusSection}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.classList.add('settings--flash');
    const t = window.setTimeout(() => el?.classList.remove('settings--flash'), 1600);
    return () => window.clearTimeout(t);
  }, [focusSection]);

  useEffect(() => {
    window.kroo?.key.status().then(setKeyInfo);
    window.kroo?.mainSettings().then(setMain);
    const load = () => window.kroo?.reminders().then(setReminders);
    load();
    const off = window.kroo?.onReminder(() => load());
    return () => off?.();
  }, []);

  const saveKey = async (value: string) => {
    if (!window.kroo) return;
    setKeyBusy(true);
    setKeyMsg(null);
    const info = await window.kroo.key.set(value);
    setKeyInfo(info);
    setKeyText('');
    onKeyChange();
    if (value) {
      const t = await window.kroo.key.test(settings.model || undefined);
      setKeyMsg(t.ok ? { ok: true, text: `Conectado. Modelo: ${t.model}.` } : { ok: false, text: t.error || 'La clave no funciona.' });
    } else setKeyMsg({ ok: true, text: 'Clave borrada de este PC.' });
    setKeyBusy(false);
  };

  const testKey = async () => {
    if (!window.kroo) return;
    setKeyBusy(true);
    setKeyMsg(null);
    const t = await window.kroo.key.test(settings.model || undefined);
    setKeyMsg(t.ok ? { ok: true, text: `Todo bien. Modelo: ${t.model}.` } : { ok: false, text: t.error || 'La clave no funciona.' });
    setKeyBusy(false);
  };

  const setSys = async (patch: Partial<KrooMainSettings>) => {
    if (!window.kroo) return;
    const r = await window.kroo.setMainSettings(patch);
    setMain(r.settings);
    setHotkeyErr(r.hotkey.ok ? '' : r.hotkey.error || 'Ese atajo no está disponible.');
    if (patch.ideaHotkey !== undefined) setIdeaErr(r.ideaHotkey && !r.ideaHotkey.ok ? r.ideaHotkey.error || 'Ese atajo no está disponible.' : '');
    onHotkey(r.settings.hotkey);
  };

  const setTimer = (patch: Partial<typeof settings>) => {
    actions.setSettings(patch);
    focus.refresh();
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify(getData(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kroo-copia-${dayKey()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg('Copia de seguridad descargada.');
  };

  const importData = async (f: File) => {
    try {
      const json = JSON.parse(await f.text());
      if (!json || typeof json !== 'object' || !('tasks' in json)) throw new Error('formato');
      if (confirm('Esto reemplazará tus datos actuales por los de la copia. ¿Continuar?')) {
        replaceAll({ ...json, onboarded: true });
        setMsg('Copia restaurada.');
      }
    } catch {
      setMsg('Ese archivo no es una copia válida de KROO.');
    }
  };

  return (
    <div className="page page--settings">
      <PageHead title="Ajustes" sub="Afina a KROO a tu gusto." />

      <div className="settings-grid">
        <Section icon={<Link2 size={16} />} title="Cuenta de KROOPY" id="ajustes-kroopy">
          <KroopySettings />
        </Section>

        <Section icon={<Sunrise size={16} />} title="Resumen del día y avisos" id="ajustes-briefing">
          <BriefingSettings main={main} setSys={(p) => void setSys(p)} />
        </Section>

        <Section icon={<CalendarDays size={16} />} title="Calendario" id="ajustes-calendario">
          <CalendarSettings main={main} setSys={(p) => void setSys(p)} />
        </Section>

        <Section icon={<User size={16} />} title="Tú">
          <label className="field">
            <span>Tu nombre</span>
            <input value={settings.name} onChange={(e) => actions.setSettings({ name: e.target.value })} placeholder="¿Cómo te llamas?" maxLength={40} />
          </label>
          <label className="field">
            <span>Cómo te llama KROO</span>
            <input value={settings.address} onChange={(e) => actions.setSettings({ address: e.target.value })} placeholder="Señor, jefe, tu nombre…" maxLength={30} />
          </label>
          <label className="field">
            <span>Tu ciudad (para el tiempo)</span>
            <input value={settings.city} onChange={(e) => actions.setSettings({ city: e.target.value })} placeholder="Madrid" maxLength={60} />
          </label>
        </Section>

        <Section icon={<Brain size={16} />} title="Cerebro (OpenAI)">
          <p className="muted">
            Estado:{' '}
            {keyInfo?.configured ? (
              <b className="ok">conectado ({keyInfo.hint})</b>
            ) : (
              <b className="warn">sin clave</b>
            )}
            . La clave se guarda cifrada con Windows y solo se envía a OpenAI.
          </p>
          <form
            className="key-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (keyText.trim()) void saveKey(keyText.trim());
            }}
          >
            <input
              type="password"
              value={keyText}
              onChange={(e) => setKeyText(e.target.value)}
              placeholder={keyInfo?.configured ? 'Pega otra clave para cambiarla' : 'sk-…'}
              autoComplete="off"
              spellCheck={false}
              aria-label="Clave de OpenAI"
            />
            <button className="btn btn--primary" type="submit" disabled={keyBusy || !keyText.trim()}>
              <KeyRound size={15} /> Guardar
            </button>
          </form>
          <div className="row-btns">
            <button className="btn btn--soft" onClick={testKey} disabled={keyBusy || !keyInfo?.configured}>
              {keyBusy ? 'Comprobando…' : 'Probar conexión'}
            </button>
            {keyInfo?.configured && (
              <button
                className="btn btn--ghost"
                onClick={() => {
                  if (confirm('¿Borrar la clave de OpenAI de este PC?')) void saveKey('');
                }}
                disabled={keyBusy}
              >
                Borrar clave
              </button>
            )}
            <button className="link" onClick={() => window.kroo?.openUrl('https://platform.openai.com/api-keys')}>
              Conseguir una clave
            </button>
          </div>
          {keyMsg && <p className={`note ${keyMsg.ok ? '' : 'note--error'}`}>{keyMsg.text}</p>}
          <label className="field">
            <span>Modelo</span>
            <input
              value={settings.model}
              onChange={(e) => actions.setSettings({ model: e.target.value.trim() })}
              placeholder="Automático (el más nuevo, como KROOPY)"
              spellCheck={false}
            />
          </label>
        </Section>

        <Section icon={<Wallet size={16} />} title="Gasto del mes" id="ajustes-gasto">
          <SpendSettings main={main} setSys={(p) => void setSys(p)} />
        </Section>

        <Section icon={<Volume2 size={16} />} title="Voz">
          <VoiceSettings />
        </Section>

        <Section icon={<ShieldCheck size={16} />} title="Permisos" id="ajustes-permisos">
          <PermSettings />
        </Section>

        <Section icon={<Sparkles size={16} />} title="Isla y «KROO»" id="ajustes-island">
          <IslandSettings main={main} setSys={(p) => void setSys(p)} />
        </Section>

        <Section icon={<Keyboard size={16} />} title="Atajo y sistema">
          <div className="field">
            <span>Atajo para llamarme desde cualquier sitio</span>
            <select value={main?.hotkey ?? 'Alt+K'} onChange={(e) => void setSys({ hotkey: e.target.value })} disabled={!main}>
              {[...new Set([...(main ? [main.hotkey] : []), ...HOTKEYS])].map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          {hotkeyErr && <p className="note note--error">{hotkeyErr}</p>}
          <div className="field">
            <span>Atajo para guardar lo copiado como idea</span>
            <select value={main?.ideaHotkey ?? 'Alt+I'} onChange={(e) => void setSys({ ideaHotkey: e.target.value })} disabled={!main}>
              {[...new Set([...(main?.ideaHotkey ? [main.ideaHotkey] : []), ...IDEA_HOTKEYS])].map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
              <option value="">Sin atajo</option>
            </select>
          </div>
          <p className="muted small">
            Copia un texto, un enlace o una imagen y pulsa el atajo: se guarda como idea en KROOPY (o en Notas). Con Mayús ({(main?.ideaHotkey || 'Alt+I').replace(/\+([^+]+)$/, '+Shift+$1')}) guarda una captura de la pantalla.
          </p>
          {ideaErr && <p className="note note--error">{ideaErr}</p>}
          <label className="toggle">
            <input type="checkbox" checked={main?.ideaAI ?? true} disabled={!main} onChange={(e) => void setSys({ ideaAI: e.target.checked })} />
            <span>Que la IA le ponga título (envía lo copiado a OpenAI solo al pulsar el atajo)</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={!!main?.autostart} disabled={!main} onChange={(e) => void setSys({ autostart: e.target.checked })} />
            <span>Arrancar con Windows (en segundo plano)</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={!!main?.keepInTray} disabled={!main} onChange={(e) => void setSys({ keepInTray: e.target.checked })} />
            <span>Al cerrar la ventana, seguir en la bandeja del sistema</span>
          </label>
        </Section>

        <Section icon={<Download size={16} />} title="Actualizaciones" id="ajustes-actualizaciones">
          <UpdateSettings main={main} setSys={(p) => void setSys(p)} />
        </Section>

        <Section icon={<Database size={16} />} title="Mi memoria">
          {memories.length === 0 ? (
            <p className="muted">Aún no recuerdo nada de ti. Dime «recuerda que…» y lo guardaré aquí.</p>
          ) : (
            <ul className="mem-list">
              {memories.map((m) => (
                <li key={m.id}>
                  <span>{m.text}</span>
                  <button className="icon-btn" title="Olvidar" onClick={() => actions.forget(m.id)}>
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section icon={<BellRing size={16} />} title="Recordatorios">
          {reminders.length === 0 ? (
            <p className="muted">No hay recordatorios. Prueba: «recuérdame en 20 minutos sacar la ropa».</p>
          ) : (
            <ul className="mem-list">
              {reminders.map((r) => (
                <li key={r.id}>
                  <span>
                    {r.text} <em className="muted">· {fmtWhen(r.at)}</em>
                  </span>
                  <button
                    className="icon-btn"
                    title="Cancelar"
                    onClick={async () => {
                      await window.kroo?.cancelReminder(r.id);
                      setReminders((x) => x.filter((y) => y.id !== r.id));
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section icon={<Timer size={16} />} title="Enfoque">
          <NumberField label="Sesión de enfoque" value={settings.focusMin} min={1} max={180} onChange={(n) => setTimer({ focusMin: n })} />
          <NumberField label="Descanso corto" value={settings.breakMin} min={1} max={60} onChange={(n) => setTimer({ breakMin: n })} />
          <NumberField label="Descanso largo" value={settings.longBreakMin} min={1} max={90} onChange={(n) => setTimer({ longBreakMin: n })} />
          <label className="toggle">
            <input type="checkbox" checked={settings.sound} onChange={(e) => actions.setSettings({ sound: e.target.checked })} />
            <span>Sonido al terminar cada fase</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={settings.notifications} onChange={(e) => actions.setSettings({ notifications: e.target.checked })} />
            <span>Notificaciones de Windows</span>
          </label>
        </Section>

        <Section icon={<Palette size={16} />} title="Tema">
          <div className="seg">
            <button className={settings.theme === 'dark' ? 'is-active' : ''} onClick={() => actions.setSettings({ theme: 'dark' })}>
              <Icon name="moon" size={16} /> Oscuro
            </button>
            <button className={settings.theme === 'light' ? 'is-active' : ''} onClick={() => actions.setSettings({ theme: 'light' })}>
              <Icon name="sun" size={16} /> Claro
            </button>
          </div>
        </Section>

        <Section icon={<Database size={16} />} title="Tus datos" wide>
          <p className="muted">
            Notas, memoria y conversación se guardan solo en este PC (y tareas y hábitos, si no usas KROOPY). Con KROOPY conectado, tus tareas, hábitos, ideas y
            proyectos viven en tu cuenta de KROOPY. Lo que hablas con KROO se envía a OpenAI para poder responderte.
          </p>
          <div className="row-btns">
            <button className="btn btn--soft" onClick={exportData}>
              <Icon name="download" /> Exportar copia
            </button>
            <button className="btn btn--soft" onClick={() => file.current?.click()}>
              <Icon name="upload" /> Restaurar copia
            </button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importData(f);
                e.target.value = '';
              }}
            />
            <button className="btn btn--soft" onClick={() => confirm('¿Borrar la conversación con KROO?') && actions.clearChat()}>
              Borrar conversación
            </button>
            <button
              className="btn btn--danger"
              onClick={() => {
                if (confirm('¿Borrar TODOS tus datos (tareas, hábitos, notas, memoria y conversación)? No se puede deshacer.')) resetAll();
              }}
            >
              <Icon name="trash" /> Borrar todo
            </button>
          </div>
          {msg && <p className="note">{msg}</p>}
          <BackupSettings main={main} setSys={(p) => void setSys(p)} />
        </Section>

        <Section icon={<Info size={16} />} title="Acerca de" wide>
          <p className="muted">
            KROO {__APP_VERSION__} · Tu asistente personal con la identidad de KROOPY. Atajos: {main?.hotkey ?? 'Alt+K'} para llamarme desde cualquier
            sitio, Ctrl+1 a Ctrl+9 para moverte entre secciones.
          </p>
        </Section>
      </div>
    </div>
  );
}
