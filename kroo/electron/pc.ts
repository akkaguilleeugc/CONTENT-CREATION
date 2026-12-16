// Control del PC con permisos. KROO puede manejar el volumen y la música, el brillo, bloquear el PC, hacer capturas,
// abrir ajustes de Windows, ver y cerrar apps, buscar/abrir/leer tus archivos y apagar o reiniciar.
//
// Seguridad:
// - Cada grupo de acciones tiene su permiso (Ajustes → Permisos) y se comprueba aquí, en el proceso principal:
//   ni la IA ni la interfaz pueden saltárselo.
// - Las acciones delicadas (apagar, reiniciar, suspender, cerrar apps) siempre piden confirmación con un cuadro de
//   Windows que solo tú puedes aceptar.
// - Nunca ejecuta comandos libres: solo las acciones de esta lista, con los datos validados.
// - Los archivos solo se buscan y abren dentro de tus carpetas personales, y nunca se ejecutan programas ni scripts.
// - Todo lo que hace queda apuntado en «Actividad» (en este PC).
import { app, clipboard, ClipboardItem, desktopCapturer, dialog, screen, shell, type BrowserWindow } from 'electron';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open as fsOpen, readdir, stat } from 'node:fs/promises';
import os from 'node:os';
import { basename, extname, join, resolve, sep } from 'node:path';

// ---------- permisos ----------

export type PermKey = 'notifications' | 'control' | 'files' | 'power';
export type Perms = Record<PermKey, boolean>;
export const DEFAULT_PERMS: Perms = { notifications: false, control: true, files: true, power: true };
export const PERM_LABEL: Record<PermKey, string> = {
  notifications: 'Leer las notificaciones de Windows',
  control: 'Controlar el PC (volumen, música, brillo, bloquear, capturas)',
  files: 'Buscar, abrir y leer tus archivos',
  power: 'Apagar, reiniciar, suspender y cerrar apps',
};

type Who = 'kroo' | 'tú';
type Result = { ok: boolean; error?: string; [k: string]: unknown };

let opts: { perms: () => Perms; window: () => BrowserWindow | null; hideIsland: (hide: boolean) => void; onActivity: () => void } = {
  perms: () => DEFAULT_PERMS,
  window: () => null,
  hideIsland: () => {},
  onActivity: () => {},
};
export function initPc(o: typeof opts) {
  opts = o;
  loadActivity();
}

/** Para otras herramientas: null si el permiso está activo; si no, el error que hay que devolver. */
export const check = (p: PermKey) => denied(p);

function denied(p: PermKey): Result | null {
  if (opts.perms()[p]) return null;
  return { ok: false, error: `Ese permiso está desactivado («${PERM_LABEL[p]}»). Puedes activarlo en Ajustes → Permisos.`, permission: p };
}

/** Confirmación con un cuadro de Windows (en el proceso principal: la IA no puede aceptarlo por ti). */
async function confirm(message: string, detail: string, ok: string): Promise<boolean> {
  const w = opts.window();
  const box = { type: 'warning' as const, buttons: [ok, 'Cancelar'], defaultId: 1, cancelId: 1, title: 'KROO', message, detail, noLink: true };
  const r = w && w.isVisible() ? await dialog.showMessageBox(w, box) : await dialog.showMessageBox(box);
  return r.response === 0;
}

// ---------- actividad ----------

export interface Activity {
  at: number;
  action: string;
  detail: string;
  ok: boolean;
  by: Who;
}
let activity: Activity[] = [];
const activityFile = () => join(app.getPath('userData'), 'activity.json');
function loadActivity() {
  try {
    const raw = JSON.parse(readFileSync(activityFile(), 'utf8'));
    if (Array.isArray(raw)) activity = raw.slice(0, 200);
  } catch {
    activity = [];
  }
}
let saveTimer: NodeJS.Timeout | null = null;
export function logActivity(action: string, detail: string, r: Result, by: Who) {
  return log(action, detail, r, by);
}
function log(action: string, detail: string, r: Result, by: Who) {
  activity = [{ at: Date.now(), action, detail: detail.slice(0, 160), ok: r.ok, by }, ...activity].slice(0, 200);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      writeFileSync(activityFile(), JSON.stringify(activity));
    } catch {
      /* sin disco: se queda en memoria */
    }
  }, 500);
  opts.onActivity();
  return r;
}
export const listActivity = () => activity;
export function clearActivity() {
  activity = [];
  try {
    writeFileSync(activityFile(), '[]');
  } catch {
    /* nada */
  }
  opts.onActivity();
}

// ---------- PowerShell (solo scripts fijos de este archivo) ----------

const win = () => process.platform === 'win32';
const notWin: Result = { ok: false, error: 'Esto solo funciona en Windows.' };

function ps(script: string, timeout = 10_000): Promise<string> {
  return new Promise((res, rej) => {
    execFile(
      'powershell.exe',
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${script}`],
      { windowsHide: true, timeout, maxBuffer: 2 * 1024 * 1024, env: { ...process.env, POWERSHELL_TELEMETRY_OPTOUT: '1' } },
      (err, stdout, stderr) => (err ? rej(new Error(String(stderr || err.message).trim().split('\n')[0])) : res(String(stdout).trim())),
    );
  });
}

const KEYS = `Add-Type -Namespace KrooK -Name K -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);'
function Press([byte]$vk, [int]$n = 1) { for ($i = 0; $i -lt $n; $i++) { [KrooK.K]::keybd_event($vk, 0, 0, [UIntPtr]::Zero); [KrooK.K]::keybd_event($vk, 0, 2, [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 } }`;

// Volumen exacto con la API de audio de Windows (Core Audio).
const AUDIO = `Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class KrooAudio {
  static IAudioEndpointVolume Vol() {
    IMMDeviceEnumerator e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));
    IAudioEndpointVolume v = null;
    Guid id = typeof(IAudioEndpointVolume).GUID;
    Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, 0, out v));
    return v;
  }
  public static int Get() { float f; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out f)); return (int)Math.Round(f * 100); }
  public static void Set(int p) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, p)) / 100f, Guid.Empty)); }
  public static bool Muted() { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
  public static void Mute(bool m) { Marshal.ThrowExceptionForHR(Vol().SetMute(m, Guid.Empty)); }
}
'@`;

// ---------- multimedia y volumen ----------

const MEDIA = { play_pause: 0xb3, next: 0xb0, previous: 0xb1, stop: 0xb2 } as const;
const MEDIA_ES: Record<keyof typeof MEDIA, string> = { play_pause: 'Reproducir/pausar', next: 'Siguiente canción', previous: 'Canción anterior', stop: 'Parar la música' };

let mediaBridge: ((action: keyof typeof MEDIA) => Promise<boolean>) | null = null;
/** El lector de música (media.ts) controla la app exacta que suena; si no puede, se usan las teclas multimedia. */
export const setMediaBridge = (fn: typeof mediaBridge) => (mediaBridge = fn);

export async function media(action: keyof typeof MEDIA, by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  if (!(action in MEDIA)) return { ok: false, error: 'Acción desconocida.' };
  if (mediaBridge && (await mediaBridge(action).catch(() => false))) return log('Música', MEDIA_ES[action], { ok: true, done: MEDIA_ES[action] }, by);
  if (!win()) return notWin;
  try {
    await ps(`${KEYS}; Press ${MEDIA[action]}`);
    return log('Música', MEDIA_ES[action], { ok: true, done: MEDIA_ES[action] }, by);
  } catch (e) {
    return log('Música', MEDIA_ES[action], { ok: false, error: `No pude: ${String((e as Error).message).slice(0, 120)}` }, by);
  }
}

/** Pulsa una tecla multimedia (lo que hacen los botones de música de la isla si la app no acepta la orden). */
export async function mediaKey(action: 'play_pause' | 'next' | 'previous'): Promise<boolean> {
  if (!win() || !(action in MEDIA)) return false;
  try {
    await ps(`${KEYS}; Press ${MEDIA[action]}`);
    return true;
  } catch {
    return false;
  }
}

export type VolumeAction = 'up' | 'down' | 'mute' | 'unmute' | 'set' | 'get';
export async function volume(action: VolumeAction, level?: number, by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  if (!win()) return notWin;
  const lvl = Math.max(0, Math.min(100, Math.round(Number(level ?? 0))));
  const step = Math.max(2, Math.min(50, Math.round(Number(level ?? 10)))); // para subir/bajar: cuánto (por defecto 10)
  const exact: Record<VolumeAction, string> = {
    get: '',
    set: `[KrooAudio]::Mute($false); [KrooAudio]::Set(${lvl})`,
    up: `[KrooAudio]::Mute($false); [KrooAudio]::Set([KrooAudio]::Get() + ${step})`,
    down: `[KrooAudio]::Set([KrooAudio]::Get() - ${step})`,
    mute: '[KrooAudio]::Mute($true)',
    unmute: '[KrooAudio]::Mute($false)',
  };
  const label = { get: 'Consultar volumen', set: `Volumen al ${lvl} %`, up: `Subir volumen ${step}`, down: `Bajar volumen ${step}`, mute: 'Silenciar', unmute: 'Quitar silencio' }[action];
  try {
    const out = await ps(`${AUDIO}; ${exact[action]}; Write-Output ("" + [KrooAudio]::Get() + "|" + [KrooAudio]::Muted())`);
    const [v, m] = out.split('|');
    const r = { ok: true, volume: Number(v), muted: /true/i.test(m ?? '') };
    return action === 'get' ? r : log('Volumen', label, r, by);
  } catch {
    // Sin la API de audio: teclas de volumen (cada pulsación son 2 puntos).
    if (action === 'get') return { ok: false, error: 'No pude leer el volumen.' };
    const keys: Record<VolumeAction, string> = { get: '', set: 'Press 0xAE 50; Press 0xAF ' + Math.round(lvl / 2), up: `Press 0xAF ${Math.round(step / 2)}`, down: `Press 0xAE ${Math.round(step / 2)}`, mute: 'Press 0xAD', unmute: 'Press 0xAD' };
    try {
      await ps(`${KEYS}; ${keys[action]}`);
      return log('Volumen', label, { ok: true }, by);
    } catch (e) {
      return log('Volumen', label, { ok: false, error: `No pude cambiar el volumen: ${String((e as Error).message).slice(0, 100)}` }, by);
    }
  }
}

export async function brightness(level: number, by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  if (!win()) return notWin;
  const lvl = Math.max(5, Math.min(100, Math.round(Number(level) || 0)));
  try {
    await ps(`Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = [byte]${lvl} } | Out-Null`);
    return log('Brillo', `Brillo al ${lvl} %`, { ok: true, brightness: lvl }, by);
  } catch {
    return log('Brillo', `Brillo al ${lvl} %`, { ok: false, error: 'Tu pantalla no deja cambiar el brillo desde Windows (pasa con monitores externos). Usa los botones del monitor.' }, by);
  }
}

export async function lock(by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  if (!win()) return notWin;
  spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  return log('PC', 'Bloquear el PC', { ok: true }, by);
}

// ---------- capturas ----------

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
};

/** Imagen PNG de la pantalla donde está el ratón (sin la isla). */
export async function grabScreen(): Promise<Buffer> {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
  opts.hideIsland(true);
  try {
    await new Promise((r) => setTimeout(r, 180));
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const src = sources.find((s) => s.display_id === String(d.id)) ?? sources[0];
    if (!src || src.thumbnail.isEmpty()) throw new Error('sin imagen');
    return src.thumbnail.toPNG();
  } finally {
    opts.hideIsland(false);
  }
}
export const fileStamp = () => stamp();

export async function screenshot(by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  try {
    const png = await grabScreen();
    const dir = join(app.getPath('pictures'), 'KROO');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `Captura ${stamp()}.png`);
    writeFileSync(file, png);
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })]).catch(() => {});
    return log('Captura', basename(file), { ok: true, file, note: 'Guardada en Imágenes\\KROO y copiada al portapapeles.' }, by);
  } catch (e) {
    return log('Captura', 'Captura de pantalla', { ok: false, error: `No pude hacer la captura: ${String((e as Error).message).slice(0, 100)}` }, by);
  }
}

// ---------- ajustes de Windows ----------

export const SETTINGS_PAGES: Record<string, { uri: string; label: string }> = {
  wifi: { uri: 'ms-settings:network-wifi', label: 'Wi-Fi' },
  bluetooth: { uri: 'ms-settings:bluetooth', label: 'Bluetooth' },
  sound: { uri: 'ms-settings:sound', label: 'Sonido' },
  display: { uri: 'ms-settings:display', label: 'Pantalla' },
  notifications: { uri: 'ms-settings:notifications', label: 'Notificaciones' },
  focus: { uri: 'ms-settings:quiethours', label: 'Concentración / No molestar' },
  battery: { uri: 'ms-settings:batterysaver', label: 'Batería' },
  update: { uri: 'ms-settings:windowsupdate', label: 'Windows Update' },
  apps: { uri: 'ms-settings:appsfeatures', label: 'Aplicaciones' },
  startup: { uri: 'ms-settings:startupapps', label: 'Apps de inicio' },
  storage: { uri: 'ms-settings:storagesense', label: 'Almacenamiento' },
  personalization: { uri: 'ms-settings:personalization', label: 'Personalización' },
  privacy: { uri: 'ms-settings:privacy', label: 'Privacidad' },
  mouse: { uri: 'ms-settings:mousetouchpad', label: 'Ratón' },
  vpn: { uri: 'ms-settings:network-vpn', label: 'VPN' },
};

export async function openSettingsPage(page: string, by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  const p = SETTINGS_PAGES[page];
  if (!p) return { ok: false, error: 'No conozco esa página de ajustes.' };
  if (!win()) return notWin;
  await shell.openExternal(p.uri);
  return log('Ajustes de Windows', p.label, { ok: true, opened: p.label }, by);
}

// ---------- apps abiertas ----------

const PROTECTED = /^(explorer|winlogon|csrss|lsass|services|smss|svchost|dwm|wininit|system|registry|fontdrvhost|sihost|ctfmon|taskhostw|searchhost|startmenuexperiencehost|shellexperiencehost|runtimebroker|securityhealthsystray|msmpeng|kroo|electron)$/i;

export async function runningApps(): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  if (!win()) return notWin;
  try {
    const out = await ps(`Get-Process | Where-Object { $_.MainWindowTitle } | Sort-Object ProcessName -Unique | Select-Object -First 40 ProcessName, MainWindowTitle | ConvertTo-Json -Compress`);
    const raw = out ? JSON.parse(out) : [];
    const apps = (Array.isArray(raw) ? raw : [raw]).map((p: { ProcessName: string; MainWindowTitle: string }) => ({ name: p.ProcessName, window: String(p.MainWindowTitle).slice(0, 80) })).filter((p) => !PROTECTED.test(p.name));
    return { ok: true, apps };
  } catch (e) {
    return { ok: false, error: `No pude ver las apps abiertas: ${String((e as Error).message).slice(0, 100)}` };
  }
}

export async function closeApp(name: string, by: Who = 'kroo'): Promise<Result> {
  const no = denied('power');
  if (no) return no;
  if (!win()) return notWin;
  const n = String(name ?? '').trim().replace(/\.exe$/i, '');
  if (!/^[\w .\-]{1,60}$/.test(n)) return { ok: false, error: 'Nombre de app no válido.' };
  if (PROTECTED.test(n)) return log('Cerrar app', n, { ok: false, error: `Por seguridad no cierro «${n}»: es parte de Windows o de KROO.` }, by);
  const list = await runningApps();
  const apps = (list.apps as { name: string; window: string }[] | undefined) ?? [];
  const hit = apps.find((a) => a.name.toLowerCase() === n.toLowerCase()) ?? apps.find((a) => a.name.toLowerCase().includes(n.toLowerCase()) || a.window.toLowerCase().includes(n.toLowerCase()));
  if (!hit) return { ok: false, error: `No veo ninguna app abierta llamada «${n}».`, open: apps.map((a) => a.name) };
  if (!(await confirm(`¿Cerrar ${hit.name}?`, `KROO quiere cerrar «${hit.window || hit.name}». Si tienes algo sin guardar, la app te preguntará antes de cerrarse.`, 'Cerrar'))) {
    return log('Cerrar app', hit.name, { ok: false, error: 'Cancelado por el usuario.' }, by);
  }
  try {
    await ps(`Get-Process -Name '${hit.name.replace(/'/g, "''")}' -ErrorAction Stop | ForEach-Object { [void]$_.CloseMainWindow() }`);
    return log('Cerrar app', hit.name, { ok: true, closed: hit.name }, by);
  } catch (e) {
    return log('Cerrar app', hit.name, { ok: false, error: `No pude cerrarla: ${String((e as Error).message).slice(0, 100)}` }, by);
  }
}

// ---------- energía ----------

export type PowerAction = 'shutdown' | 'restart' | 'sleep' | 'cancel';
const POWER_ES: Record<PowerAction, string> = { shutdown: 'Apagar el PC', restart: 'Reiniciar el PC', sleep: 'Suspender el PC', cancel: 'Cancelar el apagado' };

export async function power(action: PowerAction, by: Who = 'kroo'): Promise<Result> {
  const no = denied('power');
  if (no) return no;
  if (!win()) return notWin;
  if (!(action in POWER_ES)) return { ok: false, error: 'Acción desconocida.' };
  if (action === 'cancel') {
    return new Promise((res) =>
      execFile('shutdown.exe', ['/a'], { windowsHide: true }, (err) => res(log('Energía', POWER_ES.cancel, err ? { ok: false, error: 'No había ningún apagado pendiente.' } : { ok: true }, by))),
    );
  }
  const detail =
    action === 'sleep'
      ? 'El PC se suspenderá ahora. Guarda lo que tengas abierto.'
      : `El PC se ${action === 'shutdown' ? 'apagará' : 'reiniciará'} en 1 minuto. Puedes pararlo diciendo «KROO, cancela el apagado».`;
  if (!(await confirm(`¿${POWER_ES[action]}?`, detail, action === 'sleep' ? 'Suspender' : action === 'shutdown' ? 'Apagar' : 'Reiniciar'))) {
    return log('Energía', POWER_ES[action], { ok: false, error: 'Cancelado por el usuario.' }, by);
  }
  try {
    if (action === 'sleep') await ps(`Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)`);
    else
      await new Promise<void>((res, rej) =>
        execFile('shutdown.exe', [action === 'shutdown' ? '/s' : '/r', '/t', '60', '/c', `KROO: ${action === 'shutdown' ? 'apagando' : 'reiniciando'} en 1 minuto.`], { windowsHide: true }, (err) =>
          err ? rej(err) : res(),
        ),
      );
    return log('Energía', POWER_ES[action], { ok: true, done: POWER_ES[action] }, by);
  } catch (e) {
    return log('Energía', POWER_ES[action], { ok: false, error: `No pude: ${String((e as Error).message).slice(0, 100)}` }, by);
  }
}

// ---------- archivos ----------

export const FOLDERS = { escritorio: 'desktop', documentos: 'documents', descargas: 'downloads', imagenes: 'pictures', videos: 'videos', musica: 'music' } as const;
export type FolderKey = keyof typeof FOLDERS;

/** Tus carpetas personales (y las de OneDrive). Fuera de aquí KROO no busca ni abre nada. */
export function roots(): string[] {
  const out = new Set<string>();
  for (const k of Object.values(FOLDERS)) {
    try {
      out.add(resolve(app.getPath(k)));
    } catch {
      /* sin esa carpeta */
    }
  }
  const od = process.env.OneDrive || process.env.OneDriveConsumer;
  if (od && existsSync(od)) out.add(resolve(od));
  // Nunca la carpeta personal entera (ahí están AppData, claves, configuraciones…): solo sus carpetas de usuario.
  const home = resolve(os.homedir());
  return [...out].filter((p) => existsSync(p) && p !== home && !home.startsWith(p + sep));
}

const inside = (p: string) => roots().some((r) => p === r || p.startsWith(r.endsWith(sep) ? r : r + sep));
const BLOCKED_EXT = /^\.(exe|bat|cmd|com|ps1|psm1|psd1|vbs|vbe|js|jse|wsf|wsh|msi|msp|mst|scr|hta|cpl|reg|lnk|url|jar|dll|sys|inf|pif|application|appref-ms|msc|gadget|settingcontent-ms|library-ms|search-ms)$/i;
const SKIP_DIR = /^(\.|node_modules$|\$recycle\.bin$|appdata$|system volume information$|__pycache__$|venv$|\.venv$)/i;
const KIND: Record<string, RegExp> = {
  documento: /\.(pdf|docx?|odt|rtf|txt|md|pages|xlsx?|ods|csv|pptx?|odp|key|epub)$/i,
  imagen: /\.(png|jpe?g|gif|webp|heic|bmp|svg|psd|ai|raw|cr2|nef|tiff?)$/i,
  video: /\.(mp4|mov|mkv|avi|webm|m4v|wmv|prproj|aep|drp|fcpxml)$/i,
  audio: /\.(mp3|wav|m4a|aac|flac|ogg|opus|aiff?)$/i,
};
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

type FileHit = { path: string; name: string; folder: string; size: number; modified: string; isDir: boolean };
const describe = async (p: string): Promise<FileHit | null> => {
  try {
    const st = await stat(p);
    return { path: p, name: basename(p), folder: p.slice(0, p.length - basename(p).length - 1), size: st.size, modified: new Date(st.mtimeMs).toISOString().slice(0, 16).replace('T', ' '), isDir: st.isDirectory() };
  } catch {
    return null;
  }
};

export async function searchFiles(input: { query: string; kind?: string; folder?: FolderKey }, by: Who = 'kroo'): Promise<Result> {
  const no = denied('files');
  if (no) return no;
  const words = fold(String(input.query ?? '')).split(/[\s_\-.]+/).filter((w) => w.length > 0);
  const kind = input.kind && KIND[input.kind] ? KIND[input.kind] : null;
  if (!words.length && !kind) return { ok: false, error: 'Dime qué buscar.' };
  const base = (input.folder && FOLDERS[input.folder] ? [resolve(app.getPath(FOLDERS[input.folder]))] : roots()).filter((p) => roots().includes(p));
  if (!base.length) return { ok: false, error: 'No encuentro esa carpeta.' };
  const hits: { p: string; score: number; m: number }[] = [];
  const t0 = Date.now();
  let seen = 0;
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 7 || Date.now() - t0 > 5000 || seen > 40_000) return;
    let items: import('node:fs').Dirent[] = [];
    try {
      items = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const it of items) {
      seen++;
      const p = join(dir, it.name);
      if (it.isDirectory()) {
        if (SKIP_DIR.test(it.name)) continue;
        const n = fold(it.name);
        if (!kind && words.length && words.every((w) => n.includes(w))) hits.push({ p, score: 2, m: 0 });
        await walk(p, depth + 1);
      } else if (it.isFile()) {
        if (kind && !kind.test(it.name)) continue;
        const n = fold(it.name);
        if (words.length && !words.every((w) => n.includes(w))) continue;
        hits.push({ p, score: n.startsWith(words[0] ?? '') ? 3 : 1, m: 0 });
      }
    }
  };
  for (const r of base) await walk(r, 0);
  const described = (await Promise.all(hits.slice(0, 400).map(async (h) => ({ h, d: await describe(h.p) })))).filter((x) => x.d) as { h: (typeof hits)[number]; d: FileHit }[];
  described.sort((a, b) => b.h.score - a.h.score || b.d.modified.localeCompare(a.d.modified));
  const files = described.slice(0, 25).map((x) => x.d);
  return log('Buscar archivos', `«${input.query ?? input.kind}» · ${files.length} resultados`, { ok: true, files, truncated: described.length > 25 }, by);
}

export async function recentFiles(input: { folder?: FolderKey; kind?: string }, by: Who = 'kroo'): Promise<Result> {
  const no = denied('files');
  if (no) return no;
  const key = input.folder && FOLDERS[input.folder] ? input.folder : 'descargas';
  const dir = resolve(app.getPath(FOLDERS[key]));
  if (!roots().includes(dir)) return { ok: false, error: 'No encuentro esa carpeta.' };
  const kind = input.kind && KIND[input.kind] ? KIND[input.kind] : null;
  let names: string[] = [];
  try {
    names = (await readdir(dir)).filter((n) => !n.startsWith('.') && !/^desktop\.ini$/i.test(n) && (!kind || kind.test(n)));
  } catch {
    return { ok: false, error: 'No puedo abrir esa carpeta.' };
  }
  const files = ((await Promise.all(names.slice(0, 2000).map((n) => describe(join(dir, n))))).filter(Boolean) as FileHit[]).sort((a, b) => b.modified.localeCompare(a.modified)).slice(0, 15);
  return log('Archivos recientes', key, { ok: true, folder: key, files }, by);
}

function checkPath(p: string): { path?: string; error?: string } {
  const full = resolve(String(p ?? ''));
  if (!p || !inside(full)) return { error: 'Por seguridad solo abro cosas de tus carpetas personales (Escritorio, Documentos, Descargas, Imágenes, Vídeos, Música y OneDrive).' };
  if (!existsSync(full)) return { error: 'Ese archivo ya no existe.' };
  return { path: full };
}

export async function openFile(input: { path: string; reveal?: boolean }, by: Who = 'kroo'): Promise<Result> {
  const no = denied('files');
  if (no) return no;
  const c = checkPath(input.path);
  if (!c.path) return log('Abrir archivo', basename(String(input.path ?? '')), { ok: false, error: c.error }, by);
  if (input.reveal) {
    shell.showItemInFolder(c.path);
    return log('Mostrar en carpeta', basename(c.path), { ok: true, shown: c.path }, by);
  }
  const st = await stat(c.path);
  if (!st.isDirectory() && BLOCKED_EXT.test(extname(c.path))) {
    return log('Abrir archivo', basename(c.path), { ok: false, error: 'Por seguridad KROO no ejecuta programas ni scripts. Para abrir una app, dime «abre …» con su nombre.' }, by);
  }
  const err = await shell.openPath(c.path);
  return log('Abrir archivo', basename(c.path), err ? { ok: false, error: err } : { ok: true, opened: basename(c.path) }, by);
}

const TEXT_EXT = /^\.(txt|md|markdown|csv|tsv|json|log|srt|vtt|ass|html?|xml|ya?ml|ini|toml|rtf|tex)$/i;
export async function readFile(input: { path: string }, by: Who = 'kroo'): Promise<Result> {
  const no = denied('files');
  if (no) return no;
  const c = checkPath(input.path);
  if (!c.path) return { ok: false, error: c.error };
  if (!TEXT_EXT.test(extname(c.path))) return { ok: false, error: 'Solo puedo leer documentos de texto (txt, md, csv, json, subtítulos…). Ábrelo y cópiame lo que quieras que lea.' };
  const fh = await fsOpen(c.path, 'r');
  try {
    const buf = Buffer.alloc(24_000);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    const st = await fh.stat();
    const text = buf.subarray(0, bytesRead).toString('utf8').replace(/\u0000/g, '');
    return log('Leer archivo', basename(c.path), { ok: true, name: basename(c.path), text: text.slice(0, 12_000), truncated: st.size > 12_000 }, by);
  } finally {
    await fh.close();
  }
}

export async function writeClipboard(text: string, by: Who = 'kroo'): Promise<Result> {
  const no = denied('control');
  if (no) return no;
  const t = String(text ?? '').slice(0, 20_000);
  if (!t) return { ok: false, error: 'No hay texto que copiar.' };
  await clipboard.writeText(t);
  return log('Portapapeles', `Copiado (${t.length} caracteres)`, { ok: true }, by);
}

/** Abre la app de la que vino una notificación (por su identificador de Windows). */
export async function openFromNotification(appId: string, app: string, by: Who = 'tú'): Promise<Result> {
  if (!win()) return notWin;
  if (!/^[\w.\-!{}\\ ]{3,200}$/.test(appId) || /\.\./.test(appId)) return { ok: false, error: 'No sé abrir esa app.' };
  spawn('explorer.exe', [`shell:AppsFolder\\${appId}`], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  return log('Abrir app', app, { ok: true }, by);
}

export const hasPerm = (p: PermKey) => !!opts.perms()[p];
