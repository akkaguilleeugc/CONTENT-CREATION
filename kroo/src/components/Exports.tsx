// Panel «Vídeos exportados» (página Contenido): la carpeta que vigila KROO, los últimos vídeos que has exportado
// y, para cada uno, subtítulos .srt y copy + hashtags para su proyecto de KROOPY.
import { Captions, Check, Copy, FolderOpen, FolderSearch, PenLine, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kroopyOn, useKroopy } from '../kroopy';
import { makeCaption, makeSubtitles, matchProject, sizeText, transcriptOf, useStudio } from '../studio';
import type { SubStyle } from '../subtitles';

const ago = (at: number) => {
  const m = Math.round((Date.now() - at) / 60000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '');
};
const folderName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

function Row({ f, open, onOpen, onForget, onChange }: { f: KrooExport; open: boolean; onOpen: () => void; onForget: () => void; onChange: () => void }) {
  const { snap } = useKroopy();
  const live = (snap?.projects ?? []).filter((p) => p.stage !== 'published');
  const [projectId, setProjectId] = useState<string>(() => matchProject(f.name)?.id ?? '');
  const project = live.find((p) => p.id === projectId) ?? null;
  const [style, setStyle] = useState<SubStyle>('normal');
  const [step, setStep] = useState('');
  const [srt, setSrt] = useState<{ ok: boolean; text: string } | null>(f.srt ? { ok: true, text: `Subtítulos guardados: ${folderName(f.srt)}` } : null);
  const [cap, setCap] = useState<{ caption: string; hashtags: string } | null>(null);
  const [capBusy, setCapBusy] = useState(false);
  const [capMsg, setCapMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const subtitles = async () => {
    if (step) return;
    setSrt(null);
    try {
      const r = await makeSubtitles(f, { style, projectTitle: project?.title, onStep: setStep });
      setSrt({ ok: true, text: `${r.cues} subtítulos guardados en ${folderName(r.path)}` });
      onChange();
    } catch (e) {
      setSrt({ ok: false, text: (e as Error).message });
    } finally {
      setStep('');
    }
  };
  const caption = async () => {
    if (capBusy) return;
    setCapBusy(true);
    setCapMsg(null);
    try {
      setCap(await makeCaption(f, project));
    } catch (e) {
      setCapMsg({ ok: false, text: (e as Error).message });
    } finally {
      setCapBusy(false);
    }
  };
  const saveCaption = async () => {
    if (!cap || !project) return;
    const r = await window.kroo?.kroopy.op('project.update', { id: project.id, patch: { caption: cap.caption, hashtags: cap.hashtags } });
    setCapMsg(r?.ok ? { ok: true, text: `Guardado en «${project.title}».` } : { ok: false, text: r?.error ?? 'No se pudo guardar en KROOPY.' });
  };
  const copy = async () => {
    if (!cap) return;
    await navigator.clipboard.writeText(`${cap.caption}\n\n${cap.hashtags}`.trim());
    setCapMsg({ ok: true, text: 'Copiado: pégalo al publicar.' });
  };

  return (
    <li className={`ex-row ${open ? 'is-open' : ''}`}>
      <div className="ex-row__head">
        <button className="ex-row__main" onClick={onOpen} aria-expanded={open}>
          <span className="ex-row__icon" aria-hidden>
            <Captions size={16} />
          </span>
          <span className="ex-row__text">
            <b title={f.name}>{f.name}</b>
            <span className="muted small">
              {sizeText(f.size)} · {ago(f.at)}
              {f.srt ? ' · con subtítulos' : ''}
            </span>
          </span>
        </button>
        <button className="btn btn--icon btn--ghost" onClick={() => void window.kroo?.studio.reveal(f.id)} aria-label={`Mostrar ${f.name} en la carpeta`} title="Mostrar en la carpeta">
          <FolderOpen size={15} />
        </button>
        <button className="btn btn--icon btn--ghost" onClick={onForget} aria-label={`Quitar ${f.name} de la lista`} title="Quitar de la lista">
          <X size={15} />
        </button>
      </div>

      {open && (
        <div className="ex-row__body">
          {snap && (
            <label className="ex-field">
              <span>Proyecto</span>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Ninguno</option>
                {live.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="ex-block">
            <div className="ex-block__head">
              <b>Subtítulos (.srt)</b>
              <div className="seg seg--sm" role="group" aria-label="Estilo de subtítulos">
                <button className={style === 'normal' ? 'is-active' : ''} onClick={() => setStyle('normal')}>
                  Frases
                </button>
                <button className={style === 'corto' ? 'is-active' : ''} onClick={() => setStyle('corto')}>
                  Cortos (TikTok)
                </button>
              </div>
            </div>
            <p className="muted small">Se guardan al lado del vídeo, listos para CapCut, Premiere o YouTube. El audio se envía a OpenAI para transcribirlo.</p>
            <div className="ex-actions">
              <button className="btn btn--soft" onClick={() => void subtitles()} disabled={!!step}>
                <Captions size={15} /> {step || (f.srt ? 'Hacerlos de nuevo' : 'Hacer subtítulos')}
              </button>
              {f.srt && !step && (
                <button className="btn btn--ghost btn--sm" onClick={() => void window.kroo?.studio.reveal(f.id, true)}>
                  <FolderOpen size={14} /> Ver el .srt
                </button>
              )}
            </div>
            {srt && <p className={`ex-msg ${srt.ok ? '' : 'ex-msg--err'}`}>{srt.text}</p>}
          </div>

          <div className="ex-block">
            <div className="ex-block__head">
              <b>Copy y hashtags</b>
            </div>
            <p className="muted small">
              {transcriptOf(f.path) ? 'Usa lo que dices en el vídeo' : 'Con los subtítulos hechos, usa también lo que dices en el vídeo'}
              {project ? `, el guion de «${project.title}»` : ''}
              {kroopyOn() ? ' y tu forma de escribir.' : '.'}
            </p>
            <div className="ex-actions">
              <button className="btn btn--soft" onClick={() => void caption()} disabled={capBusy}>
                {cap ? <Sparkles size={15} /> : <PenLine size={15} />} {capBusy ? 'Escribiendo…' : cap ? 'Otra versión' : 'Escribir el copy'}
              </button>
            </div>
            {cap && (
              <div className="ex-cap">
                <textarea value={cap.caption} onChange={(e) => setCap({ ...cap, caption: e.target.value })} rows={4} aria-label="Copy" />
                <input value={cap.hashtags} onChange={(e) => setCap({ ...cap, hashtags: e.target.value })} aria-label="Hashtags" />
                <div className="ex-actions">
                  {project && kroopyOn() && (
                    <button className="btn btn--lime" onClick={() => void saveCaption()}>
                      <Check size={15} /> Guardar en el proyecto
                    </button>
                  )}
                  <button className="btn btn--ghost" onClick={() => void copy()}>
                    <Copy size={15} /> Copiar
                  </button>
                </div>
              </div>
            )}
            {capMsg && <p className={`ex-msg ${capMsg.ok ? '' : 'ex-msg--err'}`}>{capMsg.text}</p>}
          </div>
        </div>
      )}
    </li>
  );
}

export function ExportsPanel() {
  const [st, refresh] = useStudio();
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const ref = useRef<HTMLElement>(null);

  // «Preparar» desde la isla: abre el último vídeo y lo enseña.
  useEffect(() => {
    const show = () => {
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      ref.current?.classList.add('is-flash');
      window.setTimeout(() => ref.current?.classList.remove('is-flash'), 1400);
    };
    const onArg = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== 'export') return;
      void window.kroo?.studio.list().then((s) => setOpen(s.files[0]?.id ?? null));
      window.setTimeout(show, 120);
    };
    window.addEventListener('kroo:page-arg', onArg);
    if (sessionStorage.getItem('kroo.pageArg') === 'content:export') {
      sessionStorage.removeItem('kroo.pageArg');
      onArg(new CustomEvent('kroo:page-arg', { detail: 'export' }));
    }
    return () => window.removeEventListener('kroo:page-arg', onArg);
  }, []);
  useEffect(() => {
    if (!open && st.files[0] && Date.now() - st.files[0].at < 10 * 60_000) setOpen(st.files[0].id);
  }, [st.files[0]?.id]);

  const folder = async (mode: 'pick' | 'clear') => {
    const r = await window.kroo?.studio.folder(mode);
    if (r && !r.ok && !r.canceled) setMsg(r.error ?? 'No se pudo usar esa carpeta.');
    else setMsg('');
    refresh();
  };
  const pick = async () => {
    const f = await window.kroo?.studio.pick();
    if (!f) return;
    refresh();
    setOpen(f.id);
  };

  return (
    <section className="card ex" ref={ref} aria-labelledby="ex-title">
      <div className="card__head">
        <div>
          <h2 id="ex-title">
            <Captions size={16} /> Vídeos exportados
          </h2>
          <p className="muted small">
            {st.dir ? (
              <>
                {st.watching ? 'Vigilando' : 'Carpeta'} <b title={st.dir}>{folderName(st.dir)}</b>: cuando exportes un vídeo ahí, KROO te avisa para preparar subtítulos y copy.
              </>
            ) : (
              'Elige la carpeta donde exportas (CapCut, Premiere, DaVinci…) y KROO te avisará de cada vídeo nuevo.'
            )}
          </p>
        </div>
        <div className="ex-head-actions">
          <button className="btn btn--ghost btn--sm" onClick={() => void pick()}>
            <FolderSearch size={14} /> Elegir un vídeo
          </button>
          <button className={`btn btn--sm ${st.dir ? 'btn--ghost' : 'btn--lime'}`} onClick={() => void folder('pick')}>
            <FolderOpen size={14} /> {st.dir ? 'Cambiar carpeta' : 'Elegir carpeta'}
          </button>
        </div>
      </div>
      {st.dir && (
        <div className="ex-opts">
          <label className="toggle">
            <input type="checkbox" checked={st.notify} onChange={(e) => void window.kroo?.setMainSettings({ exportsNotify: e.target.checked }).then(refresh)} />
            <span>Avisarme en la isla cuando exporte un vídeo</span>
          </label>
          <button className="link" onClick={() => void folder('clear')}>
            Dejar de vigilar
          </button>
        </div>
      )}
      {msg && <p className="ex-msg ex-msg--err">{msg}</p>}
      {st.files.length === 0 ? (
        <p className="empty">{st.dir ? 'Aún no has exportado nada desde que KROO vigila la carpeta.' : 'Sin vídeos todavía.'}</p>
      ) : (
        <ul className="ex-list">
          {st.files.slice(0, 6).map((f) => (
            <Row key={f.id} f={f} open={open === f.id} onOpen={() => setOpen(open === f.id ? null : f.id)} onForget={() => void window.kroo?.studio.forget(f.id).then(refresh)} onChange={refresh} />
          ))}
        </ul>
      )}
    </section>
  );
}
