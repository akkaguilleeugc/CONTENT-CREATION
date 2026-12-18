// Renderiza la animación fotograma a fotograma (Chromium sin ventana) y la codifica con ffmpeg.
// Cada fotograma se pinta con window.render(t) en t = n / 30: el resultado no depende de la velocidad del equipo.
//
// uso (desde kroopy-anuncio-60s/): NODE_PATH=$(npm root -g) node 07-produccion/animacion/render.cjs h|v <salida.mp4> [desde] [hasta] [calentar]
//   h → 1920×1080 CSS a escala 2 = 3840×2160 · v → 1080×1920 a escala 1
//   desde/hasta son números de fotograma (hasta excluido); sin ellos, los 1800.
//   calentar: fotograma desde el que se pinta sin grabar antes de «desde». Chromium fija la resolución de cada capa
//   (will-change) al crearla, así que un tramo que empieza a mitad de escena sale con los bordes algo distintos que en
//   el render seguido. Para empalmar un tramo nuevo sin salto de nitidez, calienta desde donde empezó el trozo original.
// tramos: render.cjs h|v <salida.mp4> 660-720,750-810 [calentar] graba solo esos tramos (hasta excluido), uno por archivo
//   (<salida>-660.mp4, <salida>-750.mp4…), en una sola pasada: entre tramos pinta sin grabar, como al calentar, así que
//   cada tramo sale igual que en el render seguido y no se pagan los ~2 s por fotograma de lo que no cambia.
// Sale solo vídeo (H.264, BT.709, yuv420p). El audio se une después (ver README).
const { chromium } = require('playwright');
// sin estos límites Chromium se queda sin memoria de teselas con tanta capa 3D y deja trozos sin pintar
const GPU_ARGS = ['--force-gpu-mem-available-mb=12000', '--force-gpu-mem-discardable-limit-mb=12000'];
const { spawn } = require('child_process');
const path = require('path');

const [fmt, out, a, b, c] = process.argv.slice(2);
if (!['h', 'v'].includes(fmt) || !out) { console.error('uso: node render.cjs h|v salida.mp4 [desde] [hasta] [calentar] · o: h|v salida.mp4 desde-hasta,desde-hasta [calentar]'); process.exit(2); }
const FPS = 30, TOTAL = 60 * FPS;
const LIST = /-/.test(a || '');
const ranges = LIST ? a.split(',').map((r) => r.split('-').map(Number)) : [[a ? Number(a) : 0, b ? Number(b) : TOTAL]];
const warm = Number((LIST ? b : c) ?? ranges[0][0]);
if (ranges.some(([x, y], i) => !(x >= 0 && x < y && y <= TOTAL) || (i > 0 && x < ranges[i - 1][1])) || !(warm >= 0 && warm <= ranges[0][0])) {
  console.error('tramos no válidos: crecientes, sin solaparse, dentro de 0–' + TOTAL + ' y con «calentar» antes del primero'); process.exit(2);
}
const V = fmt === 'v';
const CSS = V ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
const DSF = V ? 1 : 2;
const RATE = V ? ['-crf', '16', '-maxrate', '24M', '-bufsize', '48M', '-level', '4.2'] : ['-crf', '16', '-maxrate', '60M', '-bufsize', '120M', '-level', '5.1'];

function encoder(file) {
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', ...RATE,
    '-g', String(FPS), '-bf', '2', '-x264-params', 'keyint=30:min-keyint=30:scenecut=0',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-r', String(FPS), '-an', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  ff.done = new Promise((res, rej) => ff.on('close', (k) => (k === 0 ? res() : rej(new Error('ffmpeg ' + k)))));
  return ff;
}

(async () => {
  const browser = await chromium.launch({ args: GPU_ARGS });
  const page = await (await browser.newContext({ viewport: CSS, deviceScaleFactor: DSF })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('file://' + path.join(__dirname, 'anuncio.html') + '?f=' + fmt);
  await page.evaluate(() => window.ready);
  const paint = (n) => page.evaluate((x) => new Promise((r) => { window.render(x); requestAnimationFrame(() => requestAnimationFrame(r)); }), n / FPS);

  const t0 = Date.now();
  let n = warm;
  for (const [from, to] of ranges) {
    const n0 = n, tw = Date.now();
    for (; n < from; n++) await paint(n);   // sin grabar: calentar o saltar lo que hay entre dos tramos
    if (n0 < from) console.log(`${fmt} pintado sin grabar ${n0}–${from - 1} en ${((Date.now() - tw) / 1000).toFixed(0)} s`);
    const file = LIST ? `${out.replace(/\.mp4$/, '')}-${from}.mp4` : out;
    const ff = encoder(file), tc = Date.now();
    for (; n < to; n++) {
      await paint(n);
      // page.screenshot respeta la escala 2 (3840×2160); cuesta ~2 s por fotograma en 4K, por eso se reparte en tramos
      const png = await page.screenshot({ type: 'png', animations: 'disabled', caret: 'hide' });
      if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
      if ((n - from) % 150 === 149) {
        const k = n - from + 1, s = (Date.now() - tc) / 1000;
        console.log(`${fmt} ${n + 1}/${to} · ${(k / s).toFixed(2)} fps · quedan ~${Math.round(((to - n - 1) * s) / k / 60)} min`);
      }
    }
    ff.stdin.end();
    await ff.done;
    console.log(`${fmt} fotogramas ${from}–${to - 1} → ${path.basename(file)} en ${((Date.now() - tc) / 60000).toFixed(1)} min`);
  }
  await browser.close();
  console.log(`${fmt} listo en ${((Date.now() - t0) / 60000).toFixed(1)} min · errores: ${errs.length ? errs.join(' | ') : 'ninguno'}`);
})().catch((e) => { console.error(e); process.exit(1); });
