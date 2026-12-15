// Ajustes → Permisos: qué puede hacer KROO en tu PC. Cada permiso se comprueba en el proceso principal de KROO,
// así que ni la IA ni nadie puede saltárselo desde la conversación.
import { Bell, FolderOpen, Power, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { setPerm, useMainSettings } from './Pc';

const PERMS: { key: KrooPermKey; icon: ReactNode; title: string; text: string }[] = [
  {
    key: 'notifications',
    icon: <Bell size={16} />,
    title: 'Leer las notificaciones de Windows',
    text: 'Las de WhatsApp, Instagram, correo, Teams… salen en la isla y KROO te las resume. Solo en memoria: no se guardan en disco y solo se envían a OpenAI si le preguntas por ellas.',
  },
  {
    key: 'control',
    icon: <SlidersHorizontal size={16} />,
    title: 'Controlar el PC',
    text: 'Música (play/pausa, siguiente), volumen, brillo, bloquear, capturas de pantalla, copiar al portapapeles y abrir la Configuración de Windows.',
  },
  {
    key: 'files',
    icon: <FolderOpen size={16} />,
    title: 'Buscar, abrir y leer tus archivos',
    text: 'Solo dentro de tus carpetas (Escritorio, Documentos, Descargas, Imágenes, Vídeos, Música y OneDrive). Nunca ejecuta programas ni scripts, ni borra nada.',
  },
  {
    key: 'power',
    icon: <Power size={16} />,
    title: 'Apagar, reiniciar, suspender y cerrar apps',
    text: 'Siempre te pide confirmación con un cuadro de Windows antes de hacerlo. Apagar y reiniciar esperan 1 minuto (se puede cancelar).',
  },
];

export function PermSettings() {
  const m = useMainSettings();
  const muted = m?.notifsMuted ?? [];
  return (
    <>
      <p className="muted small perm-intro">
        <ShieldCheck size={14} />
        <span>
          KROO nunca ejecuta comandos libres: solo las acciones de esta lista, y todo queda apuntado en <b>Tu PC → Lo que KROO ha hecho</b>.
        </span>
      </p>
      <ul className="list perm-list">
        {PERMS.map((p) => (
          <li key={p.key} className="perm">
            <span className="perm__icon">{p.icon}</span>
            <div className="perm__text">
              <b>{p.title}</b>
              <span className="muted small">{p.text}</span>
            </div>
            <label className="switch" title={m?.perms?.[p.key] ? 'Permitido' : 'No permitido'}>
              <input type="checkbox" checked={!!m?.perms?.[p.key]} disabled={!m} onChange={(e) => setPerm(p.key, e.target.checked)} aria-label={p.title} />
              <span className="switch__track" aria-hidden />
            </label>
          </li>
        ))}
      </ul>
      {!!m?.perms?.notifications && (
        <div className="perm-sub">
          <label className="toggle">
            <input type="checkbox" checked={m?.notifsIsland ?? true} onChange={(e) => window.kroo?.setMainSettings({ notifsIsland: e.target.checked })} />
            <span>Enseñar en la isla las notificaciones que lleguen (durante una sesión de enfoque esperan y te las resume al terminar)</span>
          </label>
          {!!muted.length && (
            <div className="perm-muted">
              <span className="muted small">No salen en la isla:</span>
              <div className="chips">
                {muted.map((a) => (
                  <button key={a} className="chip-btn" onClick={() => window.kroo?.notifs.mute(a, false)} title={`Volver a enseñar ${a}`}>
                    {a} <X size={12} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
