// Renderiza cada fotograma clave de fotogramas.html a frames/<id>.jpg (Playwright + Chromium).
//   node 02-storyboard/render-fotogramas.cjs
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2100, height: 2100 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'fotogramas.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(800);
  for (const id of await p.$$eval('section.f', (s) => s.map((x) => x.id))) {
    await p.locator('#' + id).screenshot({ path: path.join(__dirname, 'frames', id + '.jpg'), type: 'jpeg', quality: 90 });
    process.stdout.write(id + ' ');
  }
  await b.close();
  console.log('\nlisto');
})();
