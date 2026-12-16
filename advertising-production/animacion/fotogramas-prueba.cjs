// Fotogramas sueltos para revisar la animación sin renderizarla entera.
// uso: node animacion/fotogramas-prueba.cjs h|v <carpeta-salida> 3.5 12.8 ...
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const [fmt, out, ...ts] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const V = fmt === 'v';
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: V ? 1080 : 1920, height: V ? 1920 : 1080 }, deviceScaleFactor: 1 })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('file://' + path.join(__dirname, 'anuncio.html') + '?f=' + fmt);
  await page.evaluate(() => window.ready);
  for (const t of ts) {
    await page.evaluate((x) => window.render(x), Number(t));
    await page.screenshot({ path: path.join(out, `${fmt}-${String(t).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 85 });
  }
  console.log('errores:', errs.length ? errs.join('\n') : 'ninguno');
  await browser.close();
})();
