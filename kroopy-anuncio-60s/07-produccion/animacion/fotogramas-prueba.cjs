// Fotogramas sueltos para revisar la animación sin renderizarla entera.
// uso (desde kroopy-anuncio-60s/): NODE_PATH=$(npm root -g) node 07-produccion/animacion/fotogramas-prueba.cjs h|v <carpeta> 3.5 12.8 ...
const { chromium } = require('playwright');
// sin estos límites Chromium se queda sin memoria de teselas con tanta capa 3D y deja trozos sin pintar
const GPU_ARGS = ['--force-gpu-mem-available-mb=12000', '--force-gpu-mem-discardable-limit-mb=12000'];
const path = require('path');
const fs = require('fs');
const [fmt, out, ...ts] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const V = fmt === 'v';
  const browser = await chromium.launch({ args: GPU_ARGS });
  const page = await (await browser.newContext({ viewport: { width: V ? 1080 : 1920, height: V ? 1920 : 1080 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  page.on('requestfailed', (r) => errs.push('no carga: ' + r.url()));
  await page.goto('file://' + path.join(__dirname, 'anuncio.html') + '?f=' + fmt);
  await page.evaluate(() => window.ready);
  for (const t of ts) {
    await page.evaluate((x) => new Promise((r) => { window.render(x); requestAnimationFrame(() => requestAnimationFrame(r)); }), Number(t));
    await page.screenshot({ path: path.join(out, `${fmt}-${Number(t).toFixed(2).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 82 });
  }
  console.log('errores:', errs.length ? errs.join('\n') : 'ninguno');
  await browser.close();
})();
