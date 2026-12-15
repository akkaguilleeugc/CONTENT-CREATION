// Actualizaciones: busca la última versión de KROO en las Releases de GitHub, la descarga, comprueba su huella
// SHA-256 y la instala en silencio (el instalador cierra, copia y vuelve a abrir KROO). Tus datos no se tocan.
import { app } from 'electron';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { getSecret, setSecret } from './key';

export type UpdateState = 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
export interface UpdateStatus {
  state: UpdateState;
  current: string;
  repo: string;
  hasToken: boolean;
  latest?: string;
  notes?: string;
  publishedAt?: string;
  size?: number;
  progress?: number;
  error?: string;
  checkedAt?: number;
}
interface Found {
  version: string;
  notes: string;
  publishedAt: string;
  asset: { id: number; name: string; size: number; url: string };
  sha256: string;
}

const MOCK = process.env.KROO_MOCK === '1';
const API = (MOCK && process.env.KROO_UPDATE_API) || 'https://api.github.com';
const MAX_BYTES = 700 * 1024 * 1024;
const REPO_RX = /^[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/;

let repo = '';
let st: UpdateStatus = { state: 'idle', current: app.getVersion(), repo: '', hasToken: false };
let found: Found | null = null;
let file = '';
let onChange: (s: UpdateStatus) => void = () => {};

const set = (p: Partial<UpdateStatus>) => {
  st = { ...st, ...p, current: app.getVersion(), repo, hasToken: !!getSecret('github') };
  onChange(st);
};
export const status = (): UpdateStatus => ({ ...st, current: app.getVersion(), repo, hasToken: !!getSecret('github') });
export function init(r: string, cb: (s: UpdateStatus) => void) {
  repo = r;
  onChange = cb;
}
export function setRepo(r: string) {
  const v = r.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '');
  if (v && !REPO_RX.test(v)) throw new Error('Escribe el repositorio como «usuario/nombre».');
  if (v !== repo) {
    repo = v;
    found = null;
    set({ state: 'idle', latest: undefined, notes: undefined, error: undefined, progress: undefined });
  }
  return repo;
}
export function setToken(t: string) {
  const v = t.trim();
  if (v && !/^(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})$/.test(v)) throw new Error('Eso no parece un token de GitHub (empiezan por «github_pat_» o «ghp_»).');
  setSecret('github', v);
  set({});
}

/** 1.10.0 > 1.9.3 */
export function newer(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

const apiHeaders = (accept = 'application/vnd.github+json'): Record<string, string> => {
  const h: Record<string, string> = { Accept: accept, 'User-Agent': 'KROO-updater', 'X-GitHub-Api-Version': '2022-11-28' };
  const tok = getSecret('github');
  if (tok) h.Authorization = `Bearer ${tok}`;
  return h;
};
const sameOrigin = (u: string) => new URL(u).origin === new URL(API).origin;
function allowed(u: URL) {
  if (u.protocol === 'https:') return true;
  return MOCK && u.protocol === 'http:' && u.hostname === '127.0.0.1';
}

/** GET siguiendo redirecciones a mano: el token solo va a la API de GitHub, nunca al servidor de descargas. */
async function get(url: string, accept?: string, signal?: AbortSignal): Promise<Response> {
  let u = url;
  for (let i = 0; i < 6; i++) {
    const parsed = new URL(u);
    if (!allowed(parsed)) throw new Error('Dirección de descarga no permitida.');
    const headers = sameOrigin(u) ? apiHeaders(accept) : { 'User-Agent': 'KROO-updater', Accept: accept ?? '*/*' };
    const res = await fetch(u, { headers, redirect: 'manual', signal });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      u = new URL(res.headers.get('location')!, u).toString();
      continue;
    }
    return res;
  }
  throw new Error('Demasiadas redirecciones.');
}

function friendly(status: number, body: string): string {
  if (status === 401) return 'GitHub no acepta el token: puede que haya caducado. Crea otro y pégalo aquí.';
  if (status === 403 && /rate limit/i.test(body)) return 'GitHub limita las consultas sin token. Prueba dentro de un rato o añade un token.';
  if (status === 403) return 'El token no tiene permiso para leer ese repositorio (necesita «Contents: Read-only»).';
  if (status === 404) return `No encuentro el repositorio «${repo}». Si es privado, añade un token de GitHub con permiso de lectura.`;
  return `GitHub respondió con un error (${status}). Prueba más tarde.`;
}

const TAG = /^(?:kroo[-_])?v?(\d+\.\d+\.\d+)$/i;
const ASSET = /^KROO-Setup-(\d+\.\d+\.\d+)\.exe$/i;

/** Busca la versión más nueva publicada (etiquetas «kroo-v1.4.1» o «v1.4.1» con el instalador adjunto). */
export async function check(): Promise<UpdateStatus> {
  if (!repo) {
    set({ state: 'error', error: 'Escribe el repositorio de GitHub donde publicas KROO.' });
    return status();
  }
  if (st.state === 'downloading') return status();
  set({ state: 'checking', error: undefined });
  try {
    const res = await get(`${API}/repos/${repo}/releases?per_page=30`);
    const text = await res.text();
    if (!res.ok) throw new Error(friendly(res.status, text));
    const list = JSON.parse(text) as Array<Record<string, any>>;
    const candidates = list
      .filter((r) => !r.draft && !r.prerelease && TAG.test(String(r.tag_name ?? '')))
      .map((r) => ({ r, v: String(r.tag_name).match(TAG)![1] }))
      .sort((a, b) => (newer(a.v, b.v) ? -1 : newer(b.v, a.v) ? 1 : 0));
    const best = candidates.find(({ r }) => (r.assets ?? []).some((a: any) => ASSET.test(a.name)));
    if (!best || !newer(best.v, app.getVersion())) {
      found = null;
      set({ state: 'none', latest: best?.v, notes: undefined, checkedAt: Date.now(), progress: undefined });
      return status();
    }
    const assets = best.r.assets as Array<Record<string, any>>;
    const exe = assets.find((a) => ASSET.test(a.name) && a.name.includes(best.v)) ?? assets.find((a) => ASSET.test(a.name))!;
    // La huella: la que da GitHub (digest) o el archivo .sha256 que publica el flujo de KROO.
    let sha = /^sha256:([a-f0-9]{64})$/i.exec(String(exe.digest ?? ''))?.[1] ?? '';
    if (!sha) {
      const side = assets.find((a) => a.name === `${exe.name}.sha256`);
      if (side) {
        const r = await get(`${API}/repos/${repo}/releases/assets/${side.id}`, 'application/octet-stream');
        const t = (await r.text()).slice(0, 2000);
        sha = /\b([a-f0-9]{64})\b/i.exec(t)?.[1] ?? '';
      }
    }
    if (!sha) throw new Error('Esa versión no trae su huella SHA-256, así que no la instalo. Publícala con el flujo de KROO (sube también el .sha256).');
    found = { version: best.v, notes: String(best.r.body ?? '').slice(0, 4000), publishedAt: String(best.r.published_at ?? ''), asset: { id: exe.id, name: exe.name, size: Number(exe.size) || 0, url: `${API}/repos/${repo}/releases/assets/${exe.id}` }, sha256: sha.toLowerCase() };
    const ready = file && existsSync(file) && file.endsWith(found.asset.name);
    set({ state: ready ? 'ready' : 'available', latest: found.version, notes: found.notes, publishedAt: found.publishedAt, size: found.asset.size, checkedAt: Date.now(), progress: ready ? 1 : undefined });
  } catch (e) {
    const msg = (e as Error).name === 'TypeError' ? 'Sin conexión con GitHub.' : (e as Error).message;
    set({ state: 'error', error: msg, checkedAt: Date.now() });
  }
  return status();
}

let aborter: AbortController | null = null;
/** Descarga el instalador y comprueba tamaño y SHA-256; si no coincide, lo borra. */
export async function download(): Promise<UpdateStatus> {
  if (!found) await check();
  if (!found) return status();
  if (st.state === 'downloading') return status();
  const f = found;
  const dir = join(app.getPath('temp'), 'kroo-update');
  mkdirSync(dir, { recursive: true });
  const target = join(dir, f.asset.name);
  rmSync(target, { force: true });
  set({ state: 'downloading', progress: 0, error: undefined });
  aborter = new AbortController();
  try {
    const res = await get(f.asset.url, 'application/octet-stream', aborter.signal);
    if (!res.ok || !res.body) throw new Error(friendly(res.status, await res.text().catch(() => '')));
    const total = f.asset.size || Number(res.headers.get('content-length')) || 0;
    const hash = createHash('sha256');
    const out = createWriteStream(target);
    let got = 0;
    let lastEmit = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.byteLength;
      if (got > MAX_BYTES || (total && got > total + 1024)) throw new Error('La descarga es más grande de lo esperado: cancelada.');
      hash.update(value);
      if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()));
      if (total && Date.now() - lastEmit > 120) {
        lastEmit = Date.now();
        set({ progress: Math.min(0.99, got / total) });
      }
    }
    await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())));
    const digest = hash.digest('hex');
    if ((total && got !== total) || digest !== f.sha256) {
      rmSync(target, { force: true });
      throw new Error('La descarga no coincide con su huella SHA-256: la he borrado por seguridad. Vuelve a intentarlo.');
    }
    file = target;
    set({ state: 'ready', progress: 1 });
  } catch (e) {
    rmSync(target, { force: true });
    const aborted = (e as Error).name === 'AbortError';
    set({ state: aborted ? 'available' : 'error', progress: undefined, error: aborted ? undefined : (e as Error).name === 'TypeError' ? 'Se cortó la conexión con GitHub.' : (e as Error).message });
  } finally {
    aborter = null;
  }
  return status();
}
export const cancel = () => aborter?.abort();

/** Abre el instalador en silencio y cierra KROO; al terminar, el instalador vuelve a abrirlo. */
export function install(quit: () => void): { ok: boolean; error?: string } {
  if (st.state !== 'ready' || !file || !existsSync(file)) return { ok: false, error: 'Primero descarga la actualización.' };
  if (found && statSync(file).size !== found.asset.size && found.asset.size) return { ok: false, error: 'El archivo descargado ha cambiado: descárgalo otra vez.' };
  const args = ['/S', '--relaunch'];
  if (MOCK) {
    console.log(`[update] instalar: ${file} ${args.join(' ')}`);
    return { ok: true };
  }
  if (process.platform !== 'win32') return { ok: false, error: 'Las actualizaciones automáticas son para Windows.' };
  try {
    spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  } catch (e) {
    return { ok: false, error: `No pude abrir el instalador: ${(e as Error).message}` };
  }
  setTimeout(quit, 400);
  return { ok: true };
}
