// Estudio: vigila la carpeta donde exportas tus vídeos (CapCut, Premiere, DaVinci…) y avisa cuando hay uno nuevo
// y ya terminado; deja a la ventana leer SOLO esos vídeos (o el que elijas tú) para sacar el audio y hacer los
// subtítulos, y guarda el .srt al lado del vídeo sin pisar ninguno que ya exista.
import { app, dialog, net, protocol, type BrowserWindow } from 'electron';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i;
const SCHEME = 'kroo-media';

export interface ExportFile {
  /** Ficha para leerlo desde la ventana (kroo-media://v/<id>). */
  id: string;
  path: string;
  name: string;
  size: number;
  /** Cuándo terminó de exportarse (ms). */
  at: number;
  /** El .srt que ya le has hecho, si hay. */
  srt?: string;
}

/** Se llama antes de que la app esté lista (requisito de Electron). */
export function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { supportFetchAPI: true, stream: true, secure: true, corsEnabled: true } }]);
}

// ---------- vídeos a los que la ventana puede acceder ----------

const allowed = new Map<string, string>(); // id → ruta
const idOf = new Map<string, string>(); // ruta → id
function grant(path: string): string {
  const have = idOf.get(path);
  if (have) return have;
  const id = randomBytes(12).toString('hex');
  allowed.set(id, path);
  idOf.set(path, id);
  return id;
}

export function handleScheme() {
  protocol.handle(SCHEME, (req) => {
    const id = new URL(req.url).pathname.replace(/^\/+/, '');
    const path = allowed.get(id);
    if (!path || !existsSync(path)) return new Response('No encontrado', { status: 404 });
    return net.fetch(pathToFileURL(path).toString());
  });
}

// ---------- recientes (se guardan para verlos al volver a abrir KROO) ----------

const file = () => join(app.getPath('userData'), 'exports.json');
let recent: ExportFile[] = [];
let loaded = false;
function load() {
  if (loaded) return;
  loaded = true;
  try {
    const list = JSON.parse(readFileSync(file(), 'utf8')) as ExportFile[];
    recent = list.filter((x) => x && typeof x.path === 'string' && existsSync(x.path)).map((x) => ({ ...x, id: grant(x.path), srt: x.srt && existsSync(x.srt) ? x.srt : undefined }));
  } catch {
    recent = [];
  }
}
function save() {
  try {
    mkdirSync(dirname(file()), { recursive: true });
    writeFileSync(file(), JSON.stringify(recent.slice(0, 20)));
  } catch {
    /* sin permisos: da igual */
  }
}
function remember(path: string, size: number): ExportFile {
  load();
  const prev = recent.find((x) => x.path === path);
  const f: ExportFile = { id: grant(path), path, name: basename(path), size, at: Date.now(), srt: prev?.srt };
  recent = [f, ...recent.filter((x) => x.path !== path)].slice(0, 20);
  save();
  return f;
}

export function list(): ExportFile[] {
  load();
  recent = recent.filter((x) => existsSync(x.path));
  return recent;
}

export function forget(id: string) {
  load();
  recent = recent.filter((x) => x.id !== id);
  save();
}

/** Elegir un vídeo a mano (para hacerle subtítulos aunque no esté en la carpeta de exportados). */
export async function pickVideo(parent: BrowserWindow | null): Promise<ExportFile | null> {
  const opts = { title: 'Elige el vídeo', properties: ['openFile' as const], filters: [{ name: 'Vídeos', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv'] }] };
  const r = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
  const path = r.filePaths[0];
  if (r.canceled || !path || !VIDEO_EXT.test(path)) return null;
  return remember(path, statSync(path).size);
}

export async function pickFolder(parent: BrowserWindow | null): Promise<string | null> {
  const opts = { title: 'Carpeta donde exportas tus vídeos', properties: ['openDirectory' as const] };
  const r = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
}

/** Guarda los subtítulos junto al vídeo: «vídeo.srt», o «vídeo (2).srt» si ya hay uno. */
export function saveSrt(id: string, srt: string): { ok: boolean; path?: string; error?: string } {
  const video = allowed.get(id);
  if (!video) return { ok: false, error: 'No encuentro ese vídeo.' };
  if (typeof srt !== 'string' || !srt.trim() || srt.length > 2_000_000) return { ok: false, error: 'Los subtítulos están vacíos.' };
  const base = join(dirname(video), basename(video, extname(video)));
  let out = `${base}.srt`;
  for (let n = 2; existsSync(out) && n < 100; n++) out = `${base} (${n}).srt`;
  try {
    // Con BOM: algunos editores en Windows leen mal las tildes sin él.
    writeFileSync(out, '﻿' + srt.replace(/\r?\n/g, '\r\n'), 'utf8');
  } catch (e) {
    return { ok: false, error: `No se pudo guardar: ${(e as Error).message}` };
  }
  load();
  const f = recent.find((x) => x.id === id);
  if (f) {
    f.srt = out;
    save();
  }
  return { ok: true, path: out };
}

export const pathOf = (id: string) => allowed.get(id) ?? null;

// ---------- vigilar la carpeta ----------

let watcher: FSWatcher | null = null;
let watching = '';
const checking = new Map<string, ReturnType<typeof setTimeout>>();
const known = new Map<string, string>(); // ruta → «tamaño|fecha» ya avisado (o que ya estaba al empezar)
const sig = (p: string) => {
  try {
    const s = statSync(p);
    return s.isFile() ? `${s.size}|${Math.round(s.mtimeMs)}` : '';
  } catch {
    return '';
  }
};
// Archivos temporales de los editores mientras exportan.
const TEMP = /(^[.~])|(\.(tmp|part|crdownload)$)|(_tmp|\.temp)/i;

function checkLater(path: string, onNew: (f: ExportFile) => void, last = '', same = 0, tries = 0) {
  clearTimeout(checking.get(path));
  checking.set(
    path,
    setTimeout(() => {
      checking.delete(path);
      const now = sig(path);
      if (!now) return; // se borró o se renombró
      if (now === known.get(path)) return;
      const size = Number(now.split('|')[0]);
      // Terminado = el tamaño no cambia en 3 comprobaciones seguidas y se puede abrir.
      const stable = now === last && size > 0 ? same + 1 : 0;
      if (stable < 2) {
        if (tries < 60 * 60) checkLater(path, onNew, now, stable, tries + 1); // como mucho 1 h exportando
        return;
      }
      try {
        closeSync(openSync(path, 'r'));
      } catch {
        checkLater(path, onNew, now, 0, tries + 1);
        return;
      }
      known.set(path, now);
      onNew(remember(path, size));
    }, 1000),
  );
}

/** Empieza (o deja) de vigilar `dir`. Los vídeos que ya estaban no se avisan. */
export function watchFolder(dir: string, onNew: (f: ExportFile) => void): { ok: boolean; error?: string } {
  if (dir === watching && watcher) return { ok: true };
  watcher?.close();
  watcher = null;
  watching = '';
  checking.forEach((t) => clearTimeout(t));
  checking.clear();
  if (!dir) return { ok: true };
  try {
    if (!statSync(dir).isDirectory()) return { ok: false, error: 'Esa ruta no es una carpeta.' };
  } catch {
    return { ok: false, error: 'No encuentro esa carpeta.' };
  }
  known.clear();
  try {
    watcher = watch(dir, (_ev, name) => {
      if (!name) return;
      const n = String(name);
      if (!VIDEO_EXT.test(n) || TEMP.test(n)) return;
      checkLater(join(dir, n), onNew);
    });
    watcher.on('error', () => {
      watcher?.close();
      watcher = null;
      watching = '';
    });
  } catch (e) {
    return { ok: false, error: `No puedo vigilar esa carpeta: ${(e as Error).message}` };
  }
  // Lo que ya está en la carpeta cuenta como visto.
  try {
    for (const n of readdirSync(dir)) if (VIDEO_EXT.test(n)) known.set(join(dir, n), sig(join(dir, n)));
  } catch {
    /* nada */
  }
  watching = dir;
  return { ok: true };
}

export const watchingDir = () => watching;
