// Ajustes → Isla y «KROO»: forma de la isla y la palabra de activación (entrenar tu voz, sensibilidad, prueba).
import { Cpu, Ear, Mic, Music2, RotateCcw, Square } from 'lucide-react';
import { useMusic } from '../music';
import { useEffect, useRef, useState } from 'react';
import { actions, getData, useData } from '../store';
import type { Sensitivity } from '../wake/engine';
import { Enroller, loadModel, onModelChange, saveModel, WakeListener } from '../wake/listener';

const SAMPLES = 5;
const SENS: { id: Sensitivity; label: string }[] = [
  { id: 'baja', label: 'Baja' },
  { id: 'normal', label: 'Normal' },
  { id: 'alta', label: 'Alta' },
];

/** Medidor de nivel del micro (sin re-renderizar React en cada trozo). */
function useMeter() {
  const ref = useRef<HTMLSpanElement>(null);
  const set = (l: number) => ref.current?.style.setProperty('--lvl', l.toFixed(3));
  return [ref, set] as const;
}

export function IslandSettings({ main, setSys }: { main: KrooMainSettings | null; setSys: (p: Partial<KrooMainSettings>) => void }) {
  const { settings } = useData();
  const music = useMusic();
  const [model, setModel] = useState(() => loadModel());
  const [keyOk, setKeyOk] = useState<boolean | null>(null);
  const [mode, setMode] = useState<'idle' | 'enroll' | 'test'>('idle');
  const [count, setCount] = useState(0);
  const [hint, setHint] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [heard, setHeard] = useState(0);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [localScore, setLocalScore] = useState<{ score: number; match: boolean } | null>(null);
  const [local, setLocal] = useState<KrooWakeLocalStatus | null>(null);
  const localReady = useRef(false);
  localReady.current = !!local?.ready && !local.training;
  const [meter, setLevel] = useMeter();
  const enroller = useRef<Enroller | null>(null);
  const tester = useRef<WakeListener | null>(null);

  useEffect(() => onModelChange(() => setModel(loadModel())), []);
  useEffect(() => {
    void window.kroo?.wakeLocal.status().then(setLocal);
    return window.kroo?.wakeLocal.onChange(setLocal);
  }, []);
  useEffect(() => {
    const check = () => void window.kroo?.key.status().then((k) => setKeyOk(k.configured));
    check();
    return window.kroo?.onKeysChanged(check);
  }, []);

  // Mientras entrenas o pruebas, la isla no busca «KROO» (y no se pisan los micros).
  useEffect(() => {
    window.kroo?.reportStatus(mode === 'idle' ? 'idle' : 'training');
    return () => window.kroo?.reportStatus('idle');
  }, [mode]);
  useEffect(
    () => () => {
      enroller.current?.stop();
      tester.current?.stop();
    },
    [],
  );

  const stopAll = () => {
    enroller.current?.stop();
    enroller.current = null;
    tester.current?.stop();
    tester.current = null;
    setLevel(0);
    setMode('idle');
  };

  const startEnroll = async () => {
    stopAll();
    setMsg(null);
    setHint('');
    setCount(0);
    const e = new Enroller({
      onLevel: setLevel,
      onHint: setHint,
      onSample: (n) => {
        setCount(n);
        setHint('');
        if (n < SAMPLES) return;
        const m = e.build();
        e.stop();
        enroller.current = null;
        saveModel(m);
        setModel(m);
        setMode('idle');
        setLevel(0);
        actions.setSettings({ wakeWord: true });
        setMsg({ ok: true, text: '¡Listo! Ya conozco tu voz. Estoy preparando la comprobación en tu PC; mientras tanto ya puedes decir «KROO, ¿qué hora es?».' });
        // La comprobación local se entrena con el audio de las mismas muestras (en memoria; no se guarda).
        const audios = e.audios.map((a) => a.slice().buffer as ArrayBuffer);
        void window.kroo?.wakeLocal.train(audios).then((r) => {
          if (r.ok) setMsg({ ok: true, text: '¡Listo! Ya conozco tu voz y compruebo «KROO» aquí, en tu PC. Prueba a decir «KROO, ¿qué hora es?».' });
          else setMsg({ ok: false, text: `${r.error ?? 'No pude preparar la comprobación local.'} Mientras, lo compruebo con OpenAI.` });
        });
      },
    });
    enroller.current = e;
    setMode('enroll');
    try {
      await e.start();
    } catch {
      setMode('idle');
      setMsg({ ok: false, text: 'No puedo usar el micrófono. Revisa en Windows: Configuración → Privacidad → Micrófono.' });
    }
  };

  const startTest = async () => {
    if (!model) return;
    stopAll();
    setMsg(null);
    setHeard(0);
    setLastScore(null);
    setLocalScore(null);
    const t = new WakeListener(
      { model, sensitivity: settings.wakeSensitivity, verify: true },
      {
        onLevel: setLevel,
        onScore: (r) => setLastScore(Math.max(0, Math.min(100, Math.round((1 - (r.distance - r.threshold * 0.5) / r.threshold) * 100)))),
        // En la prueba no se graba la orden: si está la comprobación local, se enseña su resultado.
        onCandidate: (wav) => {
          t.abortCapture();
          const st = getData().settings;
          if (st.wakeVerify === 'openai' || !localReady.current) return setHeard((h) => h + 1);
          void window.kroo?.wakeLocal.verify(wav, st.wakeSensitivity).then((r) => {
            if (!r.ok) return setHeard((h) => h + 1);
            setLocalScore({ score: Math.round(r.score * 100), match: r.match });
            if (r.match) setHeard((h) => h + 1);
          });
        },
        onError: (m) => {
          setMsg({ ok: false, text: m });
          stopAll();
        },
      },
    );
    tester.current = t;
    setMode('test');
    await t.start();
  };

  useEffect(() => tester.current?.setOptions({ sensitivity: settings.wakeSensitivity }), [settings.wakeSensitivity]);

  const islandOn = main?.island ?? true;
  const where = settings.wakeVerify;
  const pct = Math.round((local?.progress ?? 0) * 100);
  const learned =
    local && (local.learnedPos || local.learnedNeg)
      ? ` Ya ha aprendido de ${local.learnedPos} ${local.learnedPos === 1 ? 'acierto' : 'aciertos'} y ${local.learnedNeg} ${local.learnedNeg === 1 ? 'falsa alarma' : 'falsas alarmas'}.`
      : '';
  const localLine =
    where === 'openai'
      ? 'Algo más preciso con mucho ruido, pero cada comprobación envía ese trozo de audio a OpenAI y cuesta un poco.'
      : local?.training
        ? 'Preparándolo con tus muestras…'
        : local?.ready
          ? `Gratis y sin internet: un modelo pequeño entrenado aquí con tus ${local.samples} muestras. Si alguna vez salta sin llamarlo, aprende de ello.${learned}`
          : model
            ? `Para usarla, vuelve a entrenar tu voz (ahora son ${SAMPLES} muestras). Mientras, lo compruebo con OpenAI.`
            : 'Se prepara sola al entrenar tu voz.';

  return (
    <>
      <label className="toggle">
        <input type="checkbox" checked={islandOn} disabled={!main} onChange={(e) => setSys({ island: e.target.checked })} />
        <span>Mostrar la isla arriba de la pantalla</span>
      </label>
      <div className="field">
        <span>Forma</span>
        <div className="seg">
          <button className={settings.islandStyle === 'island' ? 'is-active' : ''} onClick={() => actions.setSettings({ islandStyle: 'island' })}>
            <span className="shape-chip shape-chip--island" aria-hidden /> Isla flotante
          </button>
          <button className={settings.islandStyle === 'notch' ? 'is-active' : ''} onClick={() => actions.setSettings({ islandStyle: 'notch' })}>
            <span className="shape-chip shape-chip--notch" aria-hidden /> Notch
          </button>
        </div>
      </div>
      <p className="muted small">
        <b>Clic</b>: hablar · <b>Doble clic</b>: abrir KROO completo · <b>Clic derecho</b>: menú · <b>Arrastrar</b>: moverla a otro sitio
        (el notch se mueve a lo largo del borde de arriba; la isla flotante, a donde quieras). Con el atajo ({main?.hotkey ?? 'Alt+K'}) también te
        escucha.
      </p>
      <div className="row-actions">
        <button className="btn btn--ghost" disabled={!islandOn} onClick={() => window.kroo?.island.center()}>
          <RotateCcw size={14} /> Volver a centrarla
        </button>
      </div>

      <div className="wake-box music-box">
        <div className="wake-box__head">
          <Music2 size={16} />
          <b>Música en la isla</b>
          {main?.music !== false && music.np && <span className="pill pill--ok">{music.np.status === 'playing' ? `Suena en ${music.np.app}` : `En pausa · ${music.np.app}`}</span>}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={main?.music !== false} disabled={!main} onChange={(e) => setSys({ music: e.target.checked })} />
          <span>Enseñar lo que suena, con sus controles</span>
        </label>
        <div className="field">
          <span>De qué apps</span>
          <div className="seg">
            <button className={main?.musicSource !== 'spotify' ? 'is-active' : ''} disabled={!main || main.music === false} onClick={() => setSys({ musicSource: 'any' })}>
              Cualquiera (Spotify primero)
            </button>
            <button className={main?.musicSource === 'spotify' ? 'is-active' : ''} disabled={!main || main.music === false} onClick={() => setSys({ musicSource: 'spotify' })}>
              Solo Spotify
            </button>
          </div>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={main?.lyrics !== false} disabled={!main || main.music === false} onChange={(e) => setSys({ lyrics: e.target.checked })} />
          <span>Letra sincronizada</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={main?.lyricsIsland !== false}
            disabled={!main || main.music === false || main.lyrics === false}
            onChange={(e) => setSys({ lyricsIsland: e.target.checked })}
          />
          <span>Ver en la isla la línea que suena</span>
        </label>
        <p className="muted small">
          Lo que suena se lee de Windows (lo mismo que ves al subir el volumen con las teclas): no hace falta conectar tu cuenta de Spotify. Pasa el ratón por la isla
          para pausar o cambiar de canción, y pulsa la carátula para desplegar la letra. Para la letra, KROO busca el título, el artista, el álbum y la duración en
          lrclib.net (una base de datos abierta de letras); no se envía nada más.
        </p>
        {main?.music !== false && music.error && <p className="note note--error">{music.error}</p>}
      </div>

      <div className="wake-box">
        <div className="wake-box__head">
          <Ear size={16} />
          <b>Di «KROO» y te responde</b>
          <span className={`pill ${model ? 'pill--ok' : ''}`}>{model ? 'Voz entrenada' : 'Sin entrenar'}</span>
        </div>

        {mode === 'enroll' ? (
          <div className="wake-train">
            <div className="wake-dots">
              {Array.from({ length: SAMPLES }, (_, i) => (
                <span key={i} className={i < count ? 'is-done' : i === count ? 'is-now' : ''} />
              ))}
            </div>
            <p className="wake-train__say">
              Di «<b>KROO</b>» ({Math.min(count + 1, SAMPLES)} de {SAMPLES})
            </p>
            <span className="wake-meter" ref={meter} aria-hidden />
            <p className="muted small">{hint || 'Con tu voz normal, como cuando vayas a llamarme. Haz una pausa entre una y otra.'}</p>
            <button className="btn btn--ghost" onClick={stopAll}>
              <Square size={14} /> Cancelar
            </button>
          </div>
        ) : mode === 'test' ? (
          <div className="wake-train">
            <p className="wake-train__say">{heard ? `¡Te he oído! (${heard})` : 'Di «KROO» para probar…'}</p>
            <span className="wake-meter" ref={meter} aria-hidden />
            <p className="muted small">
              {lastScore === null ? 'Habla y verás aquí cuánto se parece a tu «KROO».' : `Parecido con tu «KROO»: ${lastScore}%.`}
              {localScore && ` Comprobado en tu PC: ${localScore.score}% ${localScore.match ? '✓' : '(no lo cuento)'}.`} En la prueba no te respondo, solo compruebo
              que te reconozco.
            </p>
            <button className="btn btn--ghost" onClick={stopAll}>
              <Square size={14} /> Terminar la prueba
            </button>
          </div>
        ) : (
          <>
            <p className="muted small">
              Graba {SAMPLES} veces cómo dices «KROO». Te reconozco aquí, en tu PC, sin enviar nada; solo cuando te oigo decir «KROO» envío esa frase a OpenAI para
              entenderla y te contesto con la voz que hayas elegido arriba.
            </p>
            <div className="row-btns">
              <button className="btn btn--lime" onClick={() => void startEnroll()}>
                <Mic size={15} /> {model ? 'Volver a entrenar' : 'Entrenar mi voz'}
              </button>
              {model && (
                <button className="btn btn--soft" onClick={() => void startTest()}>
                  Probar
                </button>
              )}
              {model && (
                <button
                  className="btn btn--ghost"
                  onClick={() => {
                    if (!confirm('¿Borrar tu «KROO» grabado? Tendrás que volver a entrenar.')) return;
                    saveModel(null);
                    void window.kroo?.wakeLocal.clear();
                    actions.setSettings({ wakeWord: false });
                  }}
                >
                  <RotateCcw size={14} /> Borrar
                </button>
              )}
            </div>
          </>
        )}

        <label className="toggle">
          <input type="checkbox" checked={settings.wakeWord && !!model} disabled={!model} onChange={(e) => actions.setSettings({ wakeWord: e.target.checked, wakePausedUntil: 0 })} />
          <span>Escuchar «KROO» en segundo plano</span>
        </label>
        {settings.wakeWord && model && settings.wakePausedUntil > Date.now() && (
          <p className="note">
            En pausa hasta las {new Date(settings.wakePausedUntil).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}.{' '}
            <button className="link" onClick={() => actions.setSettings({ wakePausedUntil: 0 })}>
              Reanudar ahora
            </button>
          </p>
        )}
        <div className="field">
          <span>Sensibilidad</span>
          <div className="seg">
            {SENS.map((x) => (
              <button key={x.id} className={settings.wakeSensitivity === x.id ? 'is-active' : ''} onClick={() => actions.setSettings({ wakeSensitivity: x.id })}>
                {x.label}
              </button>
            ))}
          </div>
          <span className="muted small">
            Antes de reaccionar, KROO comprueba en silencio que de verdad has dicho «KROO»: si no, no suena ni se abre nada. Si aun así no te oye, súbela; si
            confirma demasiado a menudo, bájala o vuelve a entrenar en el sitio donde lo usas (y con el ruido de siempre).
          </span>
        </div>
        <div className="field">
          <span>Dónde se comprueba</span>
          <div className="seg">
            <button className={where !== 'openai' ? 'is-active' : ''} onClick={() => actions.setSettings({ wakeVerify: 'local' })}>
              <Cpu size={14} /> En tu PC
            </button>
            <button className={where === 'openai' ? 'is-active' : ''} onClick={() => actions.setSettings({ wakeVerify: 'openai' })}>
              Con OpenAI
            </button>
          </div>
          <span className="muted small">{localLine}</span>
          {where !== 'openai' && local?.training && (
            <div className="wl-prog" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="up-bar__track">
                <i style={{ width: `${pct}%` }} />
              </div>
              <span>{pct} %</span>
            </div>
          )}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={settings.wakeChime} onChange={(e) => actions.setSettings({ wakeChime: e.target.checked })} />
          <span>Sonido al oír «KROO»</span>
        </label>
        {keyOk === false && <p className="note note--error">Para entender lo que dices tras «KROO» necesito la clave de OpenAI (Cerebro).</p>}
        {!islandOn && settings.wakeWord && model && <p className="note note--error">La isla está oculta: actívala para que pueda oír «KROO».</p>}
        {msg && <p className={`note ${msg.ok ? '' : 'note--error'}`}>{msg.text}</p>}
        <p className="muted small">
          Mientras escucho «KROO», Windows muestra el icono del micrófono. Para silenciarme un rato: clic derecho en la isla o en el icono de la bandeja → «Pausar
          «KROO» 1 hora». Si salta varias veces seguidas sin llamarlo (un vídeo, una llamada), me vuelvo más exigente yo solo.
        </p>
      </div>
    </>
  );
}
