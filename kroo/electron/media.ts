// Lo que suena en tu PC (Spotify, YouTube Music, el navegador…), para enseñarlo en la isla con su carátula,
// controlarlo y sincronizar la letra.
//
// Cómo: Windows reúne todo lo que se reproduce en los «controles de transporte multimedia» (lo mismo que ves al
// subir el volumen con las teclas). Un PowerShell oculto lee esa API (GlobalSystemMediaTransportControls) cada
// segundo, solo avisa cuando algo cambia y recibe las órdenes (pausa, siguiente, saltar a un segundo) por su
// entrada estándar. No hace falta instalar nada ni iniciar sesión en Spotify.
// Privacidad: nada de esto sale del PC. Solo la letra: si la activas, el título y el artista de la canción se
// buscan en lrclib.net (ver lyrics.ts).
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';

export interface NowPlaying {
  /** Identificador de Windows de la app («Spotify.exe», «…SpotifyMusic…!Spotify», «chrome»…). */
  appId: string;
  /** Nombre bonito («Spotify», «Chrome»…). */
  app: string;
  title: string;
  artist: string;
  album: string;
  status: 'playing' | 'paused' | 'stopped' | 'changing';
  /** Posición (ms) en el momento `at`; si suena, la real es pos + (ahora − at). */
  pos: number;
  /** Duración (ms); 0 si la app no la da. */
  dur: number;
  at: number;
  /** La app da la posición de verdad (si no, se estima desde que empezó la canción). */
  timeline: boolean;
  canNext: boolean;
  canPrev: boolean;
  canSeek: boolean;
  canToggle: boolean;
  /** Carátula como data URL (o vacío). */
  art: string;
  /** Cambia con cada canción (título|artista|álbum). */
  key: string;
}

export interface MediaStatus {
  supported: boolean;
  running: boolean;
  error?: string;
}

export type MediaAction = 'toggle' | 'play' | 'pause' | 'next' | 'prev' | 'seek';

// ---------- el script ----------

/** `__PID__` y `__SOURCE__` se rellenan al arrancar. Una línea por mensaje: etiqueta|JSON en base64 (UTF-8). */
export const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$parent = __PID__
$source = __SOURCE__
function Say($tag, $obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 4
  [Console]::Out.WriteLine($tag + '|' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
  [Console]::Out.Flush()
}
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
  [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
} catch { Say 'E' @{ msg = 'unsupported' }; exit 3 }
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' } | Select-Object -First 1
function Await($op, [Type]$type, [int]$ms = 4000) {
  $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $t.Wait($ms)) { throw 'timeout' }
  return $t.Result
}
try {
  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
} catch { Say 'E' @{ msg = 'unsupported' }; exit 3 }

# La sesión que se enseña: Spotify si suena; si no (y se permite cualquier app), la que suena. Si nada suena,
# se queda la que ya se enseñaba (en pausa), para no saltar de una app a otra al pausar.
$curId = ''
function Pick() {
  $all = @($mgr.GetSessions())
  if ($source -eq 'spotify') { $all = @($all | Where-Object { $_.SourceAppUserModelId -match 'spotify' }) }
  if ($all.Count -eq 0) { return $null }
  $playing = @($all | Where-Object { [string]$_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' })
  $spot = @($playing | Where-Object { $_.SourceAppUserModelId -match 'spotify' })
  if ($spot.Count -gt 0) { return $spot[0] }
  $same = @($all | Where-Object { [string]$_.SourceAppUserModelId -eq $script:curId })
  if ($playing.Count -gt 0) {
    $keep = @($playing | Where-Object { [string]$_.SourceAppUserModelId -eq $script:curId })
    if ($keep.Count -gt 0) { return $keep[0] }
    return $playing[0]
  }
  if ($same.Count -gt 0) { return $same[0] }
  $spot = @($all | Where-Object { $_.SourceAppUserModelId -match 'spotify' })
  if ($spot.Count -gt 0) { return $spot[0] }
  if ($source -eq 'spotify') { return $all[0] }
  $c = $mgr.GetCurrentSession()
  if ($null -ne $c) { return $c }
  return $all[0]
}

function Art($props) {
  try {
    if ($null -eq $props.Thumbnail) { return '' }
    $ras = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    try {
      if ($ras.Size -le 0 -or $ras.Size -gt 1500000) { return '' }
      $size = [uint32]$ras.Size
      $reader = New-Object Windows.Storage.Streams.DataReader ($ras.GetInputStreamAt(0))
      Await ($reader.LoadAsync($size)) ([uint32]) | Out-Null
      $bytes = New-Object byte[] $size
      $reader.ReadBytes($bytes)
      $ct = [string]$ras.ContentType
      if (-not $ct) { $ct = 'image/png' }
      return 'data:' + $ct + ';base64,' + [Convert]::ToBase64String($bytes)
    } finally { $ras.Dispose() }
  } catch { return '' }
}

$cur = $null
$lastKey = ''
$lastState = ''
$lastArt = ''
function Poll() {
  $s = Pick
  $script:cur = $s
  if ($null -ne $s) { $script:curId = [string]$s.SourceAppUserModelId }
  if ($null -eq $s) {
    if ($script:lastState -ne 'none') { Say 'N' @{}; $script:lastState = 'none'; $script:lastKey = '' }
    return
  }
  $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $s.GetPlaybackInfo()
  $tl = $s.GetTimelineProperties()
  $key = [string]$s.SourceAppUserModelId + '|' + $props.Title + '|' + $props.Artist + '|' + $props.AlbumTitle
  if ($key -ne $script:lastKey) { $script:lastKey = $key; $script:lastArt = Art $props; $artNew = $true } else { $artNew = $false }
  $c = $pb.Controls
  $st = [ordered]@{
    appId = [string]$s.SourceAppUserModelId
    title = [string]$props.Title
    artist = [string]$props.Artist
    album = [string]$props.AlbumTitle
    status = ([string]$pb.PlaybackStatus).ToLower()
    pos = [long]$tl.Position.TotalMilliseconds
    dur = [long]($tl.EndTime - $tl.StartTime).TotalMilliseconds
    at = [long]$tl.LastUpdatedTime.ToUnixTimeMilliseconds()
    canNext = [bool]$c.IsNextEnabled
    canPrev = [bool]$c.IsPreviousEnabled
    canSeek = [bool]$c.IsPlaybackPositionEnabled
    canToggle = [bool]($c.IsPlayPauseToggleEnabled -or $c.IsPlayEnabled -or $c.IsPauseEnabled)
  }
  $sig = ($st.Values | ForEach-Object { [string]$_ }) -join '|'
  if ($sig -ne $script:lastState -or $artNew) {
    $script:lastState = $sig
    if ($artNew) { $st.art = $script:lastArt }
    Say 'S' $st
  }
}

# Teclas multimedia del teclado: el plan B si la app no acepta la orden por la API (Windows las manda a lo que suena).
$keysReady = $false
function MediaKey([byte]$vk) {
  if (-not $script:keysReady) {
    Add-Type -Namespace KrooMk -Name Key -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);'
    $script:keysReady = $true
  }
  [KrooMk.Key]::keybd_event($vk, 0, 1, [UIntPtr]::Zero)
  [KrooMk.Key]::keybd_event($vk, 0, 3, [UIntPtr]::Zero)
}

function Run($cmd) {
  $parts = $cmd.Split('|')
  $id = $parts[0]
  $act = $parts[1]
  $ok = $false
  $via = 'api'
  $before = ''
  try {
    # La sesión de ahora mismo (no la de hace un segundo: Spotify la cambia al empezar o parar).
    $s = Pick
    $script:cur = $s
    if ($null -ne $s) {
      $script:curId = [string]$s.SourceAppUserModelId
      $before = [string]$s.GetPlaybackInfo().PlaybackStatus
      switch ($act) {
        'toggle' {
          if ($before -eq 'Playing') { $ok = Await ($s.TryPauseAsync()) ([bool]) 1500 } else { $ok = Await ($s.TryPlayAsync()) ([bool]) 1500 }
          if (-not $ok) { $ok = Await ($s.TryTogglePlayPauseAsync()) ([bool]) 1500 }
        }
        'play' { $ok = Await ($s.TryPlayAsync()) ([bool]) 2000 }
        'pause' { $ok = Await ($s.TryPauseAsync()) ([bool]) 2000 }
        'next' { $ok = Await ($s.TrySkipNextAsync()) ([bool]) 2000 }
        'prev' { $ok = Await ($s.TrySkipPreviousAsync()) ([bool]) 2000 }
        'seek' { $ok = Await ($s.TryChangePlaybackPositionAsync([long]$parts[2] * 10000)) ([bool]) 2000 }
      }
    }
  } catch { $ok = $false }
  # Hay apps que dicen que sí y no hacen nada: si en 1,5 s no ha cambiado entre pausa y play, se usa la tecla.
  if ($act -eq 'toggle' -and $ok -and $before) {
    $changed = $false
    for ($k = 0; $k -lt 15 -and -not $changed; $k++) {
      Start-Sleep -Milliseconds 100
      try {
        $now = Pick
        if ($null -ne $now -and [string]$now.GetPlaybackInfo().PlaybackStatus -ne $before) { $changed = $true }
      } catch { }
    }
    if (-not $changed) { $ok = $false }
  }
  $vk = @{ toggle = 0xB3; next = 0xB0; prev = 0xB1 }[$act]
  if (-not $ok -and $null -ne $vk) {
    try { MediaKey ([byte]$vk); $ok = $true; $via = 'key' } catch { $ok = $false }
  }
  Say 'A' @{ id = $id; ok = [bool]$ok; via = $via; before = $before.ToLower() }
}

# Las órdenes llegan por la entrada estándar sin bloquear el sondeo.
$stdin = New-Object IO.StreamReader ([Console]::OpenStandardInput()), ([Text.Encoding]::UTF8)
$line = $stdin.ReadLineAsync()
Say 'R' @{}
$next = [DateTime]::MinValue
while ($true) {
  if ($line.Wait(150)) {
    $cmd = $line.Result
    if ($null -eq $cmd) { break }
    if ($cmd) { Run $cmd; $next = [DateTime]::MinValue }
    $line = $stdin.ReadLineAsync()
    continue
  }
  if ([DateTime]::UtcNow -ge $next) {
    if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { break }
    try { Poll } catch { Say 'E' @{ msg = [string]$_.Exception.Message } }
    $next = [DateTime]::UtcNow.AddMilliseconds(900)
  }
}
`;

export function buildScript(opts: { pid: number; source: 'any' | 'spotify' }) {
  return SCRIPT.replace('__PID__', String(opts.pid)).replace('__SOURCE__', `'${opts.source === 'spotify' ? 'spotify' : 'any'}'`);
}

// ---------- estado ----------

let state: MediaStatus = { supported: process.platform === 'win32', running: false };
let np: NowPlaying | null = null;
let child: ChildProcess | null = null;
let wanted = false;
let source: 'any' | 'spotify' = 'any';
let failures = 0;
let restartTimer: NodeJS.Timeout | null = null;
let handlers: { onChange: (np: NowPlaying | null) => void; onStatus: () => void } = { onChange: () => {}, onStatus: () => {} };
const acks = new Map<string, (ok: boolean) => void>();
let seq = 0;
/** Cuándo empezó a sonar la canción actual (para estimar la posición si la app no la da). */
let startedAt = 0;
let pausedPos = 0;

const APPS: [RegExp, string][] = [
  [/spotify/i, 'Spotify'],
  [/applemusic|itunes/i, 'Apple Music'],
  [/zunemusic|music\.ui|media\.player/i, 'Reproductor multimedia'],
  [/deezer/i, 'Deezer'],
  [/tidal/i, 'TIDAL'],
  [/amazon.*music/i, 'Amazon Music'],
  [/youtube/i, 'YouTube Music'],
  [/soundcloud/i, 'SoundCloud'],
  [/chrome/i, 'Chrome'],
  [/msedge|microsoftedge/i, 'Edge'],
  [/firefox/i, 'Firefox'],
  [/opera/i, 'Opera'],
  [/brave/i, 'Brave'],
  [/vlc/i, 'VLC'],
];
export function appLabel(id: string) {
  const hit = APPS.find(([re]) => re.test(id))?.[1];
  if (hit) return hit;
  const base =
    (id.split('!')[0].split('\\').pop() ?? id)
      .replace(/\.exe$/i, '')
      .split('_')[0]
      .split('.')
      .pop() ?? '';
  return base ? base[0].toUpperCase() + base.slice(1) : 'Reproductor';
}

const STATUS: Record<string, NowPlaying['status']> = { playing: 'playing', paused: 'paused', stopped: 'stopped', changing: 'changing', opened: 'paused', closed: 'stopped' };

/** Interpreta un mensaje «S» del script (o del simulador) y lo fusiona con lo que ya había. */
export function applyState(raw: Record<string, unknown>, now = Date.now()) {
  const str = (v: unknown, n = 300) => String(v ?? '').slice(0, n);
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  const appId = str(raw.appId, 300);
  const title = str(raw.title);
  const artist = str(raw.artist);
  const album = str(raw.album);
  const key = `${appId}|${title}|${artist}|${album}`;
  const status = STATUS[str(raw.status, 20).toLowerCase()] ?? 'paused';
  const dur = num(raw.dur);
  const pos = num(raw.pos);
  let at = num(raw.at);
  const sameTrack = np?.key === key;
  // Hay apps que no dan la posición: se estima desde que empezó la canción (se reinicia al cambiar).
  const timeline = dur > 0 && (pos > 0 || at > 0);
  if (!timeline) {
    if (!sameTrack) {
      startedAt = now;
      pausedPos = 0;
    } else if (np && np.status === 'playing' && status !== 'playing') pausedPos = now - startedAt;
    else if (np && np.status !== 'playing' && status === 'playing') startedAt = now - pausedPos;
  }
  if (at > now + 5000 || at < now - 7 * 24 * 3600_000) at = now;
  const art = typeof raw.art === 'string' && /^data:image\/[\w.+-]+;base64,/.test(raw.art) && raw.art.length < 2_200_000 ? raw.art : sameTrack ? (np?.art ?? '') : '';
  const prev = np;
  np = {
    appId,
    app: appLabel(appId),
    title,
    artist,
    album,
    status,
    pos: timeline ? pos : status === 'playing' ? 0 : pausedPos,
    dur,
    at: timeline ? at : status === 'playing' ? startedAt : now,
    timeline,
    canNext: !!raw.canNext,
    canPrev: !!raw.canPrev,
    canSeek: !!raw.canSeek && timeline,
    canToggle: raw.canToggle !== false,
    art,
    key,
  };
  if (!title && !artist) np = null;
  // Solo se avisa a las ventanas si cambia algo que se ve (la posición se calcula sola entre medias).
  if (prev && np && sameView(prev, np, now)) return;
  handlers.onChange(np);
}

function sameView(a: NowPlaying, b: NowPlaying, now: number) {
  const flags = (x: NowPlaying) => [x.key, x.status, x.dur, x.timeline, x.canNext, x.canPrev, x.canSeek, x.canToggle, x.art.length].join('|');
  return flags(a) === flags(b) && Math.abs(positionOf(a, now) - positionOf(b, now)) < 1200;
}

function handleLine(line: string) {
  const i = line.indexOf('|');
  const tag = i < 0 ? line : line.slice(0, i);
  let data: Record<string, unknown> = {};
  try {
    if (i >= 0 && line.length > i + 1) data = JSON.parse(Buffer.from(line.slice(i + 1), 'base64').toString('utf8'));
  } catch {
    return;
  }
  if (tag === 'R') {
    failures = 0;
    state = { ...state, running: true, error: undefined };
    handlers.onStatus();
  } else if (tag === 'S') applyState(data);
  else if (tag === 'N') {
    if (np) {
      np = null;
      handlers.onChange(null);
    }
  } else if (tag === 'A') {
    const cb = acks.get(String(data.id));
    acks.delete(String(data.id));
    if (process.env.KROO_MOCK_LOG) console.log(`[media] orden ${data.id}: ${data.ok ? `ok (${data.via})` : 'no'}`);
    cb?.(!!data.ok);
  } else if (tag === 'E') {
    const msg = String(data.msg ?? '');
    state = {
      ...state,
      error: msg === 'unsupported' ? 'Este Windows no permite leer lo que suena (hace falta Windows 10 de octubre de 2018 o posterior).' : `No se pudo leer lo que suena: ${msg.slice(0, 140)}`,
    };
    handlers.onStatus();
  }
}

// ---------- simulador (pruebas sin Windows: KROO_MEDIA_MOCK=1) ----------

type MockTrack = { title: string; artist: string; album: string; dur: number };
const MOCK_TRACKS: MockTrack[] = [
  { title: 'Luz de Neón', artist: 'Alex Rivera', album: 'Ciudad', dur: 30_000 },
  { title: 'Kilómetros', artist: 'Los Pasos', album: 'Ruta', dur: 214_000 },
  { title: 'Sin Letra (Instrumental)', artist: 'Beat Lab', album: 'Loops', dur: 95_000 },
];
let mock: { i: number; playing: boolean; pos: number; at: number; timer: NodeJS.Timeout | null; art: string } | null = null;
function mockEmit() {
  if (!mock) return;
  const t = MOCK_TRACKS[mock.i];
  const now = Date.now();
  if (mock.playing) {
    mock.pos += now - mock.at;
    if (mock.pos >= t.dur) {
      mock.i = (mock.i + 1) % MOCK_TRACKS.length;
      mock.pos = 0;
    }
  }
  mock.at = now;
  const tr = MOCK_TRACKS[mock.i];
  applyState({
    appId: 'Spotify.exe',
    ...tr,
    status: mock.playing ? 'playing' : 'paused',
    pos: Math.round(mock.pos),
    at: now,
    canNext: true,
    canPrev: true,
    canSeek: true,
    canToggle: true,
    art: mock.art,
  });
}
function startMock() {
  let art = '';
  try {
    const p = process.env.KROO_MEDIA_MOCK_ART;
    if (p) art = `data:image/png;base64,${readFileSync(p).toString('base64')}`;
  } catch {
    /* sin carátula */
  }
  mock = { i: 0, playing: process.env.KROO_MEDIA_MOCK !== 'paused', pos: Number(process.env.KROO_MEDIA_MOCK_POS ?? 0), at: Date.now(), timer: null, art };
  // Como el de verdad: avisa al cambiar y, de vez en cuando, re-sincroniza la posición.
  mock.timer = setInterval(() => {
    if (!mock) return;
    const before = mock.i;
    const t = MOCK_TRACKS[mock.i];
    if (mock.playing && mock.pos + (Date.now() - mock.at) >= t.dur) mockEmit();
    else if (before === mock.i && Date.now() - mock.at > 5000) mockEmit();
  }, 250);
  state = { ...state, supported: true, running: true, error: undefined };
  handlers.onStatus();
  mockEmit();
}
function mockControl(action: MediaAction, value?: number): boolean {
  if (!mock) return false;
  const now = Date.now();
  if (mock.playing) mock.pos += now - mock.at;
  mock.at = now;
  if (action === 'toggle') mock.playing = !mock.playing;
  if (action === 'play') mock.playing = true;
  if (action === 'pause') mock.playing = false;
  if (action === 'next') {
    mock.i = (mock.i + 1) % MOCK_TRACKS.length;
    mock.pos = 0;
  }
  if (action === 'prev') {
    if (mock.pos > 3000) mock.pos = 0;
    else {
      mock.i = (mock.i + MOCK_TRACKS.length - 1) % MOCK_TRACKS.length;
      mock.pos = 0;
    }
  }
  if (action === 'seek') mock.pos = Math.max(0, Math.min(MOCK_TRACKS[mock.i].dur - 500, Number(value ?? 0)));
  console.log(`[media] mock ${action}${action === 'seek' ? ` ${Math.round(Number(value) / 1000)} s` : ''}`);
  setTimeout(mockEmit, 60);
  return true;
}

// ---------- proceso ----------

function launch() {
  if (child || !wanted) return;
  if (process.env.KROO_MEDIA_MOCK) {
    if (!mock) startMock();
    return;
  }
  const exe = process.env.KROO_PWSH || 'powershell.exe';
  const encoded = Buffer.from(buildScript({ pid: process.pid, source }), 'utf16le').toString('base64');
  try {
    child = spawn(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, POWERSHELL_TELEMETRY_OPTOUT: '1' },
    });
  } catch (e) {
    state = { ...state, running: false, error: `No se pudo iniciar PowerShell: ${String(e).slice(0, 120)}` };
    handlers.onStatus();
    return;
  }
  const me = child;
  let buf = '';
  me.stdout?.setEncoding('utf8');
  me.stdout?.on('data', (d: string) => {
    buf += d;
    if (buf.length > 6_000_000) buf = '';
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) handleLine(line);
    }
  });
  let err = '';
  me.stderr?.setEncoding('utf8');
  me.stderr?.on('data', (d: string) => (err = (err + d).slice(-600)));
  me.stdin?.on('error', () => {});
  me.on('error', (e) => {
    state = { ...state, running: false, error: `No se pudo iniciar PowerShell: ${String(e.message).slice(0, 120)}` };
    handlers.onStatus();
  });
  me.on('exit', (code) => {
    if (child === me) child = null;
    for (const cb of acks.values()) cb(false);
    acks.clear();
    state = { ...state, running: false, error: state.error ?? (wanted ? `El lector de música se cerró (${code ?? '?'}). ${err.split('\n').find((l) => l.trim()) ?? ''}`.trim() : undefined) };
    handlers.onStatus();
    if (np) {
      np = null;
      handlers.onChange(null);
    }
    if (wanted && code !== 3) {
      failures++;
      restartTimer = setTimeout(launch, Math.min(5 * 60_000, 3_000 * 2 ** Math.min(failures, 6)));
    }
  });
}

function stop() {
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = null;
  child?.kill();
  child = null;
  if (mock?.timer) clearInterval(mock.timer);
  mock = null;
  if (np) {
    np = null;
    handlers.onChange(null);
  }
  state = { ...state, running: false, error: undefined };
}

// ---------- API ----------

export function initMedia(h: typeof handlers) {
  handlers = h;
}

export function setMediaEnabled(on: boolean, src: 'any' | 'spotify' = source) {
  const supported = process.platform === 'win32' || !!process.env.KROO_PWSH || !!process.env.KROO_MEDIA_MOCK;
  const changed = src !== source;
  source = src;
  state = { ...state, supported };
  const want = on && supported;
  if (want && changed && (child || mock)) stop();
  wanted = want;
  if (wanted) {
    state = { ...state, error: undefined };
    launch();
  } else stop();
  handlers.onStatus();
}

export const mediaStatus = (): MediaStatus => ({ ...state, running: state.running && (!!child || !!mock) });
export const nowPlaying = () => np;

/** Posición actual estimada (ms). */
export function positionOf(x: NowPlaying, now = Date.now()) {
  const p = x.status === 'playing' ? x.pos + (now - x.at) : x.pos;
  return Math.max(0, x.dur ? Math.min(x.dur, p) : p);
}

/** Pausa, siguiente, anterior o saltar a un momento (ms). Devuelve si la app lo aceptó. */
export function control(action: MediaAction, value?: number): Promise<boolean> {
  if (!['toggle', 'play', 'pause', 'next', 'prev', 'seek'].includes(action)) return Promise.resolve(false);
  if (mock) return Promise.resolve(mockControl(action, value));
  if (!child?.stdin?.writable) return Promise.resolve(false);
  const id = String(++seq);
  const ms = action === 'seek' ? Math.max(0, Math.round(Number(value) || 0)) : 0;
  return new Promise((res) => {
    const t = setTimeout(() => {
      acks.delete(id);
      res(false);
    }, 7000);
    acks.set(id, (ok) => {
      clearTimeout(t);
      res(ok);
    });
    child!.stdin!.write(`${id}|${action}${action === 'seek' ? `|${ms}` : ''}\n`);
  });
}

export function stopMedia() {
  wanted = false;
  stop();
}
