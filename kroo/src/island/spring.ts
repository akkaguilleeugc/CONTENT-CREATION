// Muelles físicos para la isla: cada medida (ancho, alto, radio…) persigue su objetivo con rebote suave,
// como la Dynamic Island. Se puede cambiar el objetivo en mitad de una animación sin saltos.

export interface SpringConfig {
  /** Rigidez: más alto = más rápido. */
  stiffness: number;
  /** Amortiguación: más alto = menos rebote. */
  damping: number;
  mass?: number;
}

export const SPRINGS = {
  /** Cambios de forma de la isla: rápido con un rebote corto. */
  shape: { stiffness: 420, damping: 32 },
  /** Al crecer mucho (respuesta, abrir): un pelín más elástico. */
  grow: { stiffness: 300, damping: 24 },
  /** Al recogerse: sin rebote apreciable. */
  shrink: { stiffness: 520, damping: 44 },
} satisfies Record<string, SpringConfig>;

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class SpringGroup<K extends string> {
  private value: Record<K, number>;
  private velocity: Record<K, number>;
  private target: Record<K, number>;
  private cfg: Record<K, SpringConfig>;
  private raf = 0;
  private last = 0;

  constructor(
    initial: Record<K, number>,
    private onFrame: (v: Record<K, number>) => void,
    config: SpringConfig = SPRINGS.shape,
  ) {
    this.value = { ...initial };
    this.target = { ...initial };
    this.velocity = Object.fromEntries(Object.keys(initial).map((k) => [k, 0])) as Record<K, number>;
    this.cfg = Object.fromEntries(Object.keys(initial).map((k) => [k, config])) as Record<K, SpringConfig>;
    onFrame(this.value);
  }

  get current() {
    return this.value;
  }

  /** Lleva las medidas a sus nuevos objetivos. */
  to(target: Partial<Record<K, number>>, config?: SpringConfig) {
    for (const k in target) {
      const v = target[k];
      if (v === undefined || !Number.isFinite(v)) continue;
      this.target[k] = v;
      if (config) this.cfg[k] = config;
    }
    if (reduceMotion()) return this.snap(target);
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  /** Salta sin animación. */
  snap(target: Partial<Record<K, number>>) {
    for (const k in target) {
      const v = target[k];
      if (v === undefined) continue;
      this.target[k] = this.value[k] = v;
      this.velocity[k] = 0;
    }
    this.onFrame(this.value);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number) => {
    // Pasos fijos de 4 ms: estable aunque un fotograma llegue tarde.
    let dt = Math.min(0.064, (now - this.last) / 1000);
    this.last = now;
    let moving = false;
    while (dt > 0) {
      const h = Math.min(dt, 0.004);
      dt -= h;
      for (const k in this.value) {
        const { stiffness, damping, mass = 1 } = this.cfg[k];
        const x = this.value[k] - this.target[k];
        const a = (-stiffness * x - damping * this.velocity[k]) / mass;
        this.velocity[k] += a * h;
        this.value[k] += this.velocity[k] * h;
      }
    }
    for (const k in this.value) {
      if (Math.abs(this.value[k] - this.target[k]) > 0.05 || Math.abs(this.velocity[k]) > 0.5) moving = true;
      else {
        this.value[k] = this.target[k];
        this.velocity[k] = 0;
      }
    }
    this.onFrame(this.value);
    this.raf = moving ? requestAnimationFrame(this.tick) : 0;
  };
}
