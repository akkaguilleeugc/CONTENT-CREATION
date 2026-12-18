// Real KROOPY screens with Spanish demo data, for the 60 s ad proposal.
// Uso: con «npx vite --port 5182 --strictPort» en marcha en la raíz del repo,
//   NODE_PATH=$(npm root -g) node kroopy-anuncio-60s/06-assets/capturar-pantallas.cjs kroopy-anuncio-60s/06-assets/screens [kroopy-anuncio-60s/06-assets/ui]
// Con la segunda carpeta, además recorta elementos sueltos de la interfaz (PNG con esquinas transparentes, al borde exacto del elemento).
const { chromium } = require('playwright');
const path = require('path');
const BASE = 'http://localhost:5182';
const OUT = process.argv[2] || path.join(__dirname, 'shots');
const UI = process.argv[3];
// recortes: [archivo, texto que contiene, selector del elemento, preparación]
const CROPS = {
  'desk-dark/studio': [['kanban-tarjeta', 'Por qué dejé de perseguir', '.kcard']],
  'desk-dark/analytics': [['que-te-funciona-1', 'Tema: Lifestyle', '.ww__item'], ['que-te-funciona-2', 'Plataforma: TikTok', '.ww__item'],
    ['que-te-funciona-3', 'Formato: Vídeo vertical', '.ww__item'], ['que-te-funciona-4', 'Día: martes', '.ww__item']],
  'desk-dark/': [['progreso-semanal', 'Progreso semanal', '.panel.weekly', 'aros']],
  'phone-dark/': [['kroo-plan-movil', 'Deja que Kroo', '.panel.kroo-week']],
};
async function recorta(p, file, txt, sel, prep) {
  const h = await p.evaluateHandle(({ txt, sel, prep }) => {
    const leaf = [...document.querySelectorAll('body *')].find((e) => !e.children.length && (e.textContent || '').includes(txt));
    const el = leaf && leaf.closest(sel);
    if (!el) return null;
    if (prep === 'aros') {       // solo la cabecera y los cuatro aros, sin la gráfica de debajo
      for (let n = el.querySelector('.rings').nextElementSibling; n; n = n.nextElementSibling) n.style.display = 'none';
      el.style.height = 'auto'; el.style.alignSelf = 'start';
    }
    // todo lo que hay detrás del elemento, transparente; fuera lo fijo (barra de abajo, botón de KROO)
    const st = document.createElement('style');
    st.textContent = '.rc-anc::before,.rc-anc::after{display:none!important}html,body{background:transparent!important}';
    document.head.appendChild(st);
    for (let a = el.parentElement; a; a = a.parentElement) {
      a.classList.add('rc-anc');
      for (const [k, v] of [['background', 'transparent'], ['box-shadow', 'none'], ['backdrop-filter', 'none'], ['border-color', 'transparent']]) a.style.setProperty(k, v, 'important');
    }
    for (const e of document.querySelectorAll('body *')) if (!e.contains(el) && !el.contains(e) && getComputedStyle(e).position === 'fixed') e.style.visibility = 'hidden';
    el.scrollIntoView({ block: 'center' });
    return el;
  }, { txt, sel, prep });
  const el = h.asElement();
  if (!el) { console.log('recorte no encontrado:', file); return; }
  await p.waitForTimeout(300);
  await el.screenshot({ path: path.join(UI, file + '.png'), omitBackground: true });
}
const ES = {
  '24h in Madrid with a €50 budget': '24 h en Madrid con 50 €',
  '3 editing tricks that doubled my retention': '3 trucos de edición que duplicaron mi retención',
  'Honest opinion: is posting daily worth it?': '¿Merece la pena publicar cada día?',
  'Story time — my first brand deal': 'Storytime: mi primera colaboración',
  'Unboxing: the creator desk setup': 'Unboxing: mi escritorio de creador',
  'Morning routine, but realistic': 'Rutina de mañana, pero real',
  'Budget city guide — Lisbon': 'Guía low cost: Lisboa',
  'Camera settings I use for every reel': 'Los ajustes de cámara de todos mis reels',
  'Coffee spots you need to try': 'Cafeterías que tienes que probar',
  'Desk setup tour 2026': 'Tour de mi escritorio 2026',
  'I tried the 5AM creator routine for a week': 'Una semana levantándome a las 5',
  'Q&A — 10K followers special': 'Preguntas: especial 10K',
  'Why I stopped chasing trends': 'Por qué dejé de perseguir tendencias',
  'Back up footage to drive': 'Copia de seguridad del material',
  'Buy new SD cards': 'Comprar tarjetas SD',
  'Call with Lisbon tourism board': 'Llamada con turismo de Lisboa',
  'Export final cut — editing tricks video': 'Exportar el vídeo de trucos de edición',
  'Finish colour grading course module 3': 'Terminar el módulo 3 de color',
  'Invoice for October': 'Factura de octubre',
  'Plan next week’s content': 'Planificar el contenido de la semana',
  'Reply to brand email (Lisbon collab)': 'Responder a la marca (Lisboa)',
  'Write captions for Lisbon guide': 'Escribir los textos de la guía de Lisboa',
  'Shoot day — coffee spots': 'Día de rodaje: cafeterías',
  'Storyboard Q&A special': 'Storyboard del especial',
  'Editing block': 'Bloque de edición',
  'Dinner with friends': 'Cena con amigos',
  'Publish 12 videos this month': 'Publicar 12 vídeos este mes',
  'Reach 10K followers on TikTok': 'Llegar a 10K en TikTok',
  '2 long-form YouTube videos': '2 vídeos largos de YouTube',
  // hábitos, descripciones, etiquetas y registros de analítica (se ven en el móvil y el portátil)
  'Record content': 'Grabar contenido',
  'Read 20 pages': 'Leer 20 páginas',
  'Workout': 'Entreno',
  'Review analytics': 'Revisar analítica',
  'Challenge format: every euro on screen, tally at the end.': 'Formato reto: cada euro en pantalla y la cuenta al final.',
  'Lights, mic, arm — real costs and what I would skip.': 'Luces, micro y brazo: lo que cuesta de verdad y lo que me ahorraría.',
  'Pattern interrupts, J-cuts, captions in the safe zone.': 'Cortes de ritmo, cortes en J y subtítulos en la zona segura.',
  'Reach + follows': 'Alcance + seguidores',
  'Colour pass': 'Color', 'Captions': 'Subtítulos', 'Export 4K': 'Exportar en 4K',
  'Weekend in Porto (carousel)': 'Finde en Oporto (carrusel)',
  'Studio lights explained': 'Las luces de mi estudio',
  'Day in my life — launch week': 'Un día conmigo: semana de lanzamiento',
  'My first brand deal (story time)': 'Mi primera colaboración (storytime)',
  'Desk tour (old)': 'Tour del escritorio (antiguo)',
  'Q&A teaser': 'Avance de las preguntas',
  'Wide establishing shot of the street': 'Plano general de la calle',
  'Close-up latte art pour': 'Primer plano del arte latte',
  'Talking head intro': 'Intro hablando a cámara',
  'Ask barista first': 'Preguntar antes al barista',
};
// etiquetas: solo dentro de «tags» (palabras como «editing» también son estados internos de la app y no se tocan)
const TAGS = { challenge: 'reto', city: 'ciudad', setup: 'escritorio', gear: 'equipo', editing: 'edición', tutorial: 'tutorial', opinion: 'opinión' };
/** Traduce los textos de los datos de ejemplo que estén en ES (títulos, nombres, descripciones...) y las etiquetas. */
const TRAD = `(o, ES, TAGS) => { const go = (x) => { if (Array.isArray(x)) return x.map((v) => (v && typeof v === 'object' ? go(v) : v));
  if (x && typeof x === 'object') { for (const k of Object.keys(x)) { const v = x[k];
    if (k === 'tags' && Array.isArray(v)) x[k] = v.map((g) => TAGS[g] || g);
    else if (typeof v === 'string' && v.length > 3 && ES[v]) x[k] = ES[v]; else if (v && typeof v === 'object') x[k] = go(v); } } return x; }; return go(o); }`;
(async () => {
  const b = await chromium.launch();
  const mk = async (opts) => {
    const ctx = await b.newContext({ locale: 'es-ES', timezoneId: 'Europe/Madrid', ...opts });
    await ctx.addInitScript(() => {
      localStorage.setItem('kroopy-cloud-session', JSON.stringify({ token: 'tok-demo', user: { id: 'u-alex', email: 'alex@example.com' } }));
      localStorage.setItem('kroopy:storage-notice', '2');
    });
    await ctx.route('**/api/**', (r) => {
      const p = new URL(r.request().url()).pathname;
      const j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
      if (p === '/api/sync') return j(r.request().method() === 'GET' ? [] : { ok: true });
      if (p === '/api/ai/status') return j({ configured: true, provider: 'openai', voice: 'openai', usage: { month: 1.27, today: 0.08, messagesToday: 12 }, limits: { daily: 1, monthly: 12 }, plan: 'pro' });
      if (p === '/api/kroo/calendar/events') return j({ connected: false, events: [] });
      if (p.startsWith('/api/push')) return j({ publicKey: 'x', devices: 0 });
      return j({});
    });
    return ctx;
  };
  // seed once (IndexedDB is per origin + context, so seed in each context)
  const seed = async (p, theme) => {
    await p.goto(BASE + '/');
    await p.waitForTimeout(2000);
    await p.evaluate(async ({ ES, theme, TRAD, TAGS }) => {
      const { useStore } = await import('/src/lib/store.ts');
      const { buildSample } = await import('/src/lib/sample.ts');
      for (let i = 0; i < 100 && !useStore.getState().hydrated; i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 1200));
      const st = useStore.getState();
      // sin el aviso «Tu día» de KROO: en las capturas tapaba el inicio
      st.setSettings({ onboarded: true, usageStats: false, theme, profile: { ...st.settings.profile, name: 'Alex' }, kroo: { ...(st.settings.kroo || {}), briefing: false } });
      const s = buildSample(useStore.getState().settings);
      for (const k of Object.keys(s)) for (const it of s[k] || []) if (it && typeof it === 'object' && 'demo' in it) it.demo = false;
      (0, eval)(TRAD)(s, ES, TAGS);
      useStore.getState().loadSample(s);
    }, { ES, theme, TRAD, TAGS });
    await p.waitForTimeout(2500);
  };
  const pages = ['/', '/ideas', '/studio', '/calendar', '/tasks', '/trackers', '/analytics', '/gym', '/kroo'];
  for (const [name, opts, theme] of [
    ['desk-dark', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, 'dark'],
    ['desk-light', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, 'light'],
    ['phone-dark', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, 'dark'],
  ]) {
    const ctx = await mk(opts);
    const p = await ctx.newPage();
    await p.clock.install({ time: new Date('2026-12-17T09:05:00+01:00') });
    await p.clock.resume();
    await seed(p, theme);
    for (const r of pages) {
      await p.goto(BASE + r);
      await p.waitForTimeout(2200);
      await p.evaluate(() => {
        // textos de la interfaz que la app aún muestra en inglés con el idioma en español (ver README del anuncio)
        const PRIO = { high: 'Alta', urgent: 'Urgente', medium: 'Media', low: 'Baja' };
        // React parte «of {n}» en varios nodos de texto: se corrige el elemento entero cuando solo tiene texto
        for (const e of document.querySelectorAll('body *')) {
          if (e.children.length) continue;
          const t = (e.textContent || '').trim();
          let m;
          if ((m = t.match(/^of (\d+)$/))) e.textContent = `de ${m[1]}`;
          else if ((m = t.match(/^\+(\d+) more$/))) e.textContent = `+${m[1]} más`;
          else if (PRIO[t.toLowerCase()] && e.closest('.prio')) e.textContent = PRIO[t.toLowerCase()];
        }
        document.querySelectorAll('.prio span[style*="capitalize"]').forEach((e) => (e.style.textTransform = 'none'));
        // la agenda pone en mayúscula cada palabra de su subtítulo («Evento · Día De Grabación»): en español no va así
        document.querySelectorAll('.agenda__meta[style*="capitalize"]').forEach((e) => (e.style.textTransform = 'none'));
      });
      await p.waitForTimeout(150);
      await p.screenshot({ path: path.join(OUT, `${name}${r === '/' ? '-home' : r.replace('/', '-')}.png`) });
      if (UI) for (const c of CROPS[name + r] || []) await recorta(p, ...c);
    }
    await ctx.close();
  }
  await b.close();
})();
