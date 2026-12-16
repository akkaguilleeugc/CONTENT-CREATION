// Genera el PDF de la propuesta (Playwright + Chromium).
//   node propuesta/render-propuesta.cjs            → KROO-anuncio-propuesta-v1.pdf (propuesta.html)
//   node propuesta/render-propuesta.cjs v2 [dir]   → KROO-anuncio-propuesta-v2.pdf (propuesta-v2.html), y PNG por página en [dir]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const v = process.argv[2] && /^v\d+$/.test(process.argv[2]) ? process.argv[2] : 'v1';
  const prev = process.argv[v === 'v1' && process.argv[2] !== 'v1' ? 2 : 3];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, v === 'v1' ? 'propuesta.html' : `propuesta-${v}.html`));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  const out = path.join(__dirname, '..', `KROO-anuncio-propuesta-${v}.pdf`);
  await p.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true });
  if (prev) {
    const n = await p.$$eval('section.pg', (s) => s.length);
    for (let i = 0; i < n; i++) await p.locator('section.pg').nth(i).screenshot({ path: path.join(prev, `p${String(i + 1).padStart(2, '0')}.png`) });
  }
  await b.close();
  console.log('listo →', out);
})();
