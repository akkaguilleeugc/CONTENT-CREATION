// Genera KROO-anuncio-propuesta-v1.pdf a partir de propuesta.html (Playwright + Chromium).
//   node propuesta/render-propuesta.cjs
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'propuesta.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  const out = path.join(__dirname, '..', 'KROO-anuncio-propuesta-v1.pdf');
  await p.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true });
  if (process.argv[2]) {
    // Vista previa de cada página en PNG (para revisar)
    const n = await p.$$eval('section.pg', (s) => s.length);
    for (let i = 0; i < n; i++) await p.locator('section.pg').nth(i).screenshot({ path: path.join(process.argv[2], `p${String(i + 1).padStart(2, '0')}.png`) });
  }
  await b.close();
  console.log('listo →', out);
})();
