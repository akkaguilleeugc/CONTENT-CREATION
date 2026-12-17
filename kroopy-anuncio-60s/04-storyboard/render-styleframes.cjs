// Renders the storyboard key frames (styleframes.html?f=…) to 04-storyboard/frames/*.jpg.
// Usage: node 04-storyboard/render-styleframes.cjs [F01 F06 …]   (needs Playwright with Chromium)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ALL = ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F07', 'F08', 'F09', 'F10', 'F11', 'F12', 'F13', 'V01', 'V06', 'V11', 'V13'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const html = path.join(__dirname, 'styleframes.html');
const out = path.join(__dirname, 'frames');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const f of list) {
    const v = f.startsWith('V');
    const page = await browser.newPage({ viewport: { width: v ? 1080 : 1920, height: v ? 1920 : 1080 }, deviceScaleFactor: 1 });
    await page.goto('file://' + html + '?f=' + f);
    await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, f + '.jpg'), type: 'jpeg', quality: 90 });
    await page.close();
    console.log('✔', f);
  }
  await browser.close();
})();
