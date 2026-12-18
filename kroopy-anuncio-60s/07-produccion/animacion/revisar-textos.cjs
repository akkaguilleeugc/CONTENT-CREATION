// Revisión automática: textos cortados con «…» y textos visibles que se salen del encuadre.
// uso (desde kroopy-anuncio-60s/): NODE_PATH=$(npm root -g) node 07-produccion/animacion/revisar-textos.cjs $PWD/07-produccion/animacion/anuncio.html h|v [paso]
const { chromium } = require('playwright');
const GPU_ARGS = ['--force-gpu-mem-available-mb=12000', '--force-gpu-mem-discardable-limit-mb=12000'];
const [file, fmt, stepArg] = process.argv.slice(2);
const step = Number(stepArg || 0.25);
(async () => {
  const V = fmt === 'v';
  const W = V ? 1080 : 1920, H = V ? 1920 : 1080;
  const browser = await chromium.launch({ args: GPU_ARGS });
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto('file://' + file + '?f=' + fmt);
  await page.evaluate(() => window.ready);
  const trunc = new Map(), out = new Map(), dev = new Map();
  for (let t = 0; t <= 60.001; t += step) {
    const r = await page.evaluate(([x, W, H]) => {
      window.render(x);
      const eff = (el) => { let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; o *= Number(cs.opacity); } return o; };
      const res = { trunc: [], out: [] };
      for (const el of document.querySelectorAll('.gtit, .task .tt')) {
        if (el.scrollWidth > el.clientWidth + 1 && eff(el) > 0.2) res.trunc.push(el.textContent);
      }
      // palabras de títulos, pastillas y cifras: visibles y sin blur fuerte, ¿se salen del plano?
      for (const el of document.querySelectorAll('.tw, .pill, .kicker, .chipimg')) {
        const o = eff(el); if (o < 0.6) continue;
        const b = el.getBoundingClientRect(); if (!b.width) continue;
        const m = 2;
        if (b.left < -m || b.top < -m || b.right > W + m || b.bottom > H + m) {
          let f = ''; for (let e = el; e && e !== document.body; e = e.parentElement) f += getComputedStyle(e).filter;
          if (/blur\(([3-9]|\d\d)/.test(f)) continue;           // en plena transición (desenfocado): no cuenta
          res.out.push(`${(el.textContent || el.className).trim().slice(0, 28)} [${b.left | 0},${b.top | 0} → ${b.right | 0},${b.bottom | 0}]`);
        }
      }
      // pantallas (móvil y portátil) nítidas que se salen del plano más de 8 px
      res.dev = [];
      for (const el of document.querySelectorAll('.phone__frame, .laptop__lid')) {
        const o = eff(el); if (o < 0.3) continue;
        const b = el.getBoundingClientRect(); if (!b.width) continue;
        const over = Math.max(-b.left, -b.top, b.right - W, b.bottom - H);
        if (over <= 8) continue;
        let f = ''; for (let e = el; e && e !== document.body; e = e.parentElement) f += getComputedStyle(e).filter;
        if (/blur\(([3-9]|\d\d)/.test(f)) continue;
        const img = el.querySelector('img'); res.dev.push(`${img ? img.src.split('/').pop() : el.className} sale ${over | 0}px [${b.left | 0},${b.top | 0} → ${b.right | 0},${b.bottom | 0}]`);
      }
      return res;
    }, [t, W, H]);
    for (const s of r.dev) { const k = s.replace(/ sale.*$/, ''); if (!dev.has(k)) dev.set(k, []); dev.get(k).push(t.toFixed(2) + ' ' + s.replace(/^.* sale /, '')); }
    for (const s of r.trunc) trunc.set(s, (trunc.get(s) || []).concat(t.toFixed(2)));
    for (const s of r.out) { const k = s.replace(/\[.*$/, ''); if (!out.has(k)) out.set(k, []); out.get(k).push(t.toFixed(2) + ' ' + s.match(/\[.*$/)[0]); }
  }
  console.log(`== ${fmt}: títulos cortados con «…» ==`);
  for (const [s, ts] of trunc) console.log(`  «${s}»  ${ts[0]}–${ts[ts.length - 1]} (${ts.length})`);
  console.log(`== ${fmt}: visibles fuera del plano ==`);
  for (const [s, ts] of out) console.log(`  ${s} ${ts.length}× · ${ts.slice(0, 3).join(' | ')}`);
  console.log(`== ${fmt}: pantallas nítidas fuera del plano ==`);
  for (const [s, ts] of dev) console.log(`  ${s} ${ts.length}× · ${ts[0]} … ${ts[ts.length - 1]}`);
  console.log('errores:', errs.length ? errs.join('\n') : 'ninguno');
  await browser.close();
})();
