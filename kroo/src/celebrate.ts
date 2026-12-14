// Micro-celebraciones al estilo KROOPY: un anillo que se abre y unas chispas con los colores de la marca,
// justo donde acabas de hacer clic.
const COLORS = ['#D4F53C', '#2F5BFF', '#FF0055', '#EFF8FF', '#BBEF1F'];
let last = { x: -1, y: -1, t: 0 };

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      last = { x: e.clientX, y: e.clientY, t: performance.now() };
    },
    true,
  );
}

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function celebrateAt(at?: { x: number; y: number }, big = false) {
  if (typeof document === 'undefined' || reduced()) return;
  const recent = performance.now() - last.t < 1500 && last.x >= 0;
  const x = at?.x ?? (recent ? last.x : window.innerWidth / 2);
  const y = at?.y ?? (recent ? last.y : window.innerHeight / 2);
  const host = document.createElement('div');
  host.className = 'burst';
  host.style.left = `${x}px`;
  host.style.top = `${y}px`;
  const ring = document.createElement('span');
  ring.className = 'burst__ring';
  host.appendChild(ring);
  const n = big ? 18 : 10;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = 'burst__spark';
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const dist = (big ? 70 : 42) + Math.random() * (big ? 50 : 22);
    s.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
    s.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
    s.style.background = COLORS[i % COLORS.length];
    host.appendChild(s);
  }
  document.body.appendChild(host);
  window.setTimeout(() => host.remove(), 900);
}
