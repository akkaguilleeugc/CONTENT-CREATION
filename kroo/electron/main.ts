// KROO — proceso principal de Electron.
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, Notification, screen, session, shell, Tray } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appHooks, cancelChat, runChat, speak, testKey, transcribeAudio, transcribeTimed, type ChatRequest } from './ai';
import { writeCaption, type CaptionInput } from './captions';
import * as studio from './studio';
import * as capture from './capture';
import * as gcal from './gcal';
import * as updater from './updater';
import * as wakelocal from './wakelocal';
import * as replies from './replies';
import { elevenModels, elevenSpeak, elevenSubscription, elevenTest, elevenVoices } from './eleven';
import { getKey, keyStatus, secretStatus, setKey, setSecret } from './key';
import * as kroopy from './kroopy';
import * as notifs from './notifications';
import * as media from './media';
import { findLyrics, type TrackQuery } from './lyrics';
import * as pc from './pc';
import * as backup from './backup';
import { addReminder, cancelReminder, initReminders, listReminders } from './reminders';
import { initForeground, setForegroundWatch } from './foreground';
import * as clips from './clipHistory';
import * as usage from './usage';
import { openApp, openWebsite, systemStatus } from './system';

const APP_ID = 'com.kroo.desktop';
const ROOT = join(__dirname, '..');
const ICON = join(ROOT, 'build', 'icon.png');
const PRELOAD = join(ROOT, 'electron', 'preload.cjs');
const INDEX = join(ROOT, 'dist', 'index.html');

interface MainSettings {
  hotkey: string;
  autostart: boolean;
  keepInTray: boolean;
  /** Mostrar la isla dinámica arriba de la pantalla. */
  island: boolean;
  /** Resumen del día: con voz, solo en la isla, o nada. */
  briefing: 'voz' | 'texto' | 'off';
  /** A partir de qué hora (HH:mm) se da el resumen, una vez al día. */
  briefingTime: string;
  /** Avisos de KROOPY (gym, publicaciones, tareas con aviso): con voz, solo en la isla, o nada. */
  nudges: 'voz' | 'texto' | 'off';
  /** Último día en que se dio el resumen. */
  lastBriefing: string;
  /** Dónde has dejado la isla: pantalla, centro horizontal (0–1) y distancia al borde de arriba. Null = centrada. */
  islandPos: { display: number; cx: number; y: number } | null;
  /** Qué puede hacer KROO en tu PC (Ajustes → Permisos). */
  perms: pc.Perms;
  /** Enseñar en la isla las notificaciones que llegan. */
  notifsIsland: boolean;
  /** Apps cuyas notificaciones no salen en la isla. */
  notifsMuted: string[];
  /** Atajo para guardar lo copiado como idea (con Mayús: una captura de pantalla). Vacío = sin atajo. */
  ideaHotkey: string;
  /** Usar la IA para titular las ideas guardadas con el atajo. */
  ideaAI: boolean;
  /** Revisión semanal del domingo: con voz, solo en la isla, o nada. */
  review: 'voz' | 'texto' | 'off';
  /** A partir de qué hora del domingo (HH:mm). */
  reviewTime: string;
  /** Último domingo en que se avisó. */
  lastReview: string;
  /** Avisar de los eventos de Google Calendar estos minutos antes (0 = no avisar). */
  gcalRemind: number;
  /** Repositorio de GitHub donde se publican las versiones de KROO («usuario/nombre»). */
  updateRepo: string;
  /** Buscar versiones nuevas al arrancar y cada 6 horas. */
  updateAuto: boolean;
  /** Última versión de la que ya se avisó (para no repetir). */
  updateNotified: string;
  /** Carpeta donde exportas tus vídeos (vacía = no vigilar). */
  exportsDir: string;
  /** Avisar en la isla cuando aparece un vídeo exportado nuevo. */
  exportsNotify: boolean;
  /** Enseñar en la isla lo que suena (Spotify u otra app) con sus controles. */
  music: boolean;
  /** De qué apps: cualquiera (Spotify primero) o solo Spotify. */
  musicSource: 'any' | 'spotify';
  /** Buscar la letra sincronizada en lrclib.net (solo se envían título, artista, álbum y duración). */
  lyrics: boolean;
  /** Enseñar la línea de la letra que suena en la píldora de la isla. */
  lyricsIsland: boolean;
  /** Historial del portapapeles (solo en memoria) y su atajo. */
  clipHistory: boolean;
  clipHotkey: string;
  /** Límite de gasto de OpenAI al mes en $ (0 = sin límite), si al llegar se para, y los precios de la estimación. */
  spendLimit: number;
  spendStop: boolean;
  prices: usage.Prices;
  /** Copia de seguridad automática una vez al día (Documentos/KROO/Copias) y el día de la última. */
  backupAuto: boolean;
  lastBackup: string;
}
const defaults: MainSettings = { hotkey: 'Alt+K', autostart: false, keepInTray: true, island: true, briefing: 'voz', briefingTime: '08:30', nudges: 'voz', lastBriefing: '', islandPos: null, perms: { ...pc.DEFAULT_PERMS }, notifsIsland: true, notifsMuted: [], ideaHotkey: 'Alt+I', ideaAI: true, review: 'texto', reviewTime: '19:00', lastReview: '', gcalRemind: 10, updateRepo: 'akkaguilleeugc/CONTENT-CREATION', updateAuto: true, updateNotified: '', exportsDir: '', exportsNotify: true, music: true, musicSource: 'any', lyrics: true, lyricsIsland: true, clipHistory: true, clipHotkey: 'Alt+Shift+V', spendLimit: 0, spendStop: true, prices: { ...usage.DEFAULT_PRICES }, backupAuto: true, lastBackup: '' };
const settingsFile = () => join(app.getPath('userData'), 'main-settings.json');
let settings: MainSettings = { ...defaults };

let win: BrowserWindow | null = null;
let island: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let prompter: BrowserWindow | null = null;
let prompterScript: { title: string; sections: { label: string; text: string }[] } | null = null;

const cleanMoney = (x: unknown) => Math.min(10_000, Math.max(0, Math.round((Number(x) || 0) * 100) / 100));
function cleanPrices(raw: unknown): usage.Prices {
  const p = { ...usage.DEFAULT_PRICES };
  if (raw && typeof raw === 'object') for (const k of Object.keys(p) as (keyof usage.Prices)[]) if (Number.isFinite(Number((raw as Record<string, unknown>)[k]))) p[k] = Math.min(10_000, Math.max(0, Number((raw as Record<string, unknown>)[k])));
  return p;
}

function loadSettings() {
  try {
    if (existsSync(settingsFile())) {
      const raw = JSON.parse(readFileSync(settingsFile(), 'utf8'));
      settings = {
        ...defaults,
        ...raw,
        perms: { ...pc.DEFAULT_PERMS, ...(raw?.perms ?? {}) },
        notifsMuted: Array.isArray(raw?.notifsMuted) ? raw.notifsMuted.map(String).slice(0, 100) : [],
        prices: cleanPrices(raw?.prices),
        spendLimit: cleanMoney(raw?.spendLimit),
      };
    }
  } catch {
    settings = { ...defaults };
  }
}

function saveSettings() {
  try {
    writeFileSync(settingsFile(), JSON.stringify(settings));
  } catch {
    /* sin disco */
  }
}

// ---------- ventanas ----------

let fadeTimer: NodeJS.Timeout | null = null;
/** Fundido de la ventana entera (Windows y macOS); en Linux no hay opacidad de ventana. */
function fade(w: BrowserWindow, from: number, to: number, ms: number, done?: () => void) {
  if (fadeTimer) clearInterval(fadeTimer);
  if (process.platform !== 'win32' && process.platform !== 'darwin') return done?.();
  const start = Date.now();
  w.setOpacity(from);
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (Date.now() - start) / ms);
    const e = 1 - (1 - k) ** 3;
    if (!w.isDestroyed()) w.setOpacity(from + (to - from) * e);
    if (k >= 1) {
      if (fadeTimer) clearInterval(fadeTimer);
      fadeTimer = null;
      done?.();
    }
  }, 16);
}

/** Abre la interfaz completa «desplegándola» desde la isla. */
function revealMain() {
  if (!win) createMain(false);
  const w = win!;
  const go = () => {
    const wasVisible = w.isVisible() && !w.isMinimized();
    if (w.isMinimized()) w.restore();
    if (!wasVisible) w.setOpacity?.(0);
    w.show();
    w.focus();
    w.webContents.send('kroo:main:reveal');
    if (!wasVisible) fade(w, 0, 1, 260);
  };
  if (w.webContents.isLoading()) w.webContents.once('did-finish-load', go);
  else go();
}

/** Recoge la ventana principal hacia la isla. */
function collapseMain() {
  const w = win;
  if (!w || !w.isVisible()) return;
  w.webContents.send('kroo:main:collapse');
  setTimeout(() => {
    fade(w, 1, 0, 140, () => {
      if (w.isDestroyed()) return;
      w.hide();
      w.setOpacity?.(1);
    });
  }, 200);
}

function createMain(show: boolean) {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    title: 'KROO',
    backgroundColor: '#0b0f14',
    autoHideMenuBar: true,
    show: false,
    icon: ICON,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => show && win?.show());
  win.loadFile(INDEX);
  guard(win);
  win.on('close', (e) => {
    if (!quitting && settings.keepInTray) {
      e.preventDefault();
      collapseMain();
    } else if (!quitting) {
      // Sin bandeja: cerrar la ventana principal cierra KROO (también la isla).
      quitting = true;
      setImmediate(() => app.quit());
    }
  });
  win.on('closed', () => {
    win = null;
  });
  // Al volver a KROO, trae lo último de KROOPY.
  win.on('focus', () => void kroopy.sync());
}

// ---------- isla dinámica ----------

const ISLAND_W = 720;
const ISLAND_H = 400;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** En modo notch la isla va pegada al borde de arriba; flotante, puede bajar. Lo dice la isla al arrancar. */
let islandNotch = false;

/** Por defecto, arriba y en el centro de la pantalla principal; o donde la dejaste (si esa pantalla sigue conectada). */
function islandBounds() {
  const pos = settings.islandPos;
  const d = (pos && screen.getAllDisplays().find((x) => x.id === pos.display)) || screen.getPrimaryDisplay();
  const { x, y, width, height } = d.bounds;
  const cx = pos ? clamp(pos.cx, 0, 1) : 0.5;
  return {
    x: clamp(Math.round(x + cx * width - ISLAND_W / 2), x, x + width - ISLAND_W),
    y: y + (islandNotch ? 0 : clamp(Math.round(pos?.y ?? 0), 0, Math.max(0, height - 180))),
    width: ISLAND_W,
    height: ISLAND_H,
  };
}

// Arrastrar la isla: la ventana sigue al ratón y, al soltar, se guarda el sitio (cerca del centro, se centra sola).
let drag: { x: number; y: number } | null = null;
let glide: NodeJS.Timeout | null = null;
function glideIsland(to: { x: number; y: number }) {
  if (!island) return;
  if (glide) clearTimeout(glide);
  const from = island.getBounds();
  const t0 = Date.now();
  const step = () => {
    if (!island) return;
    const k = Math.min(1, (Date.now() - t0) / 260);
    const e = 1 - Math.pow(1 - k, 3);
    island.setBounds({ x: Math.round(from.x + (to.x - from.x) * e), y: Math.round(from.y + (to.y - from.y) * e), width: ISLAND_W, height: ISLAND_H });
    glide = k < 1 ? setTimeout(step, 16) : null;
  };
  step();
}
function dragIsland(phase: 'start' | 'move' | 'end', dx = 0, dy = 0) {
  if (!island) return;
  if (phase === 'start') {
    if (glide) clearTimeout(glide);
    const b = island.getBounds();
    drag = { x: b.x, y: b.y };
    return;
  }
  if (!drag) return;
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
  const x = clamp(Math.round(drag.x + dx), d.x, d.x + d.width - ISLAND_W);
  const y = islandNotch ? d.y : clamp(Math.round(drag.y + dy), d.y, d.y + Math.max(0, d.height - 180));
  if (phase === 'move') {
    island.setBounds({ x, y, width: ISLAND_W, height: ISLAND_H });
    return;
  }
  drag = null;
  const disp = screen.getDisplayNearestPoint({ x: x + ISLAND_W / 2, y: y + 20 });
  const b = disp.bounds;
  let cx = (x + ISLAND_W / 2 - b.x) / b.width;
  let top = y - b.y;
  if (Math.abs(cx - 0.5) * b.width < 36) cx = 0.5; // imán al centro
  if (top < 14) top = 0; // imán al borde de arriba
  settings.islandPos = cx === 0.5 && top === 0 && disp.id === screen.getPrimaryDisplay().id ? null : { display: disp.id, cx, y: top };
  saveSettings();
  const target = islandBounds();
  if (target.x !== x || target.y !== y) glideIsland(target);
}

function centerIsland() {
  settings.islandPos = null;
  saveSettings();
  glideIsland(islandBounds());
}

function createIsland() {
  if (island || !settings.island) return;
  const canIgnore = process.platform === 'win32' || process.platform === 'darwin';
  island = new BrowserWindow({
    ...islandBounds(),
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    // En Windows la isla no roba el foco a la app en la que estás: haces clic y sigues donde estabas.
    focusable: process.platform !== 'win32',
    show: false,
    backgroundColor: '#00000000',
    title: 'KROO',
    icon: ICON,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  island.setAlwaysOnTop(true, 'screen-saver');
  island.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Fuera de la píldora, los clics pasan a las ventanas de debajo.
  if (canIgnore) island.setIgnoreMouseEvents(true, { forward: true });
  island.loadFile(INDEX, { hash: 'island' });
  island.once('ready-to-show', () => {
    island?.showInactive();
    keepIslandOnTop(true);
  });
  guard(island);
  island.on('show', () => keepIslandOnTop(true));
  island.webContents.on('render-process-gone', (_e, d) => reviveIsland(d.reason));
  island.webContents.on('unresponsive', () => reviveIsland('no responde'));
  island.on('closed', () => {
    island = null;
    if (topTimer) clearInterval(topTimer);
    topTimer = null;
  });
  watchIslandOnTop();
}

/** Teleprompter: ventana siempre encima, arriba en el centro (debajo de la cámara y de la isla). */
function openPrompter(raw: unknown): { ok: boolean; error?: string } {
  const r = (raw ?? {}) as { title?: unknown; sections?: unknown };
  const sections = (Array.isArray(r.sections) ? r.sections : [])
    .map((s) => ({ label: String((s as { label?: unknown })?.label ?? '').slice(0, 60), text: String((s as { text?: unknown })?.text ?? '').slice(0, 20_000) }))
    .filter((s) => s.text.trim())
    .slice(0, 30);
  if (!sections.length) return { ok: false, error: 'Ese guion está vacío.' };
  prompterScript = { title: String(r.title ?? 'Guion').slice(0, 200), sections };
  if (prompter && !prompter.isDestroyed()) {
    prompter.webContents.send('kroo:prompter:load', prompterScript);
    prompter.show();
    prompter.focus();
    return { ok: true };
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const w = Math.min(860, area.width - 80);
  const h = Math.min(360, Math.round(area.height * 0.42));
  prompter = new BrowserWindow({
    x: area.x + Math.round((area.width - w) / 2),
    y: area.y + 64,
    width: w,
    height: h,
    minWidth: 460,
    minHeight: 200,
    frame: false,
    backgroundColor: '#07080a',
    alwaysOnTop: true,
    title: 'Teleprompter · KROO',
    icon: ICON,
    show: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  prompter.setAlwaysOnTop(true, 'floating');
  prompter.loadFile(INDEX, { hash: 'prompter' });
  prompter.once('ready-to-show', () => prompter?.show());
  guard(prompter);
  prompter.on('closed', () => {
    prompter = null;
  });
  return { ok: true };
}

// Windows a veces deja la isla debajo de otras ventanas (al pulsar en otra app, al volver de pantalla completa,
// al cambiar de pantalla…). Cada poco se vuelve a poner arriba del todo, sin quitarte el foco.
let topTimer: NodeJS.Timeout | null = null;
let topTicks = 0;
function keepIslandOnTop(hard = false) {
  if (!island || island.isDestroyed() || !island.isVisible() || drag) return;
  if (hard) island.setAlwaysOnTop(false);
  island.setAlwaysOnTop(true, 'screen-saver');
  island.moveTop();
}
function watchIslandOnTop() {
  if (topTimer) clearInterval(topTimer);
  topTimer = setInterval(() => keepIslandOnTop(++topTicks % 6 === 0), 1500);
}

/** Si la isla se queda en blanco (su proceso o el de la tarjeta gráfica se cae), se vuelve a cargar sola. */
function reviveIsland(why: string) {
  if (!island || island.isDestroyed()) return;
  if (process.env.KROO_MOCK_LOG) console.log(`[island] recargando: ${why}`);
  setTimeout(() => {
    if (!island || island.isDestroyed()) return;
    island.reload();
    island.once('ready-to-show', () => island?.showInactive());
    setTimeout(() => {
      if (island && !island.isDestroyed() && settings.island && !island.isVisible()) island.showInactive();
      keepIslandOnTop(true);
    }, 1200);
  }, 400);
}

function destroyIsland() {
  island?.destroy();
  island = null;
}

function placeIsland() {
  island?.setBounds(islandBounds());
  keepIslandOnTop(true);
}

/** Atajo global: si la isla está, ella te escucha; si no, se abre la ventana principal. */
function summon() {
  if (island) {
    if (!island.isVisible()) island.showInactive();
    island.webContents.send('kroo:island:summon');
    return;
  }
  revealMain();
  win?.webContents.send('kroo:island:summon');
}

/** Muestra un aviso en la isla (y lo dice en voz alta si `speak`). Sin isla, solo queda la notificación. */
function islandSay(text: string, opts: { kicker?: string; speak?: boolean; key?: string } = {}) {
  if (!island) return;
  const payload = { text, kicker: opts.kicker ?? 'Recordatorio', speak: opts.speak !== false, key: opts.key };
  const go = () => island?.webContents.send('kroo:island:say', payload);
  if (island.webContents.isLoading()) island.webContents.once('did-finish-load', go);
  else go();
}

// ---------- KROOPY: avisos y resumen del día ----------

const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

function tick() {
  // Avisos de KROOPY (gym, publicaciones, tareas y eventos con aviso).
  if (settings.nudges !== 'off') {
    for (const n of kroopy.dueNudges()) {
      notify(n.title, n.text);
      if (process.env.KROO_MOCK_LOG) console.log(`[nudge] ${n.title}`);
      nudgeQueue.push(n);
    }
    if (!nudgeTimer) pumpNudges();
  }
  // Resumen del día: una vez al día, la primera vez que KROO está encendido desde la hora elegida (hasta 4 h después).
  if (settings.briefing !== 'off') {
    const today = kroopy.dayStr();
    const now = hhmm();
    const [h, m] = (settings.briefingTime || '08:30').split(':').map(Number);
    const late = new Date();
    late.setHours(h + 4, m, 0, 0);
    if (settings.lastBriefing !== today && now >= settings.briefingTime && Date.now() < late.getTime() && !lastBusy) {
      settings.lastBriefing = today;
      saveSettings();
      const target = island ?? win;
      target?.webContents.send('kroo:briefing', { speak: settings.briefing === 'voz' });
    }
  }
  // Google Calendar: se actualiza cada 15 min y avisa antes de cada evento con hora.
  if (gcal.status().configured) {
    const st = gcal.status();
    if (!st.syncing && (!st.lastSync || Date.now() - st.lastSync > 15 * 60_000)) void gcal.sync();
    if (settings.nudges !== 'off' && settings.gcalRemind > 0) {
      for (const e of gcal.startingWithin(settings.gcalRemind)) {
        if (gcalReminded.has(e.id)) continue;
        gcalReminded.add(e.id);
        const mins = Math.max(1, Math.round((e.at - Date.now()) / 60_000));
        const text = `${e.title} a las ${e.startTime}${e.location ? `, en ${e.location}` : ''}.`;
        notify(`En ${mins} min · Calendario`, text);
        if (process.env.KROO_MOCK_LOG) console.log(`[gcal] aviso: ${e.title}`);
        nudgeQueue.push({ title: `📅 En ${mins} min`, text: `En ${mins} minutos: ${text}` });
      }
      if (!nudgeTimer) pumpNudges();
    }
  }
  // Copia de seguridad: una al día, la primera vez que KROO está encendido (y sin estar ocupado).
  if (settings.backupAuto && settings.lastBackup !== kroopy.dayStr() && !lastBusy && !backingUp) void autoBackup();
  // Revisión semanal: el domingo, una vez, la primera vez que KROO está encendido desde la hora elegida (hasta 5 h después).
  if (settings.review !== 'off') {
    const now = new Date();
    const sunday = now.getDay() === 0 || (process.env.KROO_MOCK === '1' && process.env.KROO_MOCK_SUNDAY === '1');
    const today = kroopy.dayStr();
    const [h, m] = (settings.reviewTime || '19:00').split(':').map(Number);
    const late = new Date();
    late.setHours(h + 5, m, 0, 0);
    if (sunday && settings.lastReview !== today && hhmm(now) >= settings.reviewTime && now < late && !lastBusy) {
      settings.lastReview = today;
      saveSettings();
      if (process.env.KROO_MOCK_LOG) console.log('[review] aviso del domingo');
      (island ?? win)?.webContents.send('kroo:review', { speak: settings.review === 'voz' });
    }
  }
}

const gcalReminded = new Set<string>();

let backingUp = false;
async function autoBackup() {
  backingUp = true;
  try {
    const r = await backup.makeBackup(win, 'auto');
    // «Aún no hay datos» también cuenta como hecho: no hay nada que copiar hoy.
    if (r.ok || r.error === 'Aún no hay datos que copiar.') {
      settings.lastBackup = kroopy.dayStr();
      saveSettings();
      broadcast('kroo:backup');
    }
    if (process.env.KROO_MOCK_LOG) console.log(`[backup] auto: ${r.ok ? r.info?.name : r.error}`);
  } finally {
    backingUp = false;
  }
}

// Los avisos que coinciden se enseñan en la isla de uno en uno, para que no se pisen.
const nudgeQueue: { title: string; text: string }[] = [];
let nudgeTimer: NodeJS.Timeout | null = null;
function pumpNudges() {
  const n = nudgeQueue.shift();
  if (!n) {
    nudgeTimer = null;
    return;
  }
  const speak = settings.nudges === 'voz';
  islandSay(n.text, { kicker: n.title.replace(/^\S+\s/, ''), speak });
  nudgeTimer = setTimeout(pumpNudges, speak ? 12_000 : 8_000);
}

// El estado de «KROO» (escucha en segundo plano) lo lleva la isla; aquí solo se refleja en los menús.
let wakeState: 'on' | 'paused' | 'off' | 'none' = 'none';
function wakeMenu(): Electron.MenuItemConstructorOptions[] {
  if (wakeState === 'none') return [];
  const send = (action: string) => island?.webContents.send('kroo:wake:set', action);
  if (wakeState === 'on')
    return [
      { label: 'Pausar «KROO» 1 hora', click: () => send('pause') },
      { label: 'Desactivar «KROO»', click: () => send('off') },
    ];
  return [{ label: wakeState === 'paused' ? 'Reanudar «KROO» ahora' : 'Activar «KROO»', click: () => send('on') }];
}

// Si otra ventana está ocupada (escuchando, hablando, entrenando…) la isla no busca «KROO».
const busyBy = new Map<number, boolean>();
let lastBusy = false;
function updateBusy() {
  const busy = [...busyBy.values()].some(Boolean);
  if (busy === lastBusy) return;
  lastBusy = busy;
  island?.webContents.send('kroo:island:busy', busy);
}

function islandMenu() {
  if (!island) return;
  const menu = Menu.buildFromTemplate([
    { label: 'Abrir KROO', click: revealMain },
    { label: `Hablar con KROO (${settings.hotkey})`, click: summon },
    { label: `Guardar lo copiado como idea${settings.ideaHotkey ? ` (${settings.ideaHotkey})` : ''}`, click: () => void saveIdea(false) },
    { type: 'separator' },
    ...wakeMenu(),
    { label: 'Ajustes de la isla y de «KROO»…', click: () => openSettings('island') },
    ...(settings.islandPos ? [{ label: 'Volver a centrar la isla', click: centerIsland }] : []),
    { label: 'Ocultar la isla', click: () => setIsland(false) },
    { type: 'separator' },
    {
      label: 'Salir de KROO',
      click: () => {
        quitting = true;
        app.quit();
      },
    },
  ]);
  // En Windows la isla no coge el foco; para que el menú se cierre al hacer clic fuera, se lo damos un momento.
  const w = island;
  if (process.platform === 'win32') {
    w.setFocusable(true);
    w.focus();
  }
  menu.popup({
    window: w,
    callback: () => {
      if (process.platform === 'win32' && !w.isDestroyed()) w.setFocusable(false);
    },
  });
}

function openSettings(section: string) {
  revealMain();
  const send = () => win?.webContents.send('kroo:open-settings', section);
  if (win?.webContents.isLoading()) win.webContents.once('did-finish-load', send);
  else send();
}

const PAGES = ['kroo', 'home', 'review', 'pc', 'routines', 'tasks', 'habits', 'workouts', 'content', 'metrics', 'focus', 'notes', 'settings'];
/** Abre la ventana principal en una sección (desde la isla o una notificación). */
function openPage(page: string) {
  if (!PAGES.includes(page.split(':')[0]) || page.length > 40) return;
  revealMain();
  const send = () => win?.webContents.send('kroo:main:go', page);
  if (win?.webContents.isLoading()) win.webContents.once('did-finish-load', send);
  else send();
}

function setIsland(on: boolean) {
  settings.island = on;
  saveSettings();
  if (on) createIsland();
  else destroyIsland();
  rebuildTray();
  broadcast('kroo:main-settings', settings);
}

/** Los enlaces externos se abren en el navegador, nunca dentro de KROO. */
function guard(w: BrowserWindow) {
  const id = w.webContents.id;
  w.webContents.on('destroyed', () => {
    busyBy.delete(id);
    updateBusy();
  });
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) e.preventDefault();
  });
}

function broadcast(channel: string, ...args: unknown[]) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, ...args);
}

// ---------- bandeja, atajo e inicio con Windows ----------

function rebuildTray() {
  tray?.destroy();
  tray = null;
  createTray();
}

function createTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 });
  tray = new Tray(img);
  tray.setToolTip('KROO');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir KROO', click: revealMain },
      { label: `Hablar con KROO (${settings.hotkey})`, click: summon },
      { label: `Guardar lo copiado como idea${settings.ideaHotkey ? ` (${settings.ideaHotkey})` : ''}`, click: () => void saveIdea(false) },
      { label: settings.island ? 'Ocultar la isla' : 'Mostrar la isla', click: () => setIsland(!settings.island) },
      ...wakeMenu(),
      { type: 'separator' },
      {
        label: 'Salir',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on('click', revealMain);
}

const withShift = (h: string) => (/\bShift\b/i.test(h) ? '' : h.replace(/\+([^+]+)$/, '+Shift+$1'));

function tryRegister(accel: string, fn: () => void): { ok: boolean; error?: string } {
  if (!accel) return { ok: true };
  try {
    return globalShortcut.register(accel, fn) ? { ok: true } : { ok: false, error: `Otra app ya usa ${accel}. Elige otro atajo.` };
  } catch {
    return { ok: false, error: 'Ese atajo no es válido.' };
  }
}

let ideaHotkeyResult: { ok: boolean; error?: string } = { ok: true };
let clipHotkeyResult: { ok: boolean; error?: string } = { ok: true };
function applyHotkey(): { ok: boolean; error?: string } {
  globalShortcut.unregisterAll();
  const main = tryRegister(settings.hotkey, summon);
  ideaHotkeyResult = settings.ideaHotkey === settings.hotkey ? { ok: false, error: 'Ese atajo ya es el de hablar con KROO.' } : tryRegister(settings.ideaHotkey, () => void saveIdea(false));
  if (ideaHotkeyResult.ok && settings.ideaHotkey) tryRegister(withShift(settings.ideaHotkey), () => void saveIdea(true));
  // Historial del portapapeles: abre «Tu PC» en el portapapeles, con el buscador listo.
  const taken = [settings.hotkey, settings.ideaHotkey, settings.ideaHotkey ? withShift(settings.ideaHotkey) : ''].map((x) => x.toLowerCase());
  clipHotkeyResult =
    !settings.clipHistory || !settings.clipHotkey
      ? { ok: true }
      : taken.includes(settings.clipHotkey.toLowerCase())
        ? { ok: false, error: 'Ese atajo ya lo usa KROO para otra cosa.' }
        : tryRegister(settings.clipHotkey, () => openPage('pc:clip'));
  return main;
}

/** Atajo de ideas: guarda lo copiado (o la pantalla) en KROOPY y lo enseña en la isla. */
let savingIdea = false;
async function saveIdea(screenToo: boolean, by: 'tú' | 'kroo' = 'tú') {
  if (savingIdea) return { ok: false, error: 'Ya estoy guardando una idea.' };
  savingIdea = true;
  try {
    if (settings.ideaAI && getKey()) islandSay('Guardando tu idea…', { kicker: 'Idea', speak: false, key: 'idea' });
    const r = await capture.captureIdea({ screen: screenToo, by });
    if (r.ok) islandSay(`«${r.title}»`, { kicker: r.where === 'kroopy' ? 'Idea guardada en KROOPY' : 'Idea guardada en Notas', speak: false, key: 'idea' });
    else islandSay(r.error ?? 'No se pudo guardar.', { kicker: 'Idea', speak: false, key: 'idea' });
    if (!island) notify(r.ok ? '💡 Idea guardada' : 'No se guardó la idea', r.ok ? String(r.title) : String(r.error));
    if (process.env.KROO_MOCK_LOG) console.log(`[idea] ${r.ok ? r.where + ' · ' + r.title : 'error · ' + r.error}`);
    return r;
  } finally {
    savingIdea = false;
  }
}

function applyAutostart() {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  app.setLoginItemSettings({ openAtLogin: settings.autostart, args: ['--hidden'] });
}

// ---------- puente con la interfaz ----------

const pending = new Map<string, { resolve: (v: unknown) => void; timer: NodeJS.Timeout }>();
/** Herramientas que tardan (transcribir un vídeo entero): más margen antes de darlas por perdidas. */
const LONG_TOOLS = new Set(['video_subtitles', 'video_caption']);

function askRenderer(wc: Electron.WebContents, name: string, args: unknown): Promise<unknown> {
  return new Promise((resolve) => {
    const callId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const timer = setTimeout(() => {
      pending.delete(callId);
      resolve({ ok: false, error: 'La app no respondió a tiempo.' });
    }, LONG_TOOLS.has(name) ? 8 * 60_000 : 15_000);
    pending.set(callId, { resolve, timer });
    if (wc.isDestroyed()) {
      clearTimeout(timer);
      pending.delete(callId);
      resolve({ ok: false, error: 'La ventana se cerró.' });
      return;
    }
    wc.send('kroo:tool:run', { callId, name, args });
  });
}

function registerIpc() {
  ipcMain.on('kroo:tool:result', (_e, { callId, result }) => {
    const p = pending.get(callId);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(callId);
    p.resolve(result);
  });

  ipcMain.handle('kroo:chat', (e, req: ChatRequest) => runChat(req, e.sender, (name, args) => askRenderer(e.sender, name, args)));
  ipcMain.on('kroo:chat:cancel', (_e, id: string) => cancelChat(id));
  ipcMain.handle('kroo:transcribe', (_e, data: ArrayBuffer, hint?: string) => transcribeAudio(new Uint8Array(data), typeof hint === 'string' ? hint.slice(0, 300) : undefined));
  // «KROO» comprobado en este PC (sin internet): entrenar con tus muestras, comprobar y aprender de los fallos.
  ipcMain.handle('kroo:wakeLocal:status', () => wakelocal.status());
  ipcMain.handle('kroo:wakeLocal:train', (_e, samples: ArrayBuffer[]) => (Array.isArray(samples) ? wakelocal.trainFrom(samples) : { ok: false, error: 'Sin muestras.' }));
  ipcMain.handle('kroo:wakeLocal:verify', async (_e, wav: ArrayBuffer, sens?: string) => {
    try {
      const r = await wakelocal.verify(wav, sens === 'baja' || sens === 'alta' ? sens : 'normal');
      if (process.env.KROO_MOCK_LOG && r.ok) console.log(`[wake-local] puntuación ${r.score} (umbral ${r.threshold}) → ${r.match ? 'sí' : 'no'}`);
      return r;
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });
  ipcMain.handle('kroo:wakeLocal:learn', (_e, kind: string) => {
    const ok = kind === 'pos' || kind === 'neg' ? wakelocal.learn(kind) : false;
    if (process.env.KROO_MOCK_LOG) console.log(`[wake-local] aprende ${kind}: ${ok ? 'sí' : 'no'}`);
    return ok;
  });
  ipcMain.handle('kroo:wakeLocal:clear', () => wakelocal.clear());
  // Voz de KROO: ElevenLabs (si la eliges) → OpenAI → voces de Windows (en la interfaz).
  const toAB = (a: Uint8Array) => a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength);
  ipcMain.handle('kroo:speak', async (_e, text: string, opts: { engine?: string; voice?: string; elevenVoice?: string; elevenModel?: string } | string) => {
    const o = typeof opts === 'string' ? { engine: 'openai', voice: opts } : opts ?? {};
    if (process.env.KROO_MOCK_LOG) console.log(`[mock] speak: ${String(text).slice(0, 80)}`);
    if (process.env.KROO_MOCK === '1' && process.env.KROO_MOCK_TTS) return { audio: toAB(readFileSync(process.env.KROO_MOCK_TTS)), engine: 'openai' };
    if (o.engine === 'windows') return { audio: null, engine: 'windows' };
    let issue: string | undefined;
    if (o.engine === 'elevenlabs') {
      const e = await elevenSpeak(text, o.elevenVoice ?? '', o.elevenModel);
      if (e.audio) return { audio: toAB(e.audio), engine: 'elevenlabs' };
      issue = e.error;
    }
    const r = await speak(text, o.voice ?? 'onyx');
    return { audio: r.audio ? toAB(r.audio) : null, engine: r.audio ? 'openai' : 'windows', error: issue ?? r.error };
  });

  ipcMain.handle('kroo:eleven:status', () => secretStatus('elevenlabs'));
  ipcMain.handle('kroo:eleven:set', (_e, key: string) => {
    setSecret('elevenlabs', key);
    broadcast('kroo:keys');
    return secretStatus('elevenlabs');
  });
  ipcMain.handle('kroo:eleven:test', () => elevenTest());
  ipcMain.handle('kroo:eleven:voices', () => elevenVoices());
  ipcMain.handle('kroo:eleven:models', () => elevenModels());

  ipcMain.handle('kroo:key:status', () => keyStatus());
  ipcMain.handle('kroo:key:set', (_e, key: string) => {
    setKey(key);
    broadcast('kroo:keys');
    return keyStatus();
  });
  ipcMain.handle('kroo:key:test', (_e, model?: string) => testKey(model));

  ipcMain.handle('kroo:system', () => systemStatus());
  // Acciones del PC desde los botones de KROO (con los mismos permisos y confirmaciones que la IA).
  // Pruebas: abrir apps y webs sin abrir nada de verdad.
  const mockOpen = (what: string, name: string) => {
    if (process.env.KROO_MOCK !== '1' || !process.env.KROO_MOCK_OPEN || !name) return null;
    console.log(`[mock] ${what}: ${name}`);
    return { ok: true, opened: what === 'open_web' && !/^https?:/i.test(name) ? `https://${name}` : name };
  };
  ipcMain.handle('kroo:pc:action', async (_e, action: string, arg?: unknown) => {
    const a = arg as Record<string, unknown> | undefined;
    switch (action) {
      case 'media':
        return pc.media(String(arg) as 'play_pause', 'tú');
      case 'volume':
        return pc.volume(String(a?.action) as pc.VolumeAction, Number(a?.level ?? 10), 'tú');
      case 'brightness':
        return pc.brightness(Number(arg), 'tú');
      case 'lock':
        return pc.lock('tú');
      case 'screenshot':
        return pc.screenshot('tú');
      case 'settings':
        return pc.openSettingsPage(String(arg), 'tú');
      case 'apps':
        return pc.runningApps();
      case 'close':
        return pc.closeApp(String(arg), 'tú');
      case 'power':
        return pc.power(String(arg) as pc.PowerAction, 'tú');
      case 'recent':
        return pc.recentFiles({ folder: String(arg ?? 'descargas') as pc.FolderKey }, 'tú');
      case 'open':
        return pc.openFile({ path: String(a?.path ?? ''), reveal: !!a?.reveal }, 'tú');
      case 'search':
        return pc.searchFiles({ query: String(arg ?? '') }, 'tú');
      // Rutinas: abrir apps y webs (queda en «Lo que KROO ha hecho»).
      case 'open_app': {
        const name = String(a?.name ?? '').slice(0, 80);
        const r = mockOpen('open_app', name) ?? (await openApp({ name }));
        return pc.logActivity('Abrir app', name, r, a?.by === 'kroo' ? 'kroo' : 'tú');
      }
      case 'open_web': {
        const url = String(a?.url ?? '').slice(0, 500);
        const r = mockOpen('open_web', url) ?? (await openWebsite({ url }));
        return pc.logActivity('Abrir web', url, r, a?.by === 'kroo' ? 'kroo' : 'tú');
      }
      default:
        return { ok: false, error: 'Acción desconocida.' };
    }
  });
  ipcMain.handle('kroo:activity:list', () => pc.listActivity());
  ipcMain.handle('kroo:activity:clear', () => pc.clearActivity());
  ipcMain.handle('kroo:notifs:suggest', (_e, id: string) => replies.suggestReplies(String(id)));
  ipcMain.handle('kroo:notifs:reply', (_e, id: string, text: string) => replies.replyTo(replies.findNotification(String(id)), String(text ?? '')));
  // La isla no coge el foco (para no quitártelo); mientras escribes una respuesta, sí.
  ipcMain.on('kroo:island:focus', (e, on: boolean) => {
    if (!island || e.sender !== island.webContents) return;
    if (on) {
      island.setFocusable(true);
      island.setIgnoreMouseEvents(false);
      island.focus();
    } else {
      island.blur();
      if (process.platform === 'win32') island.setFocusable(false);
    }
  });
  ipcMain.handle('kroo:prompter:open', (_e, script: unknown) => openPrompter(script));
  ipcMain.handle('kroo:prompter:get', () => prompterScript);
  ipcMain.on('kroo:prompter:close', () => prompter?.close());
  ipcMain.handle('kroo:idea:capture', (_e, screenToo: boolean) => saveIdea(!!screenToo));
  ipcMain.handle('kroo:notifs:list', () => ({ status: notifs.notificationsStatus(), list: notifs.listNotifications(), muted: settings.notifsMuted }));
  ipcMain.handle('kroo:notifs:clear', () => notifs.clearNotifications());
  // Música: lo que suena, sus controles y la letra.
  ipcMain.handle('kroo:music:get', () => ({ np: media.nowPlaying(), status: media.mediaStatus() }));
  ipcMain.handle('kroo:music:control', async (_e, action: media.MediaAction, value?: number) => {
    if (await media.control(action, Number(value) || 0)) return true;
    // Plan B: si el lector de música no está o la app no contesta, las teclas multimedia de siempre.
    const key = ({ toggle: 'play_pause', next: 'next', prev: 'previous' } as const)[action as 'toggle' | 'next' | 'prev'];
    const ok = key ? await pc.mediaKey(key) : false;
    if (process.env.KROO_MOCK_LOG) console.log(`[media] ${action}: ${ok ? 'con la tecla multimedia' : 'no se pudo'}`);
    setTimeout(keepIslandOnTop, 300);
    return ok;
  });
  ipcMain.handle('kroo:music:lyrics', (_e, q: TrackQuery) => (settings.lyrics ? findLyrics(q ?? { title: '', artist: '' }) : { ok: false, error: 'off' }));

  ipcMain.handle('kroo:notifs:open', (_e, appId: string, name: string) => pc.openFromNotification(String(appId), String(name), 'tú'));
  ipcMain.handle('kroo:notifs:mute', (_e, appName: string, mute: boolean) => {
    const n = String(appName).slice(0, 60);
    settings.notifsMuted = mute ? [...new Set([...settings.notifsMuted, n])] : settings.notifsMuted.filter((x) => x !== n);
    saveSettings();
    broadcast('kroo:main-settings', settings);
    broadcast('kroo:notifs:changed');
    return settings.notifsMuted;
  });
  ipcMain.handle('kroo:open-url', (_e, url: string) => openWebsite({ url }));
  ipcMain.handle('kroo:open-app', (_e, name: string) => openApp({ name }));
  // Enfoque: mirar la ventana de delante solo mientras dura la sesión (lo pide la isla).
  ipcMain.on('kroo:fg:watch', (_e, on: unknown) => setForegroundWatch(on === true));
  ipcMain.handle('kroo:reminders', () => listReminders());
  // Avisos que pone la interfaz (p. ej. al empezar cada bloque de «Organízame el día»).
  ipcMain.handle('kroo:reminders:add', (_e, text: unknown, at: unknown) => {
    const t = String(text ?? '').trim().slice(0, 200);
    const when = Number(at);
    if (!t || !Number.isFinite(when)) return { ok: false, error: 'Falta el texto o la hora.' };
    if (when < Date.now() - 60_000 || when > Date.now() + 60 * 86_400_000) return { ok: false, error: 'Esa hora no vale.' };
    const r = addReminder(t, when);
    return { ok: true, id: r.id };
  });
  ipcMain.handle('kroo:reminders:cancel', (_e, id: string) => !!cancelReminder(id));

  // KROOPY: sesión, sincronización, datos y cambios.
  ipcMain.handle('kroo:kroopy:status', () => kroopy.status());
  ipcMain.handle('kroo:kroopy:signin', (_e, email: string, password: string) => kroopy.signIn(String(email ?? ''), String(password ?? '')));
  ipcMain.handle('kroo:kroopy:signout', () => kroopy.signOut());
  ipcMain.handle('kroo:kroopy:sync', async () => {
    await kroopy.sync();
    return kroopy.status();
  });
  ipcMain.handle('kroo:kroopy:snapshot', () => (kroopy.connected() || kroopy.status().expired ? kroopy.snapshot() : null));
  ipcMain.handle('kroo:kroopy:op', (_e, op: string, a: Record<string, any>) => kroopyOp(String(op), a ?? {}));
  ipcMain.handle('kroo:kroopy:open', (_e, path: string) => {
    const p = typeof path === 'string' && /^\/[\w\-/]*$/.test(path) ? path : '/';
    void shell.openExternal(kroopy.KROOPY_SITE + p);
    return true;
  });
  ipcMain.on('kroo:wake:state', (e, state: string) => {
    if (!island || e.sender !== island.webContents) return;
    const next = (['on', 'paused', 'off', 'none'].includes(state) ? state : 'none') as typeof wakeState;
    if (next === wakeState) return;
    wakeState = next;
    rebuildTray();
  });

  ipcMain.handle('kroo:main-settings', () => ({ ...settings, platform: process.platform }));
  ipcMain.handle('kroo:main-settings:set', (_e, patch: Partial<MainSettings>) => {
    const prevHotkey = settings.hotkey;
    const prevIdea = settings.ideaHotkey;
    const prevClip = settings.clipHotkey;
    const prevClipOn = settings.clipHistory;
    const prevPerms = settings.perms;
    const prevLimit = settings.spendLimit;
    settings = { ...settings, ...patch };
    if (patch.prices !== undefined) settings.prices = cleanPrices({ ...settings.prices, ...patch.prices });
    if (patch.spendLimit !== undefined) settings.spendLimit = cleanMoney(patch.spendLimit);
    if (settings.spendLimit !== prevLimit) usage.resetWarnings();
    if (patch.perms) {
      const next = { ...prevPerms };
      for (const k of Object.keys(pc.DEFAULT_PERMS) as pc.PermKey[]) if (typeof patch.perms[k] === 'boolean') next[k] = patch.perms[k];
      settings.perms = next;
      if (next.notifications !== prevPerms.notifications) notifs.setNotificationsEnabled(next.notifications);
    }
    if (patch.notifsMuted) settings.notifsMuted = patch.notifsMuted.map(String).slice(0, 100);
    let hotkey: { ok: boolean; error?: string } = { ok: true };
    if (patch.hotkey !== undefined && patch.hotkey !== prevHotkey) {
      hotkey = applyHotkey();
      if (!hotkey.ok) {
        settings.hotkey = prevHotkey;
        applyHotkey();
      }
      rebuildTray();
    }
    let ideaHotkey: { ok: boolean; error?: string } = { ok: true };
    if (patch.ideaHotkey !== undefined && patch.ideaHotkey !== prevIdea) {
      applyHotkey();
      ideaHotkey = ideaHotkeyResult;
      if (!ideaHotkey.ok) {
        settings.ideaHotkey = prevIdea;
        applyHotkey();
      }
      rebuildTray();
    }
    let clipHotkey: { ok: boolean; error?: string } = { ok: true };
    if ((patch.clipHotkey !== undefined && patch.clipHotkey !== prevClip) || (patch.clipHistory !== undefined && patch.clipHistory !== prevClipOn)) {
      applyHotkey();
      clipHotkey = clipHotkeyResult;
      if (!clipHotkey.ok && patch.clipHotkey !== undefined) {
        settings.clipHotkey = prevClip;
        applyHotkey();
      }
      clips.setClipWatch(settings.clipHistory);
    }
    if (patch.autostart !== undefined) applyAutostart();
    saveSettings();
    if (patch.island !== undefined) setIsland(Boolean(patch.island));
    if (patch.music !== undefined || patch.musicSource !== undefined) media.setMediaEnabled(settings.music, settings.musicSource === 'spotify' ? 'spotify' : 'any');
    broadcast('kroo:main-settings', settings);
    return { settings, hotkey, ideaHotkey, clipHotkey };
  });

  ipcMain.on('kroo:notify', (_e, payload: { title?: string; body?: string; page?: string }) =>
    notify(String(payload?.title ?? 'KROO'), String(payload?.body ?? ''), typeof payload?.page === 'string' ? payload.page : undefined),
  );
  ipcMain.on('kroo:main:go', (_e, page: string) => openPage(String(page)));

  // ---------- gasto del mes ----------
  ipcMain.handle('kroo:usage:get', () => ({ ...usage.usageSummary(), prices: settings.prices, defaults: usage.DEFAULT_PRICES }));
  ipcMain.handle('kroo:usage:eleven', () => elevenSubscription());

  // ---------- copias de seguridad ----------
  ipcMain.handle('kroo:backup:list', () => ({ dir: backup.backupDir(), items: backup.listBackups(), auto: settings.backupAuto, last: settings.lastBackup }));
  ipcMain.handle('kroo:backup:now', async () => {
    const r = await backup.makeBackup(win, 'manual');
    if (r.ok) broadcast('kroo:backup');
    return r;
  });
  ipcMain.handle('kroo:backup:open', async () => {
    mkdirSync(backup.backupDir(), { recursive: true });
    const err = await shell.openPath(backup.backupDir());
    return { ok: !err, error: err || undefined };
  });
  ipcMain.handle('kroo:backup:restore', async (_e, name: string) => {
    const all = [win, island, prompter].filter((w): w is BrowserWindow => !!w && !w.isDestroyed());
    const r = await backup.restoreBackup(String(name), win, all);
    if (process.env.KROO_MOCK_LOG) console.log(`[backup] restaurar ${name}: ${r.ok ? `ok (${r.reminders} recordatorios)` : r.error}`);
    return r;
  });

  // ---------- historial del portapapeles (solo en memoria) ----------
  ipcMain.handle('kroo:clip:list', () => ({ items: clips.clipList(), ...clips.clipStatus(), hotkey: settings.clipHotkey, hotkeyOk: clipHotkeyResult.ok }));
  ipcMain.handle('kroo:clip:copy', (_e, id: string) => clips.copyClip(String(id)));
  ipcMain.handle('kroo:clip:remove', (_e, id: string) => clips.removeClip(String(id)));
  ipcMain.handle('kroo:clip:clear', () => clips.clearClips());

  // ---------- estudio: vídeos exportados, subtítulos y copy ----------
  ipcMain.handle('kroo:studio:list', () => ({ dir: settings.exportsDir, watching: studio.watchingDir() === settings.exportsDir && !!settings.exportsDir, notify: settings.exportsNotify, files: studio.list() }));
  ipcMain.handle('kroo:studio:pick', () => studio.pickVideo(win));
  ipcMain.handle('kroo:studio:folder', async (_e, mode: 'pick' | 'clear') => {
    const dir = mode === 'clear' ? '' : await studio.pickFolder(win);
    if (dir === null) return { ok: false, canceled: true, dir: settings.exportsDir };
    const r = studio.watchFolder(dir, onNewExport);
    if (!r.ok) return { ...r, dir: settings.exportsDir };
    settings.exportsDir = dir;
    saveSettings();
    broadcast('kroo:main-settings', settings);
    return { ok: true, dir };
  });
  ipcMain.handle('kroo:studio:forget', (_e, id: string) => studio.forget(String(id)));
  ipcMain.handle('kroo:studio:save-srt', (_e, id: string, srt: string) => studio.saveSrt(String(id), String(srt ?? '')));
  ipcMain.handle('kroo:studio:reveal', (_e, id: string, srt?: boolean) => {
    const f = studio.list().find((x) => x.id === id);
    const path = f ? (srt && f.srt ? f.srt : f.path) : null;
    if (path) shell.showItemInFolder(path);
    return { ok: !!path };
  });
  ipcMain.handle('kroo:studio:transcribe', (_e, wav: Uint8Array, lang: string, prompt: string) => {
    if (!(wav instanceof Uint8Array) || wav.byteLength > 26 * 1024 * 1024) return { ok: false, words: [], segments: [], text: '', error: 'El trozo de audio es demasiado grande.' };
    return transcribeTimed(wav, typeof lang === 'string' ? lang.slice(0, 5) : 'es', typeof prompt === 'string' ? prompt : '');
  });
  ipcMain.handle('kroo:studio:caption', (_e, a: CaptionInput) => writeCaption({ title: String(a?.title ?? ''), projectId: a?.projectId ? String(a.projectId) : undefined, transcript: a?.transcript ? String(a.transcript) : undefined, notes: a?.notes ? String(a.notes) : undefined }));

  // Google Calendar (dirección iCal secreta, cifrada; solo lectura).
  // Actualizaciones (GitHub Releases, con huella SHA-256)
  ipcMain.handle('kroo:update:status', () => updater.status());
  ipcMain.handle('kroo:update:check', () => updater.check());
  ipcMain.handle('kroo:update:download', () => updater.download());
  ipcMain.handle('kroo:update:cancel', () => updater.cancel());
  ipcMain.handle('kroo:update:install', () =>
    updater.install(() => {
      quitting = true;
      app.quit();
    }),
  );
  ipcMain.handle('kroo:update:repo', (_e, repo: string) => {
    try {
      settings.updateRepo = updater.setRepo(String(repo ?? ''));
      saveSettings();
      return { ok: true, status: updater.status() };
    } catch (e) {
      return { ok: false, error: (e as Error).message, status: updater.status() };
    }
  });
  ipcMain.handle('kroo:update:token', (_e, token: string) => {
    try {
      updater.setToken(String(token ?? ''));
      return { ok: true, status: updater.status() };
    } catch (e) {
      return { ok: false, error: (e as Error).message, status: updater.status() };
    }
  });

  ipcMain.handle('kroo:gcal:status', () => gcal.status());
  ipcMain.handle('kroo:gcal:connect', (_e, url: string) => gcal.connect(String(url ?? '')));
  ipcMain.handle('kroo:gcal:disconnect', () => gcal.disconnect());
  ipcMain.handle('kroo:gcal:sync', () => gcal.sync());
  ipcMain.handle('kroo:gcal:events', (_e, from: string, to: string) => gcal.between(String(from), String(to)));
  ipcMain.handle('kroo:gcal:add', async (_e, p: { title: string; date: string; startTime?: string; endTime?: string; details?: string; location?: string }) => {
    const url = gcal.templateUrl(p ?? ({} as never));
    if (!url) return { ok: false, error: 'Falta el título o la fecha del evento.' };
    await shell.openExternal(url);
    return { ok: true };
  });
  ipcMain.on('kroo:summon', summon);
  ipcMain.on('kroo:status', (e, status: string) => {
    if (island && e.sender === island.webContents) return;
    busyBy.set(e.sender.id, !['idle', 'error'].includes(String(status)));
    updateBusy();
  });
  ipcMain.on('kroo:island:hover', (e, over: boolean) => {
    if (!island || e.sender !== island.webContents) return;
    if (process.platform === 'win32' || process.platform === 'darwin') island.setIgnoreMouseEvents(!over, { forward: true });
  });
  ipcMain.on('kroo:island:open', revealMain);
  ipcMain.on('kroo:island:drag', (e, m: { phase?: string; dx?: number; dy?: number }) => {
    if (!island || e.sender !== island.webContents) return;
    const phase = m?.phase === 'start' || m?.phase === 'move' || m?.phase === 'end' ? m.phase : null;
    if (phase) dragIsland(phase, Number(m.dx) || 0, Number(m.dy) || 0);
  });
  ipcMain.on('kroo:island:layout', (e, notch: boolean) => {
    if (!island || e.sender !== island.webContents) return;
    if (islandNotch === !!notch) return;
    islandNotch = !!notch;
    placeIsland();
  });
  ipcMain.on('kroo:island:center', centerIsland);
  ipcMain.on('kroo:island:menu', islandMenu);
  ipcMain.on('kroo:main:collapse', collapseMain);
}

/** Cambios en KROOPY pedidos desde la interfaz (los mismos que puede hacer el cerebro). */
function kroopyOp(op: string, a: Record<string, any>): { ok: boolean; error?: string; id?: string; result?: unknown } {
  if (!kroopy.connected()) return { ok: false, error: 'No has iniciado sesión en KROOPY.' };
  try {
    let r: { id: string } | null | boolean = null;
    switch (op) {
      case 'analytics.import':
        return { ok: true, result: kroopy.importAnalytics(a.rows) };
      case 'task.add':
        r = kroopy.addTask(a as kroopy.TaskInput);
        break;
      case 'task.done':
        r = kroopy.setTaskDone(String(a.id), !!a.done);
        break;
      case 'task.update':
        r = kroopy.updateTask(String(a.id), a.patch ?? {});
        break;
      case 'task.remove':
        r = kroopy.removeTask(String(a.id));
        break;
      case 'habit.set':
        r = kroopy.setHabit(String(a.id), String(a.date ?? kroopy.dayStr()), !!a.done);
        break;
      case 'habit.add':
        r = kroopy.addHabit(a as kroopy.HabitInput);
        break;
      case 'habit.update':
        r = kroopy.updateHabit(String(a.id), a.patch ?? {});
        break;
      case 'idea.add':
        r = kroopy.addIdea(a as kroopy.IdeaInput);
        break;
      case 'idea.update':
        r = kroopy.updateIdea(String(a.id), a.patch ?? {});
        break;
      case 'idea.convert':
        r = kroopy.convertIdea(String(a.id));
        break;
      case 'project.stage':
        r = kroopy.setStage(String(a.id), a.stage);
        break;
      case 'project.update':
        r = kroopy.updateProject(String(a.id), a.patch ?? {});
        break;
      case 'event.add':
        r = kroopy.addEvent(a as kroopy.EventInput);
        break;
      case 'time.log':
        r = kroopy.logTime(a as { minutes: number });
        break;
      case 'workout.put':
        r = kroopy.putWorkout(a.workout ?? {});
        break;
      case 'workout.remove':
        r = kroopy.removeWorkout(String(a.id));
        break;
      case 'body.set':
        r = kroopy.setBody(String(a.metric), Number(a.value), String(a.date ?? kroopy.dayStr()));
        break;
      case 'gym.import':
        return { ok: true, result: kroopy.importGym({ workouts: a.workouts, bodyLogs: a.bodyLogs }) };
      default:
        return { ok: false, error: `Operación desconocida: ${op}` };
    }
    if (!r) return { ok: false, error: 'No lo encuentro en KROOPY.' };
    return { ok: true, id: typeof r === 'object' ? r.id : undefined };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function notify(title: string, body: string, page?: string) {
  if (Notification.isSupported()) {
    const n = new Notification({ title, body, icon: ICON });
    n.on('click', () => (page ? openPage(page) : revealMain()));
    n.show();
  }
  if (win && !win.isFocused()) win.flashFrame(true);
}

// ---------- arranque ----------

studio.registerScheme();

/** Vídeo nuevo en la carpeta de exportados: aviso en la isla (o notificación de Windows si no hay isla). */
function onNewExport(f: studio.ExportFile) {
  if (process.env.KROO_MOCK_LOG) console.log(`[studio] exportado: ${f.name}`);
  broadcast('kroo:studio:new', f, settings.exportsNotify && settings.island);
  if (!settings.exportsNotify) return;
  if (island && !island.isDestroyed() && settings.island) return; // la isla enseña su tarjeta
  notify('Vídeo exportado', `${f.name}: ¿preparo el copy y los subtítulos?`, 'content:export');
}
const watchExports = () => studio.watchFolder(settings.exportsDir, onNewExport);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', revealMain);

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID);
    Menu.setApplicationMenu(null);
    loadSettings();
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'notifications', 'clipboard-sanitized-write'].includes(permission)));
    studio.handleScheme();
    registerIpc();
    if (settings.exportsDir) watchExports();
    createMain(!process.argv.includes('--hidden'));
    createIsland();
    createTray();
    applyHotkey();
    for (const ev of ['display-added', 'display-removed', 'display-metrics-changed'] as const) screen.on(ev as 'display-added', placeIsland);
    // Si se cae el proceso de la tarjeta gráfica, las ventanas transparentes (la isla) pueden quedarse en blanco.
    app.on('child-process-gone', (_e, d) => {
      if (d.type === 'GPU') reviveIsland(`gpu ${d.reason}`);
    });
    initReminders((r) => {
      notify('⏰ Recordatorio de KROO', r.text);
      broadcast('kroo:reminder', r);
      islandSay(`Te recuerdo: ${r.text}`);
    });
    wakelocal.init((st) => broadcast('kroo:wakeLocal:changed', st));
    kroopy.initKroopy(() => broadcast('kroo:kroopy:changed'));
    gcal.setOnChange(() => broadcast('kroo:gcal:changed'));
    if (gcal.status().configured) void gcal.sync();
    updater.init(settings.updateRepo, (s) => {
      broadcast('kroo:update:changed', s);
      if (s.state === 'available' && s.latest && settings.updateNotified !== s.latest) {
        settings.updateNotified = s.latest;
        saveSettings();
        notify(`KROO ${s.latest} está disponible`, 'Instálala desde Ajustes → Actualizaciones. Tus datos se quedan como están.', 'settings');
        if (process.env.KROO_MOCK_LOG) console.log(`[update] aviso: ${s.latest}`);
      }
    });
    // Sin servidor de pruebas, en modo de prueba no se consulta GitHub.
    if (settings.updateAuto && (process.env.KROO_MOCK !== '1' || process.env.KROO_UPDATE_API)) {
      setTimeout(() => void updater.check(), process.env.KROO_MOCK === '1' ? 2500 : 25_000);
      setInterval(() => settings.updateAuto && void updater.check(), 6 * 3600_000);
    }
    pc.initPc({
      perms: () => settings.perms,
      window: () => win,
      hideIsland: (hide) => (hide ? island?.hide() : island?.showInactive()),
      onActivity: () => broadcast('kroo:activity:changed'),
    });
    notifs.initNotifications({
      onChange: () => broadcast('kroo:notifs:changed'),
      onNew: (list) => {
        if (!settings.notifsIsland || !island) return;
        const show = list.filter((n) => !settings.notifsMuted.includes(n.app));
        if (show.length) island.webContents.send('kroo:notifs:new', show);
      },
    });
    notifs.setNotificationsEnabled(settings.perms.notifications);
    initForeground((fg) => broadcast('kroo:fg', fg));
    clips.initClipHistory({ enabled: settings.clipHistory !== false, onChange: () => broadcast('kroo:clip') });
    usage.initUsage({
      prices: () => settings.prices,
      limit: () => settings.spendLimit,
      stop: () => settings.spendStop,
      onAlert: (level, est, limit) => {
        const $ = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
        const text =
          level === 100
            ? settings.spendStop
              ? `Has llegado a tu límite de ${$(limit)} de OpenAI. Hasta el día 1 KROO no lo usa y habla con la voz de Windows.`
              : `Has llegado a tu límite de ${$(limit)} de OpenAI este mes (llevas unos ${$(est)}).`
            : `Llevas unos ${$(est)} de OpenAI este mes: el 80 % de tu límite de ${$(limit)}.`;
        if (process.env.KROO_MOCK_LOG) console.log(`[usage] aviso ${level}: ${text}`);
        islandSay(text, { kicker: 'Gasto del mes', speak: false, key: `spend-${level}` });
        if (!island) notify('Gasto del mes', text, 'settings');
        broadcast('kroo:usage');
      },
    });
    media.initMedia({
      onChange: (np) => {
        broadcast('kroo:music:state', np);
        // Al empezar o cambiar la música (a menudo justo después de tocar Spotify), la isla vuelve arriba.
        keepIslandOnTop(true);
      },
      onStatus: () => broadcast('kroo:music:status', media.mediaStatus()),
    });
    media.setMediaEnabled(settings.music, settings.musicSource === 'spotify' ? 'spotify' : 'any');
    // KROO controla la música con la API de Windows (a la app que se ve en la isla); si no, con las teclas multimedia.
    pc.setMediaBridge(async (action) => {
      if (!media.mediaStatus().running || !media.nowPlaying()) return false;
      return media.control(({ play_pause: 'toggle', next: 'next', previous: 'prev', stop: 'pause' } as const)[action]);
    });
    capture.initCapture({
      addNote: (title, body) => (win && !win.isDestroyed() ? win : island)?.webContents.send('kroo:note:add', { title, body }),
      useAI: () => settings.ideaAI,
    });
    appHooks.saveIdea = (screenToo) => saveIdea(screenToo, 'kroo');
    appHooks.prompter = async (o) => {
      if (o.project) {
        const p = kroopy.findProject(o.project);
        if (!p) return { ok: false, error: `No encuentro el proyecto «${o.project}» en KROOPY.` };
        const s = (p.script ?? {}) as Record<string, string>;
        const LABELS: [string, string][] = [['hook', 'Hook'], ['intro', 'Intro'], ['body', 'Cuerpo'], ['keyPoints', 'Puntos clave'], ['cta', 'Llamada a la acción'], ['closing', 'Cierre']];
        const sections = LABELS.filter(([k]) => s[k]?.trim()).map(([k, label]) => ({ label, text: s[k] }));
        if (!sections.length) return { ok: false, error: `«${p.title}» aún no tiene guion. Puedo escribírtelo si quieres.` };
        return { ...openPrompter({ title: p.title, sections }), title: p.title };
      }
      if (o.text?.trim()) return openPrompter({ title: o.title || 'Guion', sections: [{ label: '', text: o.text }] });
      return { ok: false, error: 'Dime qué guion quieres en el teleprompter.' };
    };
    appHooks.reply = (o) => {
      const n = replies.findLatest(o.app, o.from);
      if (!n && (o.app || o.from)) return Promise.resolve({ ok: false, error: `No veo ninguna notificación reciente${o.from ? ` de ${o.from}` : ''}${o.app ? ` en ${o.app}` : ''}.` });
      return replies.replyTo(n, o.text, 'kroo');
    };
    setInterval(tick, Number(process.env.KROO_TICK_MS) || 30_000);
    setTimeout(tick, 8_000);
  });

  app.on('before-quit', () => {
    setForegroundWatch(false);
    quitting = true;
    kroopy.flush();
    usage.flushUsage();
    notifs.stopNotifications();
    media.stopMedia();
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !settings.keepInTray) app.quit();
  });
  app.on('activate', revealMain);
}
