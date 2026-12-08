/*
 * YouTube subscribe overlay renderer (transparent background).
 *
 *   node build.cjs                    # src.html + channel.json + avatar.jpg → yt-subscribe.html
 *   node render.cjs stills dir "[[name,t],…]"   # review stills over a dark backdrop
 *   node render.cjs cues              # sound cue times → out/yt-subscribe-cues.json (read by sfx.py)
 *   node render.cjs frames [workers] [from to]  # 3840×2160 RGBA PNG frames, 60 fps, 3 sub-frames blended (motion blur)
 *   node render.cjs encode            # 4K60: ProRes 4444 + alpha, green-screen MP4, WebM VP9 alpha, preview MP4
 *   FFMPEG_HEVC=/path/ffmpeg7.1+ node render.cjs hevc  # iPhone/CapCut: HEVC + alpha, premultiplied colour
 *   VARIANT=compact node render.cjs … # same, but the animation never leaves the frame (for corners / small overlays)
 *
 * Motion blur is averaged in premultiplied alpha so moving edges never get dark fringes,
 * Frames are captured at deviceScaleFactor 2 (3840×2160), so every deliverable is native 4K.
 */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const HERE = __dirname;
// VARIANT=compact → everything stays inside the frame (for corners); default = full-screen zoom
const COMPACT = process.env.VARIANT === 'compact';
const HTML = 'file://' + path.join(HERE, 'yt-subscribe.html');
const OUT = path.join(HERE, '..', 'out');
const FRAMES = path.join(HERE, '..', 'frames', COMPACT ? 'yt-subscribe-compact' : 'yt-subscribe');
const FPS = 60, SUB = 3;
const NAME = COMPACT ? 'youtube-subscribe-overlay-compact' : 'youtube-subscribe-overlay';

async function openPage(browser, { scale = 1, preview = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[page]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
  const qs = [preview && 'preview', COMPACT && 'fit'].filter(Boolean).join('&');
  await page.goto(HTML + (qs ? '?' + qs : ''));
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
  fs.writeFileSync(path.join(OUT, 'yt-subscribe-cues.json'), JSON.stringify(c, null, 2));
  await browser.close();
  console.log('cues →', path.join(OUT, 'yt-subscribe-cues.json'));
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
  const WAV = path.join(OUT, 'yt-subscribe-sfx.wav');
  if (!fs.existsSync(WAV)) throw new Error('missing ' + WAV + ' (run sfx.py first)');
  const seq = ['-framerate', String(FPS), '-start_number', '0', '-i', path.join(FRAMES, 'f_%05d.png')];
  const q = ['-y', '-hide_banner', '-loglevel', 'error'];
  const bt709 = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
  const shortest = ['-map', '0:v', '-map', '1:a', '-shortest'];
  // RGB→YUV with the BT.709 matrix (ffmpeg defaults to BT.601, which shifts colours once tagged 709)
  const to709 = 'scale=out_color_matrix=bt709:out_range=tv';
  const QS = process.env.PRORES_Q || '9'; // prores_ks quantiser: lower = bigger; 9 is indistinguishable from the PNG frames at 100%

  // 1) Main: ProRes 4444 + alpha, 3840×2160 60 fps, PCM 24-bit
  await run('ffmpeg', [...q, ...seq, '-i', WAV, ...shortest, '-vf', `${to709},format=yuva444p10le`, '-c:v', 'prores_ks', '-profile:v', '4444', '-qscale:v', QS, '-pix_fmt', 'yuva444p10le',
    '-alpha_bits', '8', '-vendor', 'apl0', ...bt709, '-c:a', 'pcm_s24le', '-ar', '48000', path.join(OUT, `${NAME}-4k60-prores4444.mov`)]);
  // 2) Green screen 4K H.264 (key out #00FF00 in editors without alpha support)
  await run('ffmpeg', [...q, '-f', 'lavfi', '-i', 'color=c=0x00FF00:s=3840x2160:r=60', ...seq, '-i', WAV,
    '-filter_complex', `[0:v][1:v]overlay=shortest=1:format=auto,${to709},format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-shortest',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '13', '-tune', 'animation', ...bt709, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart',
    path.join(OUT, `${NAME}-4k60-greenscreen.mp4`)]);
  // 3) WebM VP9 + alpha 4K (light; OBS, browsers, Kdenlive, Shotcut)
  await run('ffmpeg', [...q, ...seq, '-i', WAV, ...shortest, '-vf', `${to709},format=yuva420p`, ...bt709, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '18',
    '-row-mt', '1', '-tile-columns', '2', '-deadline', 'good', '-cpu-used', '3', '-auto-alt-ref', '0', '-c:a', 'libopus', '-b:a', '256k',
    path.join(OUT, `${NAME}-4k60-alpha.webm`)]);
  // 4) Preview over a dark backdrop (just for watching)
  const bg = path.join(OUT, 'yt-subscribe-backdrop.png');
  const browser = await chromium.launch();
  const { page } = await openPage(browser, { preview: true, scale: 2 });
  await page.evaluate(() => { window.seek(window.DUR); });
  fs.writeFileSync(bg, await page.screenshot({ type: 'png', scale: 'device' }));
  await browser.close();
  await run('ffmpeg', [...q, '-loop', '1', '-framerate', String(FPS), '-i', bg, ...seq, '-i', WAV,
    '-filter_complex', `[0:v][1:v]overlay=shortest=1:format=auto,${to709},format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-shortest',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', ...bt709, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', path.join(OUT, `${NAME}-4k60-preview.mp4`)]);
  fs.unlinkSync(bg);
  console.log('encoded →', OUT);
}

// iPhone / CapCut mobile: HEVC with alpha (needs an ffmpeg ≥ 7.1 built with libx265 alpha support → env FFMPEG_HEVC).
// Colour is stored PREMULTIPLIED by alpha: that is how iOS / CapCut composite it. With straight colour the
// soft glows (pink Instagram glow, motion blur) show up as solid halos with hard edges.
async function hevc() {
  const ff = process.env.FFMPEG_HEVC || 'ffmpeg';
  const WAV = path.join(OUT, 'yt-subscribe-sfx.wav');
  await run(ff, ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(FPS), '-start_number', '0', '-i', path.join(FRAMES, 'f_%05d.png'), '-i', WAV,
    '-map', '0:v', '-map', '1:a', '-shortest',
    '-vf', 'format=rgba,premultiply=inplace=1,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p',
    '-c:v', 'libx265', '-pix_fmt', 'yuva420p', '-preset', 'slow', '-crf', '16', '-tag:v', 'hvc1',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', path.join(OUT, `${NAME}-4k60-iphone-hevc-alpha.mov`)]);
  console.log('hevc →', path.join(OUT, `${NAME}-4k60-iphone-hevc-alpha.mov`));
}

(async () => {
  const [mode, arg, arg2] = process.argv.slice(2);
  if (mode === 'stills') await stills(arg, JSON.parse(arg2));
  else if (mode === 'cues') await cues();
  else if (mode === 'frames') await frames(Number(arg) || 4, process.argv[5] ? Number(arg2) : null, process.argv[5] ? Number(process.argv[5]) : null);
  else if (mode === 'encode') await encode();
  else if (mode === 'hevc') await hevc();
  else console.log('usage: node render.cjs stills dir "[[name,t],…]" | cues | frames [workers] | encode | hevc');
})().catch((e) => { console.error(e); process.exit(1); });
