/*
 * Instagram follow overlay renderer (transparent background).
 *
 *   node build.cjs                    # src.html + profile.json + avatar.jpg → ig-follow.html
 *   node render.cjs stills dir "[[name,t],…]"   # review stills over a dark backdrop
 *   node render.cjs cues              # sound cue times → out/ig-follow-cues.json (read by sfx.py)
 *   node render.cjs frames [workers] [from to]  # 3840×2160 RGBA PNG frames, 60 fps, 3 sub-frames blended (motion blur)
 *   node render.cjs encode            # ProRes 4444 (4K + 1080p), WebM VP9 alpha, green-screen MP4, preview MP4
 *
 * Motion blur is averaged in premultiplied alpha so moving edges never get dark fringes,
 * and the 1080p versions are box-downscaled from the 4K master (2×2 supersampling).
 */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const HERE = __dirname;
const HTML = 'file://' + path.join(HERE, 'ig-follow.html');
const OUT = path.join(HERE, '..', 'out');
const FRAMES = path.join(HERE, '..', 'frames', 'ig-follow');
const FPS = 60, SUB = 3;
const NAME = 'instagram-follow-overlay';

async function openPage(browser, { scale = 1, preview = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[page]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
  await page.goto(HTML + (preview ? '?preview' : ''));
  await page.evaluate(() => window.ready);
  const cdp = await ctx.newCDPSession(page);
  if (!preview) await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  return { page, cdp };
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('error', reject);
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`${cmd} exited ${c}`))));
  });
}

async function stills(dir, list) {
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const { page, cdp } = await openPage(browser, { preview: true });
  for (const [name, t] of list) {
    await page.evaluate((x) => window.seek(x), t);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    fs.writeFileSync(path.join(dir, `${name}.jpg`), Buffer.from(data, 'base64'));
  }
  await browser.close();
  console.log(list.length, 'stills →', dir);
}

async function cues() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const { page } = await openPage(browser);
  const c = await page.evaluate(() => window.CUES);
  fs.writeFileSync(path.join(OUT, 'ig-follow-cues.json'), JSON.stringify(c, null, 2));
  await browser.close();
  console.log('cues →', path.join(OUT, 'ig-follow-cues.json'));
}

/** Frames [f0, f1): SUB transparent PNG sub-frames each, averaged in premultiplied alpha. */
async function segment(browser, f0, f1, onFrame) {
  const { page } = await openPage(browser, { scale: 2 });
  const vf = `premultiply=inplace=1,tmix=frames=${SUB}:weights='${Array(SUB).fill(1).join(' ')}',select='eq(mod(n\\,${SUB})\\,${SUB - 1})',unpremultiply=inplace=1,format=rgba`;
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS * SUB), '-c:v', 'png', '-i', '-',
    '-vf', vf, '-fps_mode', 'passthrough', '-start_number', String(f0), '-c:v', 'png', '-compression_level', '1', path.join(FRAMES, 'f_%05d.png')],
  { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
  for (let f = f0; f < f1; f++) {
    for (let k = 0; k < SUB; k++) {
      // sub-frames centred on the frame time (shutter 180° → spread over half a frame)
      const t = (f + (k - (SUB - 1) / 2) * (0.5 / SUB)) / FPS;
      await page.evaluate((x) => window.seek(Math.max(0, x)), t);
      // Playwright's screenshot honours deviceScaleFactor (3840×2160); raw CDP would return 1920×1080
      const png = await page.screenshot({ type: 'png', omitBackground: true, animations: 'allow', caret: 'initial', scale: 'device' });
      if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    onFrame();
  }
  ff.stdin.end();
  await done;
  await page.close();
}

async function frames(workers = 4, from = null, to = null) {
  const partial = from !== null;
  if (!partial) fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  const browser0 = await chromium.launch();
  const { page } = await openPage(browser0);
  const dur = await page.evaluate(() => window.DUR);
  await browser0.close();
  const first = partial ? from : 0;
  const total = partial ? Math.min(to, Math.round(FPS * dur)) : Math.round(FPS * dur);
  const per = Math.ceil((total - first) / workers);
  const t0 = Date.now();
  let n = 0;
  const tick = () => { n++; if (n % 30 === 0) console.log(`frame ${n}/${total} · ${((Date.now() - t0) / 1000).toFixed(0)}s`); };
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const f0 = first + w * per, f1 = Math.min(total, f0 + per);
    if (f0 >= f1) return;
    const browser = await chromium.launch();
    await segment(browser, f0, f1, tick);
    await browser.close();
  }));
  console.log(total, 'frames →', FRAMES, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

async function encode() {
  fs.mkdirSync(OUT, { recursive: true });
  const WAV = path.join(OUT, 'ig-follow-sfx.wav');
  if (!fs.existsSync(WAV)) throw new Error('missing ' + WAV + ' (run sfx.py first)');
  const seq = ['-framerate', String(FPS), '-start_number', '0', '-i', path.join(FRAMES, 'f_%05d.png')];
  const q = ['-y', '-hide_banner', '-loglevel', 'error'];
  const down = 'format=rgba,premultiply=inplace=1,scale=1920:1080:flags=area,unpremultiply=inplace=1';
  const prores = ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', '-vendor', 'apl0', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
  const pcm = ['-c:a', 'pcm_s24le', '-ar', '48000'];
  const shortest = ['-map', '0:v', '-map', '1:a', '-shortest'];

  // 1) ProRes 4444 + alpha, 1080p60 (main deliverable)
  await run('ffmpeg', [...q, ...seq, '-i', WAV, ...shortest, '-vf', down, ...prores, ...pcm, path.join(OUT, `${NAME}-1080p60-prores4444.mov`)]);
  // 2) ProRes 4444 + alpha, 4K60
  await run('ffmpeg', [...q, ...seq, '-i', WAV, ...shortest, ...prores, ...pcm, path.join(OUT, `${NAME}-4k60-prores4444.mov`)]);
  // 3) WebM VP9 + alpha, 1080p60 (light)
  await run('ffmpeg', [...q, ...seq, '-i', WAV, ...shortest, '-vf', down + ',format=yuva420p', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '16',
    '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-auto-alt-ref', '0', '-c:a', 'libopus', '-b:a', '256k', path.join(OUT, `${NAME}-1080p60-alpha.webm`)]);
  // 4) Green screen MP4 (for editors without alpha support: key out #00FF00)
  await run('ffmpeg', [...q, '-f', 'lavfi', '-i', 'color=c=0x00FF00:s=1920x1080:r=60', ...seq, '-i', WAV,
    '-filter_complex', `[1:v]${down}[fg];[0:v][fg]overlay=shortest=1:format=auto,format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-shortest',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-tune', 'animation', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', path.join(OUT, `${NAME}-1080p60-greenscreen.mp4`)]);
  // 5) Preview over a dark backdrop (just for watching)
  if (fs.existsSync(path.join(OUT, `${NAME}-preview.mp4`)) && process.env.KEEP_PREVIEW) { console.log('encoded →', OUT); return; }
  const bg = path.join(OUT, 'ig-follow-backdrop.png');
  const browser = await chromium.launch();
  const { page, cdp } = await openPage(browser, { preview: true });
  await page.evaluate(() => { window.seek(window.DUR); });
  fs.writeFileSync(bg, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await browser.close();
  await run('ffmpeg', [...q, '-loop', '1', '-framerate', String(FPS), '-i', bg, ...seq, '-i', WAV,
    '-filter_complex', `[1:v]${down}[fg];[0:v][fg]overlay=shortest=1:format=auto,format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-shortest',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', path.join(OUT, `${NAME}-preview.mp4`)]);
  fs.unlinkSync(bg);
  console.log('encoded →', OUT);
}

(async () => {
  const [mode, arg, arg2] = process.argv.slice(2);
  if (mode === 'stills') await stills(arg, JSON.parse(arg2));
  else if (mode === 'cues') await cues();
  else if (mode === 'frames') await frames(Number(arg) || 4, process.argv[5] ? Number(arg2) : null, process.argv[5] ? Number(process.argv[5]) : null);
  else if (mode === 'encode') await encode();
  else console.log('usage: node render.cjs stills dir "[[name,t],…]" | cues | frames [workers] | encode');
})().catch((e) => { console.error(e); process.exit(1); });
