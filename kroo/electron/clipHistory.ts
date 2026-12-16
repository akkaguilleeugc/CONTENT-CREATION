// Historial del portapapeles: lo último que has copiado (texto), para volver a copiarlo o guardarlo.
// Solo en memoria (se borra al cerrar KROO) y nunca guarda lo que parece una contraseña o una clave:
// los gestores de contraseñas marcan lo que copian para que nadie lo guarde, y además se descartan
// claves de API, tarjetas, IBAN y textos con pinta de contraseña.
import { clipboard } from 'electron';

export type ClipKind = 'link' | 'email' | 'code' | 'text';
export interface ClipItem {
  id: string;
  text: string;
  at: number;
  kind: ClipKind;
  /** Era más largo y se ha cortado. */
  cut?: boolean;
  /** Caracteres del original. */
  chars: number;
}

const MAX = 30;
const MAX_CHARS = 10_000;
const POLL_MS = 1000;

let items: ClipItem[] = [];
let timer: NodeJS.Timeout | null = null;
let last = '';
let onChange: (list: ClipItem[]) => void = () => {};
let skipped = 0;

// Formatos con los que los gestores de contraseñas (KeePass, 1Password, Bitwarden…) y Windows piden
// que el portapapeles no se guarde en ningún historial.
const PRIVATE_FORMATS = ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore'];

const raw = (f: string) => `electron application/osclipboard;format="${f}"`;

async function isPrivateClip(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  for (const f of PRIVATE_FORMATS) {
    try {
      if (await clipboard.has(raw(f))) return true;
    } catch {
      /* formato desconocido: sigue */
    }
  }
  try {
    // «CanIncludeInClipboardHistory» = 0: la app pide que no entre en el historial. Si no se puede leer, por si acaso, tampoco.
    if (await clipboard.has(raw('CanIncludeInClipboardHistory'))) {
      const items = await clipboard.read().catch(() => []);
      const it = items.find((x) => x.types.includes(raw('CanIncludeInClipboardHistory')));
      if (!it) return true;
      const b = Buffer.from(await ((await it.getType(raw('CanIncludeInClipboardHistory'))) as Blob).arrayBuffer());
      return b.length < 4 || b.readUInt32LE(0) === 0;
    }
  } catch {
    return true;
  }
  return false;
}

const luhn = (digits: string) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
};

/** ¿Parece una contraseña, una clave o un dato bancario? Entonces no se guarda. */
export function looksSecret(raw: string): boolean {
  const t = raw.trim();
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)) return true;
  // Claves de API conocidas y tokens.
  if (
    /\b(sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|glpat-[A-Za-z0-9_-]{20,})\b/.test(
      t,
    )
  )
    return true;
  if (/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(t)) return true; // JWT
  if (/(?:password|contraseña|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*\S{4,}/i.test(t)) return true;
  // Tarjeta (13–19 cifras que pasan el control) o IBAN.
  const digits = t.replace(/[\s-]/g, '');
  if (/^\d{13,19}$/.test(digits) && luhn(digits)) return true;
  if (/^[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?$/.test(t.toUpperCase()) && /^[A-Z]{2}\d{2}/.test(t)) return true;
  // Una sola «palabra» con mayúsculas, minúsculas, números y símbolos: pinta de contraseña.
  if (!/\s/.test(t) && t.length >= 8 && t.length <= 128 && !/^(https?:\/\/|www\.|[#@])/i.test(t) && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(t) && !/^[A-Za-z]:\\|^\//.test(t)) {
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(t)).length;
    if (classes === 4) return true;
    // Cadenas largas aleatorias (claves en hexadecimal o base64).
    if (t.length >= 24 && classes >= 3 && /^[A-Za-z0-9+/=_-]+$/.test(t)) return true;
    if (t.length >= 32 && /^[a-f0-9]+$/i.test(t)) return true;
  }
  return false;
}

export function kindOf(t: string): ClipKind {
  const s = t.trim();
  if (/^https?:\/\/\S+$/i.test(s) || /^www\.\S+\.\S+$/i.test(s)) return 'link';
  if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s)) return 'email';
  if (/\n/.test(s) && /[{};<>=]|^\s{2,}\S/m.test(s) && (s.match(/[{};]/g)?.length ?? 0) >= 3) return 'code';
  return 'text';
}

const uid = () => Math.random().toString(36).slice(2, 10);

/** Apunta un texto nuevo (o lo sube arriba si ya estaba). */
export function addClip(text: string, now = Date.now()): ClipItem | null {
  if (!text.trim()) return null;
  if (looksSecret(text)) {
    skipped++;
    return null;
  }
  const cut = text.length > MAX_CHARS;
  const t = cut ? text.slice(0, MAX_CHARS) : text;
  const prev = items.find((x) => x.text === t);
  const item: ClipItem = prev ? { ...prev, at: now } : { id: uid(), text: t, at: now, kind: kindOf(t), cut: cut || undefined, chars: text.length };
  items = [item, ...items.filter((x) => x.id !== item.id)].slice(0, MAX);
  onChange(items);
  return item;
}

let polling = false;
async function poll() {
  if (polling) return;
  polling = true;
  try {
    const text = await clipboard.readText().catch(() => null);
    if (text === null || text === last) return;
    last = text;
    if (!text || (await isPrivateClip())) return;
    if (timer) addClip(text);
  } finally {
    polling = false;
  }
}

/** Empieza (o para) a mirar el portapapeles. Al parar, se borra lo que había. */
export function setClipWatch(on: boolean) {
  if (on && !timer) {
    // Lo que ya estaba copiado al abrir KROO no cuenta.
    polling = true;
    void clipboard
      .readText()
      .catch(() => '')
      .then((t) => {
        last = t;
        polling = false;
      });
    timer = setInterval(() => void poll(), POLL_MS);
  }
  if (!on && timer) {
    clearInterval(timer);
    timer = null;
    clearClips();
  }
}

export function initClipHistory(o: { onChange: (list: ClipItem[]) => void; enabled: boolean }) {
  onChange = o.onChange;
  setClipWatch(o.enabled);
}

export const clipList = () => items;
export const clipStatus = () => ({ on: !!timer, skipped });
export function clearClips() {
  items = [];
  skipped = 0;
  onChange(items);
}
export function removeClip(id: string) {
  items = items.filter((x) => x.id !== id);
  onChange(items);
}
/** Vuelve a copiar algo del historial (y sube arriba). */
export async function copyClip(id: string): Promise<{ ok: boolean; error?: string }> {
  const it = items.find((x) => x.id === id);
  if (!it) return { ok: false, error: 'Ya no está en el historial.' };
  last = it.text;
  await clipboard.writeText(it.text);
  addClip(it.text);
  return { ok: true };
}

/** Para la IA: lo último copiado (o lo que coincide con lo que busca), recortado. */
export function clipsForAI(query?: string, limit = 10) {
  const q = (query ?? '').toLowerCase().trim();
  const ago = (t: number) => {
    const m = Math.round((Date.now() - t) / 60_000);
    return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
  };
  const list = items.filter((x) => !q || x.text.toLowerCase().includes(q)).slice(0, Math.max(1, Math.min(30, limit)));
  return list.map((x, i) => ({ n: i + 1, kind: x.kind, when: ago(x.at), text: x.text.length > 600 ? x.text.slice(0, 600) + '…' : x.text }));
}
