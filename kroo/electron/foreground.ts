// La ventana que tienes delante (app y título), SOLO mientras estás en una sesión de enfoque y tienes activado
// «Avisarme si me distraigo». Sirve para que la isla te pregunte si vuelves a lo tuyo cuando abres YouTube,
// Instagram… No se guarda nada: se mira, se compara con tu lista y se olvida. Nada sale del PC.
// Cómo: un PowerShell pequeño pregunta a Windows (user32: GetForegroundWindow) cada segundo y medio y solo
// escribe una línea cuando cambia: «F|» + JSON en base64 {app, title}.
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';

export interface Foreground {
  app: string;
  title: string;
}

/** `__PID__` se rellena al arrancar. */
export const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$parent = __PID__
function Say($tag, $obj) {
  $json = $obj | ConvertTo-Json -Compress
  [Console]::Out.WriteLine($tag + '|' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
  [Console]::Out.Flush()
}
try {
  Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class KrooFg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  public static string Title(IntPtr h) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
}
'@
} catch { Say 'E' @{ msg = 'unsupported' }; exit 3 }
$last = ''
while ($true) {
  if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { exit 0 }
  try {
    $h = [KrooFg]::GetForegroundWindow()
    if ($h -ne [IntPtr]::Zero) {
      $fpid = [uint32]0
      [void][KrooFg]::GetWindowThreadProcessId($h, [ref]$fpid)
      $name = ''
      try { $name = (Get-Process -Id $fpid -ErrorAction Stop).ProcessName } catch {}
      $title = [KrooFg]::Title($h)
      $sig = $name + '|' + $title
      if ($sig -ne $last) { $last = $sig; Say 'F' @{ app = $name; title = $title } }
    }
  } catch {}
  Start-Sleep -Milliseconds 1500
}
`;

export const buildScript = (pid: number) => SCRIPT.replace('__PID__', String(Math.trunc(pid)));

let child: ChildProcess | null = null;
let mockTimer: NodeJS.Timeout | null = null;
let wanted = false;
let current: Foreground | null = null;
let onChange: (f: Foreground | null) => void = () => {};

export const initForeground = (cb: typeof onChange) => (onChange = cb);
export const foreground = () => current;

function emit(f: Foreground | null) {
  if (f && current && f.app === current.app && f.title === current.title) return;
  current = f;
  onChange(f);
}

function handleLine(line: string) {
  const i = line.indexOf('|');
  if (i < 0) return;
  const tag = line.slice(0, i);
  if (tag !== 'F') return;
  try {
    const o = JSON.parse(Buffer.from(line.slice(i + 1), 'base64').toString('utf8')) as Partial<Foreground>;
    emit({ app: String(o.app ?? '').slice(0, 80), title: String(o.title ?? '').slice(0, 300) });
  } catch {
    /* línea rota */
  }
}

/** Pruebas: KROO_FG_MOCK=<archivo> con «app|título»; se relee cada medio segundo. */
function startMock(file: string) {
  const read = () => {
    try {
      const [app, ...rest] = readFileSync(file, 'utf8').trim().split('|');
      emit({ app, title: rest.join('|') });
    } catch {
      /* aún no existe */
    }
  };
  read();
  mockTimer = setInterval(read, 500);
}

function launch() {
  if (child || mockTimer || !wanted) return;
  if (process.env.KROO_FG_MOCK) return startMock(process.env.KROO_FG_MOCK);
  if (process.platform !== 'win32' && !process.env.KROO_PWSH) return;
  const encoded = Buffer.from(buildScript(process.pid), 'utf16le').toString('base64');
  try {
    child = spawn(process.env.KROO_PWSH || 'powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, POWERSHELL_TELEMETRY_OPTOUT: '1' },
    });
  } catch {
    child = null;
    return;
  }
  const me = child;
  let buf = '';
  me.stdout?.setEncoding('utf8');
  me.stdout?.on('data', (d: string) => {
    buf = (buf + d).slice(-20_000);
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) handleLine(line);
    }
  });
  me.on('error', () => {
    if (child === me) child = null;
  });
  me.on('exit', () => {
    if (child === me) child = null;
  });
}

/** Encender solo durante el enfoque; al apagar se olvida la ventana. */
export function setForegroundWatch(on: boolean) {
  wanted = on;
  if (on) return launch();
  child?.kill();
  child = null;
  if (mockTimer) clearInterval(mockTimer);
  mockTimer = null;
  emit(null);
}
