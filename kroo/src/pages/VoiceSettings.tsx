// Ajustes → Voz: elegir quién pone la voz de KROO (ElevenLabs, OpenAI o Windows) y probarla.
import { KeyRound, Mic, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { say } from '../assistant';
import { actions, useData } from '../store';

const OPENAI_VOICES = ['onyx', 'ash', 'echo', 'fable', 'sage', 'verse', 'ballad', 'alloy', 'coral', 'nova', 'shimmer'];
/** La voz de KROO es GUILLE (tu voz de ElevenLabs). Si tu cuenta no la tiene, una de serie con aire de asistente. */
const isOwn = (v: { name: string }) => v.name.trim().toLowerCase() === 'guille';
const STOCK = ['daniel', 'george', 'brian', 'bill', 'adam'];

type Voice = { id: string; name: string; desc: string };
type Model = { id: string; name: string; spanish: boolean };

const ENGINES = [
  { id: 'elevenlabs', label: 'ElevenLabs' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'windows', label: 'Windows' },
] as const;

export function VoiceSettings() {
  const { settings } = useData();
  const [key, setKey] = useState<{ configured: boolean; hint: string } | null>(null);
  const [keyText, setKeyText] = useState('');
  const [voices, setVoices] = useState<Voice[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pickDefault = (list: Voice[]) => {
    const current = list.find((v) => v.id === settings.elevenVoice);
    // Una voz elegida a mano se respeta; una de serie puesta sola antes pasa a GUILLE en cuanto está en la cuenta.
    const own = list.find(isOwn);
    if (current && !(own && own.id !== current.id && STOCK.some((p) => current.name.toLowerCase().startsWith(p)))) return;
    const best = own ?? STOCK.map((p) => list.find((v) => v.name.toLowerCase().startsWith(p))).find(Boolean) ?? list[0];
    if (best) actions.setSettings({ elevenVoice: best.id, elevenVoiceName: best.name });
  };

  const load = async (quiet = false) => {
    if (!window.kroo) return;
    setBusy(true);
    const [v, m] = await Promise.all([window.kroo.eleven.voices(), window.kroo.eleven.models()]);
    setBusy(false);
    if (v.error) {
      if (!quiet) setMsg({ ok: false, text: v.error });
      return false;
    }
    setVoices(v.voices);
    setModels(m);
    pickDefault(v.voices);
    if (!quiet) setMsg({ ok: true, text: `Conectado: ${v.voices.length} voces en tu cuenta.` });
    return true;
  };

  useEffect(() => {
    window.kroo?.eleven.status().then((k) => {
      setKey(k);
      if (k.configured) void load(true);
    });
  }, []);

  const saveKey = async (value: string) => {
    if (!window.kroo) return;
    setMsg(null);
    const k = await window.kroo.eleven.set(value);
    setKey(k);
    setKeyText('');
    if (!value) {
      setVoices([]);
      if (settings.ttsEngine === 'elevenlabs') actions.setSettings({ ttsEngine: 'openai' });
      setMsg({ ok: true, text: 'Clave de ElevenLabs borrada de este PC.' });
      return;
    }
    if (await load()) actions.setSettings({ ttsEngine: 'elevenlabs' });
  };

  const test = async () => {
    setMsg(null);
    const r = await say(`A su servicio${settings.address ? `, ${settings.address}` : ''}. Todos los sistemas en línea.`);
    const name = r.engine === 'elevenlabs' ? `ElevenLabs (${settings.elevenVoiceName || 'voz elegida'})` : r.engine === 'openai' ? 'OpenAI' : 'Windows';
    if (r.error) setMsg({ ok: false, text: `${r.error} He hablado con la voz de ${name}.` });
    else if (r.engine !== 'none') setMsg({ ok: true, text: `Voz de ${name}.` });
  };

  const engine = settings.ttsEngine;
  const voiceList = voices.length ? voices : settings.elevenVoice ? [{ id: settings.elevenVoice, name: settings.elevenVoiceName || settings.elevenVoice, desc: '' }] : [];
  const modelList = models.length ? models : [{ id: settings.elevenModel, name: settings.elevenModel, spanish: true }];
  const current = voices.find((v) => v.id === settings.elevenVoice);

  return (
    <>
      <div className="field">
        <span>Quién pone la voz</span>
        <div className="seg">
          {ENGINES.map((e) => (
            <button key={e.id} className={engine === e.id ? 'is-active' : ''} onClick={() => actions.setSettings({ ttsEngine: e.id })}>
              {e.label}
            </button>
          ))}
        </div>
      </div>

      {engine === 'elevenlabs' && (
        <>
          <p className="muted">
            Clave de ElevenLabs:{' '}
            {key?.configured ? <b className="ok">guardada ({key.hint})</b> : <b className="warn">sin clave</b>}. Se guarda cifrada y solo se envía a
            ElevenLabs.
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
              placeholder={key?.configured ? 'Pega otra clave para cambiarla' : 'sk_…'}
              autoComplete="off"
              spellCheck={false}
              aria-label="Clave de ElevenLabs"
            />
            <button className="btn btn--primary" type="submit" disabled={busy || !keyText.trim()}>
              <KeyRound size={15} /> Guardar
            </button>
          </form>
          <div className="row-btns">
            {key?.configured && (
              <button className="btn btn--ghost" onClick={() => confirm('¿Borrar la clave de ElevenLabs de este PC?') && void saveKey('')}>
                Borrar clave
              </button>
            )}
            <button className="link" onClick={() => window.kroo?.openUrl('https://elevenlabs.io/app/settings/api-keys')}>
              Conseguir una clave
            </button>
          </div>

          {key?.configured && (
            <>
              <div className="field">
                <span>Voz de ElevenLabs</span>
                <div className="voice-row">
                  <select
                    value={settings.elevenVoice}
                    onChange={(e) => {
                      const v = voiceList.find((x) => x.id === e.target.value);
                      actions.setSettings({ elevenVoice: e.target.value, elevenVoiceName: v?.name ?? '' });
                    }}
                  >
                    {!settings.elevenVoice && <option value="">Elige una voz…</option>}
                    {voiceList.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <button className="btn btn--soft btn--icon" onClick={() => void load()} disabled={busy} title="Actualizar la lista de voces" aria-label="Actualizar la lista de voces">
                    <RefreshCw size={15} className={busy ? 'spin' : ''} />
                  </button>
                </div>
                {current?.desc && <span className="muted small">{current.desc}</span>}
              </div>
              <div className="field">
                <span>Modelo</span>
                <select value={settings.elevenModel} onChange={(e) => actions.setSettings({ elevenModel: e.target.value })}>
                  {modelList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.id === 'eleven_multilingual_v2' ? ' (máxima calidad)' : /flash/.test(m.id) ? ' (más rápido)' : ''}
                      {m.spanish ? '' : ' · sin español'}
                    </option>
                  ))}
                </select>
              </div>
              <p className="muted small">
                ¿Quieres otra voz? En ElevenLabs → Voice Library, pulsa «Add to my voices» y luego actualiza la lista aquí.
              </p>
            </>
          )}
        </>
      )}

      {engine === 'openai' && (
        <div className="field">
          <span>Voz de OpenAI</span>
          <select value={settings.voice} onChange={(e) => actions.setSettings({ voice: e.target.value })}>
            {OPENAI_VOICES.map((v) => (
              <option key={v} value={v}>
                {v.charAt(0).toUpperCase() + v.slice(1)}
                {v === 'onyx' ? ' (recomendada)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {engine === 'windows' && <p className="muted">Uso las voces instaladas en Windows: gratis y sin internet, pero más robóticas.</p>}

      <div className="row-btns">
        <button className="btn btn--lime" onClick={() => void test()}>
          <Mic size={15} /> Probar voz
        </button>
      </div>
      <label className="toggle">
        <input type="checkbox" checked={settings.speakReplies} onChange={(e) => actions.setSettings({ speakReplies: e.target.checked })} />
        <span>Leer en voz alta también lo que te respondo por escrito</span>
      </label>
      <div className="field">
        <span>Seguir la conversación</span>
        <div className="seg">
          {(
            [
              ['question', 'Si KROO pregunta algo'],
              ['always', 'Siempre'],
              ['off', 'Nunca'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className={(settings.followUp ?? 'question') === id ? 'is-active' : ''} onClick={() => actions.setSettings({ followUp: id })}>
              {label}
            </button>
          ))}
        </div>
        <span className="muted small">
          Tras contestarte por voz, KROO sigue escuchando unos segundos para que respondas sin volver a decir «KROO». Si no dices nada, se calla y suelta el micrófono.
        </span>
      </div>
      {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
      <p className="muted small">Si ElevenLabs falla (sin créditos o sin internet), hablo con la voz de OpenAI y, si tampoco puedo, con la de Windows.</p>
    </>
  );
}
