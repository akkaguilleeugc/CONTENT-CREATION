// Copias de seguridad: una al día (y cuando quieras), en Documentos\KROO\Copias.
// Guardan tus datos de KROO (tareas, notas, hábitos, rutinas, conversación, ajustes) y los recordatorios.
// Nunca guardan claves: las de OpenAI, ElevenLabs y KROOPY van cifradas aparte y no salen de su sitio.
import { app, type BrowserWindow } from 'electron';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listReminders, replaceReminders } from './reminders';

export type BackupReason = 'auto' | 'manual' | 'restore';
export interface BackupInfo {
  name: string;
  at: number;
  size: number;
  reason: BackupReason;
}
interface BackupFile {
  kind: 'kroo-backup';
  version: 1;
  app: string;
  at: number;
  reason: BackupReason;
  local: Record<string, string>;
  reminders: unknown[];
}

const KEEP_AUTO = 14;
const KEEP_OTHER = 10;
const MAX_KEY = 8 * 1024 * 1024;

export const backupDir = () => process.env.KROO_BACKUP_DIR || join(app.getPath('documents'), 'KROO', 'Copias');
const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
const LABEL: Record<BackupReason, string> = { auto: 'auto', manual: 'manual', restore: 'antes de restaurar' };
const NAME_RE = /^KROO copia \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.\d{2} \((auto|manual|antes de restaurar)\)\.json$/;

// Todo lo de KROO en el almacenamiento de las ventanas (las claves empiezan por «kroo.»).
const DUMP = `JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('kroo.') && k !== 'kroo.pageArg').map((k) => [k, localStorage.getItem(k)])))`;

export async function makeBackup(win: BrowserWindow | null, reason: BackupReason): Promise<{ ok: boolean; info?: BackupInfo; error?: string }> {
  if (!win || win.isDestroyed()) return { ok: false, error: 'La ventana de KROO no está lista.' };
  try {
    const raw = JSON.parse(String(await win.webContents.executeJavaScript(DUMP, true))) as Record<string, string>;
    const local = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string' && v.length <= MAX_KEY));
    if (!local['kroo.data.v1']) return { ok: false, error: 'Aún no hay datos que copiar.' };
    const now = new Date();
    const body: BackupFile = { kind: 'kroo-backup', version: 1, app: app.getVersion(), at: now.getTime(), reason, local, reminders: listReminders() };
    mkdirSync(backupDir(), { recursive: true });
    const name = `KROO copia ${stamp(now)} (${LABEL[reason]}).json`;
    const text = JSON.stringify(body);
    writeFileSync(join(backupDir(), name), text);
    prune();
    return { ok: true, info: { name, at: now.getTime(), size: text.length, reason } };
  } catch (e) {
    return { ok: false, error: `No pude hacer la copia: ${String((e as Error).message).slice(0, 120)}` };
  }
}

export function listBackups(): BackupInfo[] {
  try {
    if (!existsSync(backupDir())) return [];
    return readdirSync(backupDir())
      .filter((n) => NAME_RE.test(n))
      .map((name) => {
        const st = statSync(join(backupDir(), name));
        const m = name.match(/(\d{4})-(\d{2})-(\d{2}) (\d{2})\.(\d{2})\.(\d{2})/)!;
        const at = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
        const reason: BackupReason = name.includes('(auto)') ? 'auto' : name.includes('(manual)') ? 'manual' : 'restore';
        return { name, at, size: st.size, reason };
      })
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

/** Se quedan las 14 últimas automáticas y las 10 últimas del resto. */
function prune() {
  const all = listBackups();
  const drop = [...all.filter((b) => b.reason === 'auto').slice(KEEP_AUTO), ...all.filter((b) => b.reason !== 'auto').slice(KEEP_OTHER)];
  for (const b of drop) {
    try {
      unlinkSync(join(backupDir(), b.name));
    } catch {
      /* en uso: la próxima vez */
    }
  }
}

function readBackup(name: string): BackupFile {
  if (!NAME_RE.test(name)) throw new Error('Esa copia no es de KROO.');
  let j: BackupFile;
  try {
    j = JSON.parse(readFileSync(join(backupDir(), name), 'utf8')) as BackupFile;
    if (j?.kind !== 'kroo-backup' || !j.local || typeof j.local !== 'object' || typeof j.local['kroo.data.v1'] !== 'string') throw new Error();
    const data = JSON.parse(j.local['kroo.data.v1']);
    if (!data || typeof data !== 'object') throw new Error();
  } catch {
    throw new Error('La copia está dañada o incompleta: no la restauro.');
  }
  return j;
}

/**
 * Restaura una copia: antes guarda una de lo que hay ahora (por si acaso), sustituye los datos
 * y los recordatorios y recarga las ventanas.
 */
export async function restoreBackup(name: string, win: BrowserWindow | null, all: BrowserWindow[]): Promise<{ ok: boolean; error?: string; reminders?: number }> {
  let j: BackupFile;
  try {
    j = readBackup(name);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!win || win.isDestroyed()) return { ok: false, error: 'La ventana de KROO no está lista.' };
  const safety = await makeBackup(win, 'restore');
  if (!safety.ok && safety.error !== 'Aún no hay datos que copiar.') return { ok: false, error: `Antes de restaurar quería guardar lo de ahora y no pude: ${safety.error}` };
  const local = Object.fromEntries(Object.entries(j.local).filter(([k, v]) => k.startsWith('kroo.') && typeof v === 'string'));
  const apply = `(() => { const next = ${JSON.stringify(local)}; Object.keys(localStorage).filter((k) => k.startsWith('kroo.')).forEach((k) => localStorage.removeItem(k)); for (const [k, v] of Object.entries(next)) localStorage.setItem(k, v); return true; })()`;
  try {
    await win.webContents.executeJavaScript(apply, true);
  } catch (e) {
    return { ok: false, error: `No pude restaurar: ${String((e as Error).message).slice(0, 120)}` };
  }
  const reminders = replaceReminders(j.reminders);
  for (const w of all) if (!w.isDestroyed()) w.webContents.reload();
  return { ok: true, reminders };
}
