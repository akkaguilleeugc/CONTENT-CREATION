// Real KROOPY screens with Spanish demo data, for the 60 s ad proposal.
// Uso: con «npx vite --port 5182 --strictPort» en marcha en la raíz del repo,
//   NODE_PATH=$(npm root -g) node kroopy-anuncio-60s/06-assets/capturar-pantallas.cjs kroopy-anuncio-60s/06-assets/screens
const { chromium } = require('playwright');
const path = require('path');
const BASE = 'http://localhost:5182';
const OUT = process.argv[2] || path.join(__dirname, 'shots');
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
};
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
    await p.evaluate(async ({ ES, theme }) => {
      const { useStore } = await import('/src/lib/store.ts');
      const { buildSample } = await import('/src/lib/sample.ts');
      for (let i = 0; i < 100 && !useStore.getState().hydrated; i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 1200));
      const st = useStore.getState();
      st.setSettings({ onboarded: true, usageStats: false, theme, profile: { ...st.settings.profile, name: 'Alex' } });
      const s = buildSample(useStore.getState().settings);
      for (const k of Object.keys(s)) for (const it of s[k] || []) { if (it && typeof it === 'object' && 'demo' in it) it.demo = false; if (it && it.title && ES[it.title]) it.title = ES[it.title]; }
      useStore.getState().loadSample(s);
    }, { ES, theme });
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
      await p.screenshot({ path: path.join(OUT, `${name}${r === '/' ? '-home' : r.replace('/', '-')}.png`) });
    }
    await ctx.close();
  }
  await b.close();
})();
