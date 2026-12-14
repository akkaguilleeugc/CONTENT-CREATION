import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Wordmark } from '../components/Brand';
import { Core } from '../components/Core';
import { actions } from '../store';

type Step = 0 | 1 | 2;

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>(0);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const finish = async (withKey: boolean) => {
    setMsg('');
    if (withKey && key.trim()) {
      setBusy(true);
      try {
        await window.kroo?.key.set(key.trim());
        const t = await window.kroo?.key.test();
        if (t && !t.ok) {
          setBusy(false);
          setMsg(t.error || 'No he podido conectar con esa clave.');
          return;
        }
      } catch {
        setBusy(false);
        setMsg('No he podido guardar la clave.');
        return;
      }
      setBusy(false);
    }
    actions.finishOnboarding({ name: name.trim(), address: address.trim(), city: city.trim() });
    onDone();
  };

  return (
    <div className="onboarding">
      <div className="onboarding__card card">
        <div className="onboarding__core">
          <Core size={220} status={step === 2 ? 'thinking' : 'idle'} />
        </div>
        <Wordmark height={30} />
        <div className="onboarding__steps" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i <= step ? 'is-on' : ''} />
          ))}
        </div>

        {step === 0 && (
          <>
            <h1 className="page-title">
              A tu servicio<span className="stop" />
            </h1>
            <p className="onboarding__lead">
              Soy KROO, tu asistente personal. Háblame o escríbeme: organizo tus tareas y hábitos, te recuerdo cosas, abro apps y webs, vigilo tu PC
              y te ayudo a concentrarte.
            </p>
            <button className="btn btn--lime btn--lg" onClick={() => setStep(1)}>
              Empezar <ArrowRight size={18} />
            </button>
          </>
        )}

        {step === 1 && (
          <form
            className="onboarding__form"
            onSubmit={(e) => {
              e.preventDefault();
              setStep(2);
            }}
          >
            <h2>Preséntate</h2>
            <label className="field">
              <span>¿Cómo te llamas?</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" maxLength={40} />
            </label>
            <label className="field">
              <span>¿Cómo quieres que te llame?</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Señor, jefe, tu nombre…" maxLength={30} />
            </label>
            <label className="field">
              <span>Tu ciudad (para el tiempo)</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Madrid" maxLength={60} />
            </label>
            <div className="row-btns">
              <button type="button" className="btn btn--ghost" onClick={() => setStep(0)}>
                Atrás
              </button>
              <button className="btn btn--primary" type="submit">
                Siguiente <ArrowRight size={16} />
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form
            className="onboarding__form"
            onSubmit={(e) => {
              e.preventDefault();
              void finish(true);
            }}
          >
            <h2>
              <KeyRound size={18} /> Conecta mi cerebro
            </h2>
            <p className="muted">
              Pienso, escucho y hablo con OpenAI. Pega tu clave de API (la misma que usas en KROOPY). Se guarda cifrada en este PC y solo se envía a OpenAI.
            </p>
            <label className="field">
              <span>Clave de OpenAI</span>
              <input type="password" autoFocus value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-…" autoComplete="off" spellCheck={false} />
            </label>
            <button type="button" className="link" onClick={() => window.kroo?.openUrl('https://platform.openai.com/api-keys')}>
              ¿Dónde consigo una clave?
            </button>
            {msg && <p className="note note--error">{msg}</p>}
            <div className="row-btns">
              <button type="button" className="btn btn--ghost" onClick={() => void finish(false)} disabled={busy}>
                Más tarde
              </button>
              <button className="btn btn--lime" type="submit" disabled={busy || !key.trim()}>
                <ShieldCheck size={16} /> {busy ? 'Comprobando…' : 'Conectar y empezar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
