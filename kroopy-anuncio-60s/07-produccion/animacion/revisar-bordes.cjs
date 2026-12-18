// Revisión automática de recortes: lista las imágenes, marcos de portátil y móvil, bases y pastillas que se salen del
// encuadre o quedan a menos de MARGEN px de un borde durante al menos MIN segundos seguidos (no se queja de lo que solo
// pasa en una transición). Lo que sale aquí se mira a ojo: un sangrado puede ser intencionado (remolino, móvil del cierre).
// uso (desde kroopy-anuncio-60s/): NODE_PATH=$(npm root -g) node 07-produccion/animacion/revisar-bordes.cjs \
//        $PWD/07-produccion/animacion/anuncio.html h|v [paso=0.25] [MARGEN=36] [MIN=0.75]
const { chromium } = require('playwright');
const path = require('path');
const GPU_ARGS = ['--force-gpu-mem-available-mb=12000', '--force-gpu-mem-discardable-limit-mb=12000'];
const [html, fmt, paso = '0.25', MARGEN = '36', MIN = '0.75'] = process.argv.slice(2);
(async () => {
  const V = fmt === 'v', W = V ? 1080 : 1920, H = V ? 1920 : 1080;
  const browser = await chromium.launch({ args: GPU_ARGS });
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  await page.goto('file://' + path.resolve(html) + '?f=' + fmt);
  await page.evaluate(() => window.ready);
  const hist = {};
  for (let t = 0; t <= 60.0001; t += +paso) {
    const r = await page.evaluate(([x, W, H, M]) => new Promise((res) => { window.render(x); requestAnimationFrame(() => requestAnimationFrame(() => {
      const out = [];
      const all = document.querySelectorAll('img, .laptop__lid, .laptop__base, .phone__frame, .pill');
      all.forEach((el, idx) => {
        const b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4) return;
        let p = el, o = 1, vis = true; while (p && p.nodeType === 1) { const cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden') { vis = false; break; } o *= +cs.opacity; p = p.parentElement; }
        if (!vis || o < 0.15) return;
        const m = Math.min(b.left, b.top, W - b.right, H - b.bottom);
        if (m < M && b.right > 0 && b.left < W && b.bottom > 0 && b.top < H) {
          const name = el.tagName === 'IMG' ? 'img:' + el.src.split('/').pop() : el.className + (el.closest('.laptop, [class]') && el.parentElement.querySelector('img') ? ':' + (el.parentElement.querySelector('img') || el.parentElement.parentElement.querySelector('img') || { src: '' }).src.split('/').pop() : '');
          out.push([idx + '|' + name, Math.round(m), [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)], +o.toFixed(2)]);
        }
      });
      res(out); })); }), [t, W, H, +MARGEN]);
    for (const [k, m, box, o] of r) (hist[k] = hist[k] || []).push([+t.toFixed(2), m, box, o]);
  }
  await browser.close();
  // agrupa en tramos seguidos
  const rows = [];
  for (const [k, arr] of Object.entries(hist)) {
    let seg = [arr[0]];
    const flush = () => { const d = seg[seg.length - 1][0] - seg[0][0] + +paso; if (d >= +MIN) { const worst = seg.reduce((a, b) => (b[1] < a[1] ? b : a)); rows.push([seg[0][0], seg[seg.length - 1][0], k, worst[1], worst[2], worst[3]]); } };
    for (let i = 1; i < arr.length; i++) { if (Math.abs(arr[i][0] - arr[i - 1][0] - +paso) < 1e-3) seg.push(arr[i]); else { flush(); seg = [arr[i]]; } }
    flush();
  }
  rows.sort((a, b) => a[0] - b[0]);
  for (const [a, b, k, m, box, o] of rows) console.log(`${a.toFixed(2)}–${b.toFixed(2)}  margen mín ${String(m).padStart(5)}  ${JSON.stringify(box)}  o ${o}  ${k}`);
  console.log('tramos:', rows.length);
})();
