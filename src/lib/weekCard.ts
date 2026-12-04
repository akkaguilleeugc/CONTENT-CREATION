/* «My week» card — a 1080×1920 image for Stories with the week's numbers and Kroo, shared with the phone's
   share sheet (or downloaded on a computer). Drawn on a canvas on the device; nothing is uploaded. */
import { $t } from '@/lib/i18n';
import { downloadBlob } from '@/lib/utils';

export interface WeekCardData {
  range: string;
  published: number;
  target: number;
  streak: number;
  ideas: number;
  minutes: number;
  tasks: number;
  handle: string;
}

const W = 1080;
const H = 1920;
const INK = '#0B0F14';
const LIME = '#D4F53C';
const ROYAL = '#2F5BFF';

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** Kroo as it is on screen right now (the avatar is an SVG), or null. */
async function krooImage(): Promise<HTMLImageElement | null> {
  const svg = document.querySelector<SVGSVGElement>('.mascot svg');
  if (!svg) return null;
  try {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const box = svg.getBoundingClientRect();
    if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    clone.setAttribute('width', '600');
    clone.setAttribute('height', '600');
    const data = new XMLSerializer().serializeToString(clone);
    return await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(data)}`);
  } catch {
    return null;
  }
}

export async function renderWeekCard(d: WeekCardData): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  await Promise.all([document.fonts.load('800 120px "Inter Variable"'), document.fonts.load('600 40px "Inter Variable"'), document.fonts.load('400 40px "Coolvetica"')]).catch(() => undefined);
  const font = (w: number, px: number, family = '"Inter Variable", Inter, system-ui, sans-serif') => `${w} ${px}px ${family}`;
  const display = '"Coolvetica", "Inter Variable", system-ui, sans-serif';

  // background
  g.fillStyle = INK;
  g.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, color: string, a: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color + Math.round(a * 255).toString(16).padStart(2, '0'));
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  };
  glow(W * 0.95, 0, 1100, ROYAL, 0.5);
  glow(0, H, 900, LIME, 0.16);

  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';

  // logo
  try {
    const logo = await loadImage('/brand/kroopy-logo-white.png');
    const lw = 400;
    const lh = (logo.height / logo.width) * lw;
    g.drawImage(logo, (W - lw) / 2, 150, lw, lh);
  } catch {
    g.fillStyle = '#fff';
    g.font = font(800, 72);
    g.fillText('KROOPY', W / 2, 220);
  }

  // eyebrow
  g.fillStyle = LIME;
  g.font = font(700, 34);
  g.letterSpacing = '6px';
  g.fillText(`${$t('MY WEEK')} · ${d.range.toUpperCase()}`, W / 2, 360);
  g.letterSpacing = '0px';

  // Kroo
  const kroo = await krooImage();
  if (kroo) g.drawImage(kroo, (W - 420) / 2, 410, 420, 420);

  // headline number
  const top = kroo ? 1060 : 860;
  g.fillStyle = '#fff';
  g.font = font(400, 260, display);
  const big = String(d.published);
  const of = d.target ? `/${d.target}` : '';
  const bw = g.measureText(big).width;
  g.font = font(400, 130, display);
  const ow = g.measureText(of).width;
  const x0 = W / 2 - (bw + ow) / 2;
  g.textAlign = 'left';
  g.font = font(400, 260, display);
  g.fillText(big, x0, top);
  g.fillStyle = 'rgba(255,255,255,.45)';
  g.font = font(400, 130, display);
  g.fillText(of, x0 + bw, top);
  g.textAlign = 'center';
  g.fillStyle = 'rgba(255,255,255,.82)';
  g.font = font(600, 46);
  g.fillText(d.published === 1 ? $t('video published') : $t('videos published'), W / 2, top + 80);

  // streak pill
  if (d.streak > 0) {
    const label = d.streak === 1 ? $t('1 week on target') : $t('{n} weeks in a row on target', { n: d.streak });
    g.font = font(700, 40);
    const pw = g.measureText(label).width + 100;
    const px = (W - pw) / 2;
    const py = top + 140;
    g.fillStyle = LIME;
    g.beginPath();
    g.roundRect(px, py, pw, 92, 46);
    g.fill();
    g.fillStyle = INK;
    g.fillText(label, W / 2, py + 60);
  }

  // stats
  const stats = [
    [String(d.ideas), $t('ideas')],
    [d.minutes >= 60 ? `${Math.round((d.minutes / 60) * 10) / 10}h` : `${d.minutes}m`, $t('creating')],
    [String(d.tasks), $t('tasks done')],
  ];
  const sy = top + 400;
  stats.forEach(([n, l], i) => {
    const cx = W / 2 + (i - 1) * 320;
    g.fillStyle = 'rgba(255,255,255,.06)';
    g.beginPath();
    g.roundRect(cx - 140, sy - 110, 280, 210, 36);
    g.fill();
    g.fillStyle = '#fff';
    g.font = font(400, 96, display);
    g.fillText(n!, cx, sy + 2);
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.font = font(600, 32);
    g.fillText(l!, cx, sy + 60);
  });

  // footer
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.font = font(600, 36);
  if (d.handle) g.fillText(d.handle, W / 2, H - 170);
  g.fillStyle = LIME;
  g.font = font(700, 34);
  g.fillText($t('Planned with KROOPY · kroopy.es'), W / 2, H - 110);

  return await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'));
}

/** Opens the share sheet with the image (Instagram/TikTok Stories, WhatsApp…), or downloads it. */
export async function shareWeekCard(d: WeekCardData): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await renderWeekCard(d);
  const file = new File([blob], 'kroopy-my-week.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: $t('My week on KROOPY') });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  downloadBlob(blob, 'kroopy-my-week.png');
  return 'downloaded';
}
