// Renderiza propuesta-v1.html a PDF (páginas de 1920×1080).
// Uso, desde kroopy-anuncio-60s/:  NODE_PATH=$(npm root -g) node propuesta/render-propuesta.cjs
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const html = path.resolve(__dirname, 'propuesta-v1.html');
  const out = path.resolve(__dirname, 'KROOPY-anuncio-60s-propuesta-v1.pdf');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto('file://' + html);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await page.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true });
  if (process.argv[2] === '--png') {
    const n = await page.locator('section.page').count();
    for (let i = 0; i < n; i++) {
      await page.locator('section.page').nth(i).screenshot({ path: path.resolve(process.argv[3] || __dirname, `p${String(i + 1).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 80 });
    }
  }
  await browser.close();
  console.log('OK', out);
})();
