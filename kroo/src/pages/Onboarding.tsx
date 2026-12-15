import { ArrowRight, CheckCircle2, ExternalLink, KeyRound, LogIn, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Wordmark } from '../components/Brand';
import { Core } from '../components/Core';
import { openKroopy, refreshKroopy } from '../kroopy';
import { actions } from '../store';

// 0 bienvenida · 1 cuenta de KROOPY · 2 preséntate · 3 cerebro (OpenAI)
type Step = 0 | 1 | 2 | 3;

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>(0);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [kpMsg, setKpMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const signIn = async () => {
    if (!window.kroo || !email.trim() || !password) return;
    setBusy(true);
    setKpMsg(null);
    const r = await window.kroo.kroopy.signIn(email.trim(), password);
    setPassword('');
    setBusy(false);
    if (!r.ok) {
      setKpMsg({ ok: false, text: r.error ?? 'No se pudo iniciar sesión.' });
      return;
    }
    await refreshKroopy();
    setKpMsg({ ok: true, text: `Conectado como ${email.trim()}. Ya tengo tus tareas, hábitos y proyectos.` });
    window.setTimeout(() => setStep(2), 1100);
  };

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
          <Core size={220} status={step === 3 || busy ? 'thinking' : 'idle'} />
        </div>
        <Wordmark height={30} />
        <div className="onboarding__steps" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={i <= step ? 'is-on' : ''} />
          ))}
        </div>

        {step === 0 && (
          <>
            <h1 className="page-title">
              A tu servicio<span className="stop" />
            </h1>
            <p className="onboarding__lead">
              Soy KROO, tu asistente personal. Háblame o escríbeme: llevo tus tareas, tu constancia en el gym y tu contenido de KROOPY, controlo tu PC y te
              aviso de lo importante.
            </p>
            <div className="onboarding__choices">
              <button className="btn btn--lime btn--lg" onClick={() => setStep(1)}>
                <LogIn size={18} /> Entrar con KROOPY
              </button>
              <button className="btn btn--ghost btn--lg" onClick={() => setStep(2)}>
                Empezar sin cuenta <ArrowRight size={18} />
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <form
            className="onboarding__form"
            onSubmit={(e) => {
              e.preventDefault();
              void signIn();
            }}
          >
            <h2>
              <LogIn size={18} /> Tu cuenta de KROOPY
            </h2>
            <p className="muted">
              El mismo email y contraseña que en kroopy.es. Así veo y cambio tus tareas, hábitos, ideas y vídeos, y lo que hagas aquí aparece en KROOPY. La contraseña
              no se guarda: solo una sesión cifrada en este PC.
            </p>
            <label className="field">
              <span>Email</span>
              <input type="email" autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.com" maxLength={120} />
            </label>
            <label className="field">
              <span>Contraseña</span>
              <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} />
            </label>
            {kpMsg && (
              <p className={`note ${kpMsg.ok ? '' : 'note--error'}`} role="status">
                {kpMsg.ok && <CheckCircle2 size={15} />} {kpMsg.text}
              </p>
            )}
            <button type="button" className="link" onClick={() => openKroopy('/')}>
              ¿Aún no tienes cuenta? Créala en KROOPY <ExternalLink size={12} />
            </button>
            <div className="row-btns">
              <button type="button" className="btn btn--ghost" onClick={() => setStep(2)} disabled={busy}>
                Ahora no
              </button>
              <button className="btn btn--lime" type="submit" disabled={busy || !email.trim() || !password || !!kpMsg?.ok}>
                <LogIn size={16} /> {busy ? 'Entrando…' : 'Iniciar sesión'}
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form
            className="onboarding__form"
            onSubmit={(e) => {
              e.preventDefault();
              setStep(3);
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

        {step === 3 && (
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
