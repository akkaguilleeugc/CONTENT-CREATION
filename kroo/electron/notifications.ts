// Notificaciones de Windows. Si le das permiso (Ajustes → Permisos), KROO lee las notificaciones que llegan a tu
// PC (WhatsApp, Instagram, correo, Teams…) para enseñártelas en la isla y contártelas cuando le preguntes.
//
// Cómo: Windows guarda las notificaciones del centro de actividades en
// %LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db (SQLite). Un PowerShell oculto la lee cada pocos
// segundos en solo lectura con el SQLite que trae Windows (winsqlite3.dll): no hace falta instalar nada.
// Privacidad: las notificaciones solo están en la memoria de KROO (nunca se escriben en disco) y solo salen del PC
// si le preguntas a KROO por ellas (entonces van a OpenAI para que te responda).
import { spawn, type ChildProcess } from 'node:child_process';

export interface PcNotification {
  id: string;
  /** Nombre bonito de la app («WhatsApp», «Outlook»…). */
  app: string;
  /** Identificador de Windows de la app (AUMID), para abrirla. */
  appId: string;
  title: string;
  body: string;
  /** Web de origen si viene del navegador («web.whatsapp.com»). */
  via?: string;
  /** Enlace que abre la conversación exacta (si la app lo pone en la notificación y es de confianza). */
  link?: string;
  at: number;
}

/** Esquemas que KROO abre desde una notificación (abren la app en el chat, nunca ejecutan nada). */
const SAFE_SCHEMES = /^(https?|whatsapp|tg|msteams|slack|discord|spotify|mailto|ms-outlook|outlookmail|zoommtg|notion|instagram|fb-messenger|sgnl|skype):/i;
export function safeLink(raw: string): string {
  const v = raw.trim();
  if (!v || v.length > 1000 || /[\s"'<>`]/.test(v) || !SAFE_SCHEMES.test(v)) return '';
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) && !u.hostname ? '' : v;
  } catch {
    return '';
  }
}

export interface NotifStatus {
  supported: boolean;
  running: boolean;
  error?: string;
}

const MAX = 200;
let list: PcNotification[] = [];
let child: ChildProcess | null = null;
let restartTimer: NodeJS.Timeout | null = null;
let state: NotifStatus = { supported: process.platform === 'win32', running: false };
let handlers: { onNew: (n: PcNotification[]) => void; onChange: () => void } = { onNew: () => {}, onChange: () => {} };
let wanted = false;
let failures = 0;

// ---------- lectura (PowerShell + winsqlite3) ----------

/** El script de PowerShell. `__LIB__`, `__DB__` y `__PID__` se rellenan al arrancar (en pruebas apuntan a otro SQLite). */
export const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$parent = __PID__
$db = __DB__
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class KrooWpn {
  const string L = "__LIB__";
  [DllImport(L)] static extern int sqlite3_open_v2(byte[] f, out IntPtr db, int flags, IntPtr vfs);
  [DllImport(L)] static extern int sqlite3_close(IntPtr db);
  [DllImport(L)] static extern int sqlite3_busy_timeout(IntPtr db, int ms);
  [DllImport(L)] static extern int sqlite3_prepare_v2(IntPtr db, byte[] sql, int n, out IntPtr st, IntPtr tail);
  [DllImport(L)] static extern int sqlite3_bind_int64(IntPtr st, int i, long v);
  [DllImport(L)] static extern int sqlite3_step(IntPtr st);
  [DllImport(L)] static extern long sqlite3_column_int64(IntPtr st, int i);
  [DllImport(L)] static extern IntPtr sqlite3_column_blob(IntPtr st, int i);
  [DllImport(L)] static extern int sqlite3_column_bytes(IntPtr st, int i);
  [DllImport(L)] static extern int sqlite3_finalize(IntPtr st);
  [DllImport(L)] static extern IntPtr sqlite3_errmsg(IntPtr db);
  static byte[] Z(string s) { return Encoding.UTF8.GetBytes(s + "\0"); }
  static byte[] Col(IntPtr st, int i) {
    IntPtr p = sqlite3_column_blob(st, i);
    int n = sqlite3_column_bytes(st, i);
    byte[] b = new byte[n];
    if (n > 0 && p != IntPtr.Zero) Marshal.Copy(p, b, 0, n);
    return b;
  }
  // Una línea por notificación: id|llegada|app (base64)|contenido XML (base64).
  public static List<string> Read(string path, long after, int limit, int flags) {
    List<string> rows = new List<string>();
    IntPtr db;
    int rc = sqlite3_open_v2(Z(path), out db, flags, IntPtr.Zero);
    try {
      if (rc != 0) throw new Exception("open " + rc);
      sqlite3_busy_timeout(db, 3000);
      string sql = "SELECT n.Id, n.ArrivalTime, IFNULL(h.PrimaryId, ''), n.Payload FROM Notification n " +
        "LEFT JOIN NotificationHandler h ON h.RecordId = n.HandlerId " +
        "WHERE n.Type = 'toast' AND n.ArrivalTime > ?1 ORDER BY n.ArrivalTime DESC LIMIT ?2";
      IntPtr st;
      rc = sqlite3_prepare_v2(db, Z(sql), -1, out st, IntPtr.Zero);
      if (rc != 0) throw new Exception("prepare " + rc + ": " + Marshal.PtrToStringAnsi(sqlite3_errmsg(db)));
      try {
        sqlite3_bind_int64(st, 1, after);
        sqlite3_bind_int64(st, 2, limit);
        while ((rc = sqlite3_step(st)) == 100) {
          rows.Add(sqlite3_column_int64(st, 0) + "|" + sqlite3_column_int64(st, 1) + "|" +
            Convert.ToBase64String(Col(st, 2)) + "|" + Convert.ToBase64String(Col(st, 3)));
        }
        if (rc != 101) throw new Exception("step " + rc);
      } finally { sqlite3_finalize(st); }
    } finally { if (db != IntPtr.Zero) sqlite3_close(db); }
    return rows;
  }
}
'@
function Say($line) { [Console]::Out.WriteLine($line); [Console]::Out.Flush() }
# Si no se puede leer en su sitio, se lee una copia temporal que se borra justo después de leerla.
$tmpRoot = [IO.Path]::GetTempPath()
Get-ChildItem -LiteralPath $tmpRoot -Directory -Filter 'kroo-wpn-*' -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
$tmp = Join-Path $tmpRoot ('kroo-wpn-' + $PID)
function Copy-Shared($src, $dst) {
  if (-not (Test-Path -LiteralPath $src)) { return }
  $in = [IO.File]::Open($src, 'Open', 'Read', 'ReadWrite, Delete')
  try { $out = [IO.File]::Create($dst); try { $in.CopyTo($out) } finally { $out.Dispose() } } finally { $in.Dispose() }
}
function Read-Copy($after, $limit) {
  try {
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    $c = Join-Path $tmp 'n.db'
    Copy-Shared $db $c
    Copy-Shared ($db + '-wal') ($c + '-wal')
    return [KrooWpn]::Read($c, $after, $limit, 2)
  } finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
if (-not (Test-Path -LiteralPath $db)) { Say 'E|nodb'; exit 3 }
$after = [long]0
$first = $true
$copy = $false
try {
  while ($true) {
    if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { break }
    try {
      $limit = 60
      if ($first) { $limit = 40 }
      if ($copy) { $rows = Read-Copy $after $limit }
      else {
        try { $rows = [KrooWpn]::Read($db, $after, $limit, 1) }
        catch { $copy = $true; $rows = Read-Copy $after $limit }
      }
      $tag = 'N'
      if ($first) { $tag = 'H' }
      foreach ($r in $rows) {
        $t = [long]($r.Split('|')[1])
        if ($t -gt $after) { $after = $t }
        Say ($tag + '|' + $r)
      }
      if ($first) { Say 'R|'; $first = $false }
    } catch { Say ('E|' + $_.Exception.Message) }
    Start-Sleep -Milliseconds 2500
  }
} finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
`;

export function buildScript(opts: { lib: string; db: string; pid: number }) {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  return SCRIPT.replace('__LIB__', opts.lib).replace('__DB__', q(opts.db)).replace('__PID__', String(opts.pid));
}

// ---------- interpretar ----------

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENT[e.toLowerCase()] ?? m;
    });

/** Saca título, texto y origen del XML de una notificación de Windows. */
export function parseToast(xml: string): { title: string; body: string; via: string; link: string } {
  const texts: string[] = [];
  let via = '';
  // <toast launch="whatsapp://…" activationType="protocol">: abre la conversación exacta.
  const head = xml.match(/<toast\b([^>]*)>/i)?.[1] ?? '';
  const attr = (name: string) => decode(head.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'))?.[1] ?? head.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, 'i'))?.[1] ?? '');
  const link = /^protocol$/i.test(attr('activationType')) ? safeLink(attr('launch')) : '';
  for (const m of xml.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)) {
    const v = decode(m[2]).replace(/\s+/g, ' ').trim();
    if (!v) continue;
    if (/placement\s*=\s*["']attribution["']/i.test(m[1])) via = v.replace(/^(via|vía|desde)\s+/i, '');
    else texts.push(v);
  }
  return { title: texts[0] ?? '', body: texts.slice(1).join(' · '), via, link };
}

const KNOWN: [RegExp, string][] = [
  [/whatsapp/i, 'WhatsApp'],
  [/telegram/i, 'Telegram'],
  [/instagram/i, 'Instagram'],
  [/discord/i, 'Discord'],
  [/slack/i, 'Slack'],
  [/teams/i, 'Teams'],
  [/outlook|olk\.exe|microsoft\.office\.outlook/i, 'Outlook'],
  [/windowscommunicationsapps|microsoft\.windows\.mail/i, 'Correo'],
  [/gmail/i, 'Gmail'],
  [/spotify/i, 'Spotify'],
  [/tiktok/i, 'TikTok'],
  [/youtube/i, 'YouTube'],
  [/messenger/i, 'Messenger'],
  [/signal/i, 'Signal'],
  [/zoom/i, 'Zoom'],
  [/notion/i, 'Notion'],
  [/steam/i, 'Steam'],
  [/chrome/i, 'Chrome'],
  [/msedge|microsoftedge/i, 'Edge'],
  [/firefox/i, 'Firefox'],
  [/opera/i, 'Opera'],
  [/brave/i, 'Brave'],
  [/phonelink|yourphone/i, 'Enlace Móvil'],
  [/sechealth|defender|windows\.security/i, 'Seguridad de Windows'],
  [/windowsstore/i, 'Microsoft Store'],
  [/windows\.systemtoast|windows\.explorer|^microsoft\.windows/i, 'Windows'],
];
const BROWSERS = ['Chrome', 'Edge', 'Firefox', 'Opera', 'Brave'];

/** «5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App» → «WhatsApp». Si viene del navegador, usa la web («web.whatsapp.com» → WhatsApp). */
export function appName(aumid: string, via = ''): string {
  const hit = KNOWN.find(([re]) => re.test(aumid))?.[1];
  if (via && (!hit || BROWSERS.includes(hit))) {
    const fromVia = KNOWN.find(([re]) => re.test(via))?.[1];
    if (fromVia && !BROWSERS.includes(fromVia)) return fromVia;
    const host = via.replace(/^https?:\/\//, '').split('/')[0];
    if (/\.[a-z]{2,}$/i.test(host)) return host.replace(/^www\./, '');
  }
  if (hit) return hit;
  let s = aumid.split('!')[0];
  if (/\\/.test(s)) s = s.split('\\').pop() ?? s;
  s = s.replace(/\.exe$/i, '').split('_')[0];
  const parts = s.split('.').filter((p) => p && !/^(com|org|net|app|desktop|squirrel|microsoft|windows|[0-9a-f]{6,}|[0-9A-F]+[A-Z])$/i.test(p));
  const name = (parts.pop() ?? s).replace(/([a-z])([A-Z])/g, '$1 $2');
  return name ? name[0].toUpperCase() + name.slice(1) : 'App';
}

/** FILETIME de Windows (100 ns desde 1601) → milisegundos de JavaScript. */
const fromFiletime = (ft: number) => (ft > 1e15 ? Math.round(ft / 10_000 - 11_644_473_600_000) : Date.now());

function handleLine(line: string) {
  const [tag, ...rest] = line.split('|');
  if (tag === 'R') {
    failures = 0;
    state = { ...state, running: true, error: undefined };
    handlers.onChange();
    return;
  }
  if (tag === 'E') {
    const msg = rest.join('|');
    state = { ...state, error: msg === 'nodb' ? 'Este Windows no tiene el registro de notificaciones (¿están desactivadas en Configuración → Sistema → Notificaciones?).' : `No se pudieron leer: ${msg.slice(0, 140)}` };
    handlers.onChange();
    return;
  }
  if (tag !== 'N' && tag !== 'H') return;
  const [id, at, app64, xml64] = rest;
  if (!id || !xml64) return;
  const aumid = Buffer.from(app64 ?? '', 'base64').toString('utf8');
  if (/kroo/i.test(aumid)) return; // las de KROO ya las ves en la isla
  const xml = Buffer.from(xml64, 'base64').toString('utf8');
  const t = parseToast(xml);
  if (!t.title && !t.body) return;
  if (list.some((n) => n.id === id)) return;
  const n: PcNotification = { id, app: appName(aumid, t.via), appId: aumid, title: t.title.slice(0, 200), body: t.body.slice(0, 600), via: t.via || undefined, link: t.link || undefined, at: fromFiletime(Number(at)) };
  list = [n, ...list].sort((a, b) => b.at - a.at).slice(0, MAX);
  if (tag === 'N') pending.push(n);
}

let pending: PcNotification[] = [];
let flushTimer: NodeJS.Timeout | null = null;
function flushSoon() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const fresh = pending;
    pending = [];
    handlers.onChange();
    if (fresh.length) handlers.onNew(fresh);
  }, 120);
}

function launch() {
  if (child || !wanted) return;
  const local = process.env.LOCALAPPDATA ?? '';
  const db = process.env.KROO_WPN_DB || `${local}\\Microsoft\\Windows\\Notifications\\wpndatabase.db`;
  const lib = process.env.KROO_WPN_LIB || 'winsqlite3.dll';
  const exe = process.env.KROO_PWSH || 'powershell.exe';
  const script = buildScript({ lib, db, pid: process.pid });
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  try {
    child = spawn(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, POWERSHELL_TELEMETRY_OPTOUT: '1' } });
  } catch (e) {
    state = { ...state, running: false, error: `No se pudo iniciar PowerShell: ${String(e).slice(0, 120)}` };
    handlers.onChange();
    return;
  }
  let buf = '';
  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', (d: string) => {
    buf += d;
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) handleLine(line);
    }
    flushSoon();
  });
  let err = '';
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (d: string) => (err = (err + d).slice(-600)));
  child.on('error', (e) => {
    state = { ...state, running: false, error: `No se pudo iniciar PowerShell: ${String(e.message).slice(0, 120)}` };
    handlers.onChange();
  });
  child.on('exit', (code) => {
    child = null;
    state = { ...state, running: false, error: state.error ?? (wanted ? `El lector de notificaciones se cerró (${code ?? '?'}). ${err.split('\n').find((l) => l.trim()) ?? ''}`.trim() : undefined) };
    handlers.onChange();
    // Si se cae, se reintenta con calma (cada vez más espaciado), mientras el permiso siga activo.
    if (wanted && code !== 3) {
      failures++;
      restartTimer = setTimeout(launch, Math.min(5 * 60_000, 5_000 * 2 ** Math.min(failures, 6)));
    }
  });
}

// ---------- API ----------

export function initNotifications(h: typeof handlers) {
  handlers = h;
}

export function setNotificationsEnabled(on: boolean) {
  const supported = process.platform === 'win32' || !!process.env.KROO_PWSH;
  state = { ...state, supported };
  wanted = on && supported;
  if (wanted) {
    state = { ...state, error: undefined };
    launch();
  } else {
    if (restartTimer) clearTimeout(restartTimer);
    restartTimer = null;
    child?.kill();
    child = null;
    list = [];
    pending = [];
    state = { ...state, running: false, error: undefined };
  }
  handlers.onChange();
}

export const notificationsStatus = (): NotifStatus => ({ ...state, running: state.running && !!child });
export const listNotifications = () => list;
export function clearNotifications() {
  list = [];
  handlers.onChange();
}

/** Para la IA: las últimas notificaciones, opcionalmente de una app. */
export function recentNotifications(opts: { app?: string; limit?: number } = {}) {
  const q = (opts.app ?? '').toLowerCase().trim();
  return list.filter((n) => !q || n.app.toLowerCase().includes(q) || (n.via ?? '').toLowerCase().includes(q)).slice(0, Math.min(50, opts.limit ?? 15));
}

/** Identificador de app seguro para «shell:AppsFolder\…» (solo letras, números y . _ - ! { } \ espacio). */
export const safeAumid = (id: string) => /^[\w.\-!{}\\ ]{3,200}$/.test(id) && !/\.\./.test(id);

export function stopNotifications() {
  wanted = false;
  child?.kill();
  child = null;
}
