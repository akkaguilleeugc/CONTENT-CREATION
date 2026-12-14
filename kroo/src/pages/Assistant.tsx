import { ArrowUp, CircleStop, KeyRound, Mic, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Page } from '../App';
import { ask, cancel, listen, toolDone, useAssistant } from '../assistant';
import { PageHead, Wordmark } from '../components/Brand';
import { Core, statusLabel } from '../components/Core';
import { useMood } from '../mood';
import { actions, useData } from '../store';

const SUGGESTIONS = [
  'Dame el informe del día',
  '¿Qué tiempo hace hoy?',
  '¿Cómo va el PC?',
  'Pon una sesión de enfoque de 25 minutos',
  'Recuérdame beber agua en 30 minutos',
  'Abre YouTube y busca música para concentrarme',
];

function greeting(h: number) {
  if (h < 6) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Markdown mínimo para las respuestas escritas: negritas, cursivas, código y listas. */
function Rich({ text }: { text: string }) {
  const lines = text.split('\n');
  const inline = (s: string, k: number) =>
    s.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={`${k}-${i}`}>{part.slice(2, -2)}</strong>;
      if (/^`[^`]+`$/.test(part)) return <code key={`${k}-${i}`}>{part.slice(1, -1)}</code>;
      if (/^\*[^*]+\*$/.test(part)) return <em key={`${k}-${i}`}>{part.slice(1, -1)}</em>;
      return part;
    });
  return (
    <>
      {lines.map((l, i) => {
        const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
        if (li) return <div key={i} className="md-li">{inline(li[1], i)}</div>;
        if (!l.trim()) return <div key={i} className="md-gap" />;
        return <p key={i}>{inline(l.replace(/^#+\s*/, ''), i)}</p>;
      })}
    </>
  );
}

export default function Assistant({ go, keyReady, hotkey }: { go: (p: Page) => void; keyReady: boolean | null; hotkey: string }) {
  const data = useData();
  const a = useAssistant();
  const mood = useMood();
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const busy = a.status === 'thinking' || a.status === 'answering' || a.status === 'transcribing';
  const address = data.settings.address || data.settings.name;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [data.chat.length, a.live, a.tool]);

  const send = (q: string) => {
    if (!q.trim()) return;
    setText('');
    void ask(q, { voice: false });
  };

  const micActive = a.status === 'listening';

  return (
    <div className="page page--assistant">
      <PageHead
        title={<Wordmark height={48} />}
        stop={false}
        sub={
          <>
            {greeting(new Date().getHours())}
            {address ? `, ${address}` : ''}. Háblame o escríbeme. Desde cualquier sitio: <kbd>{hotkey}</kbd>
          </>
        }
        right={
          data.chat.length > 0 && (
            <button className="btn btn--ghost" onClick={() => confirm('¿Borrar la conversación?') && actions.clearChat()}>
              <Trash2 size={16} /> Nueva conversación
            </button>
          )
        }
      />

      <div className="assist">
        <section className="assist__core">
          <Core status={a.status} size={300} mood={mood} onClick={() => (micActive ? listen() : busy ? cancel() : listen())} />
          <div className={`core-status core-status--${a.status}`}>
            <span className="core-status__dot" />
            {a.tool || statusLabel[a.status]}
          </div>
          {a.heard && (a.status === 'transcribing' || a.status === 'thinking' || a.status === 'answering' || a.status === 'speaking') && <p className="core-heard">«{a.heard}»</p>}
          {a.status === 'error' && a.error && <p className="core-error">{a.error}</p>}
          <div className="core-actions">
            <button className={`mic ${micActive ? 'is-on' : ''}`} onClick={() => listen()} aria-label={micActive ? 'Dejar de escuchar' : 'Hablar con KROO'} title={micActive ? 'Enviar ya' : 'Hablar'}>
              <Mic size={26} />
            </button>
            {(busy || a.status === 'speaking') && (
              <button className="btn btn--ghost btn--round" onClick={cancel} aria-label="Parar" title="Parar">
                <CircleStop size={20} />
              </button>
            )}
          </div>
          {keyReady === false && (
            <div className="connect card">
              <KeyRound size={18} />
              <div>
                <strong>Conecta el cerebro de KROO</strong>
                <span>Pega tu clave de OpenAI (la misma que usa KROOPY) en Ajustes.</span>
              </div>
              <button className="btn btn--lime" onClick={() => go('settings')}>
                Conectar
              </button>
            </div>
          )}
        </section>

        <section className="assist__chat card">
          <div className="chat" ref={listRef}>
            {data.chat.length === 0 && !a.live && (
              <div className="chat__hello">
                <Sparkles size={20} />
                <h2>¿En qué puedo ayudarte?</h2>
                <p>Puedo gestionar tus tareas, hábitos y notas, ponerte recordatorios, abrir apps y webs, mirar el tiempo, buscar en internet y vigilar tu PC.</p>
                <div className="chips">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} className="chip-btn" onClick={() => send(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {data.chat.map((m) => (
              <div key={m.id} className={`msg msg--${m.role} ${m.error ? 'msg--error' : ''}`}>
                {m.role === 'assistant' ? <Rich text={m.text} /> : <p>{m.text}</p>}
                {m.tools && m.tools.length > 0 && (
                  <div className="msg__tools">
                    {m.tools.map((t) => (
                      <span key={t} className="tool-chip">
                        {toolDone[t] ?? t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {(a.status === 'thinking' || a.status === 'answering') && (
              <div className="msg msg--assistant msg--live">
                {a.live ? <Rich text={a.live} /> : <span className="typing"><i /><i /><i /></span>}
                {a.tool && <div className="msg__tools"><span className="tool-chip tool-chip--live">{a.tool}…</span></div>}
              </div>
            )}
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escribe a KROO…" aria-label="Mensaje para KROO" />
            <button type="button" className={`btn btn--icon btn--ghost ${micActive ? 'is-on' : ''}`} onClick={() => listen()} aria-label="Hablar">
              <Mic size={18} />
            </button>
            <button type="submit" className="btn btn--primary btn--icon" disabled={!text.trim()} aria-label="Enviar">
              <ArrowUp size={18} />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
