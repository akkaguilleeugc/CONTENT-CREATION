// KROO — proceso principal de Electron.
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, Notification, screen, session, shell, Tray } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cancelChat, runChat, speak, testKey, transcribeAudio, type ChatRequest } from './ai';
import { elevenModels, elevenSpeak, elevenTest, elevenVoices } from './eleven';
import { keyStatus, secretStatus, setKey, setSecret } from './key';
import * as kroopy from './kroopy';
import { cancelReminder, initReminders, listReminders } from './reminders';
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
}
const defaults: MainSettings = { hotkey: 'Alt+K', autostart: false, keepInTray: true, island: true, briefing: 'voz', briefingTime: '08:30', nudges: 'voz', lastBriefing: '' };
const settingsFile = () => join(app.getPath('userData'), 'main-settings.json');
let settings: MainSettings = { ...defaults };

let win: BrowserWindow | null = null;
let island: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;

function loadSettings() {
  try {
    if (existsSync(settingsFile())) settings = { ...defaults, ...JSON.parse(readFileSync(settingsFile(), 'utf8')) };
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

/** Arriba y en el centro de la pantalla principal (sobre la barra de título de lo que tengas abierto). */
function islandBounds() {
  const { x, y, width } = screen.getPrimaryDisplay().bounds;
  return { x: Math.round(x + (width - ISLAND_W) / 2), y, width: ISLAND_W, height: ISLAND_H };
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
  island.once('ready-to-show', () => island?.showInactive());
  guard(island);
  island.on('closed', () => {
    island = null;
  });
}

function destroyIsland() {
  island?.destroy();
  island = null;
}

function placeIsland() {
  island?.setBounds(islandBounds());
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
function islandSay(text: string, opts: { kicker?: string; speak?: boolean } = {}) {
  if (!island) return;
  const payload = { text, kicker: opts.kicker ?? 'Recordatorio', speak: opts.speak !== false };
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
      islandSay(n.text, { kicker: n.title.replace(/^\S+\s/, ''), speak: settings.nudges === 'voz' });
    }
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
    { type: 'separator' },
    ...wakeMenu(),
    { label: 'Ajustes de la isla y de «KROO»…', click: () => openSettings('island') },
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

function applyHotkey(): { ok: boolean; error?: string } {
  globalShortcut.unregisterAll();
  if (!settings.hotkey) return { ok: true };
  try {
    const ok = globalShortcut.register(settings.hotkey, summon);
    return ok ? { ok: true } : { ok: false, error: `Otra app ya usa ${settings.hotkey}. Elige otro atajo.` };
  } catch {
    return { ok: false, error: 'Ese atajo no es válido.' };
  }
}

function applyAutostart() {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  app.setLoginItemSettings({ openAtLogin: settings.autostart, args: ['--hidden'] });
}

// ---------- puente con la interfaz ----------

const pending = new Map<string, { resolve: (v: unknown) => void; timer: NodeJS.Timeout }>();

function askRenderer(wc: Electron.WebContents, name: string, args: unknown): Promise<unknown> {
  return new Promise((resolve) => {
    const callId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const timer = setTimeout(() => {
      pending.delete(callId);
      resolve({ ok: false, error: 'La app no respondió a tiempo.' });
    }, 15_000);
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
  // Voz de KROO: ElevenLabs (si la eliges) → OpenAI → voces de Windows (en la interfaz).
  const toAB = (a: Uint8Array) => a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength);
  ipcMain.handle('kroo:speak', async (_e, text: string, opts: { engine?: string; voice?: string; elevenVoice?: string; elevenModel?: string } | string) => {
    const o = typeof opts === 'string' ? { engine: 'openai', voice: opts } : opts ?? {};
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
  ipcMain.handle('kroo:open-url', (_e, url: string) => openWebsite({ url }));
  ipcMain.handle('kroo:open-app', (_e, name: string) => openApp({ name }));
  ipcMain.handle('kroo:reminders', () => listReminders());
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
    settings = { ...settings, ...patch };
    let hotkey: { ok: boolean; error?: string } = { ok: true };
    if (patch.hotkey !== undefined && patch.hotkey !== prevHotkey) {
      hotkey = applyHotkey();
      if (!hotkey.ok) {
        settings.hotkey = prevHotkey;
        applyHotkey();
      }
      rebuildTray();
    }
    if (patch.autostart !== undefined) applyAutostart();
    saveSettings();
    if (patch.island !== undefined) setIsland(Boolean(patch.island));
    return { settings, hotkey };
  });

  ipcMain.on('kroo:notify', (_e, payload: { title?: string; body?: string }) => notify(String(payload?.title ?? 'KROO'), String(payload?.body ?? '')));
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
  ipcMain.on('kroo:island:menu', islandMenu);
  ipcMain.on('kroo:main:collapse', collapseMain);
}

/** Cambios en KROOPY pedidos desde la interfaz (los mismos que puede hacer el cerebro). */
function kroopyOp(op: string, a: Record<string, any>): { ok: boolean; error?: string; id?: string } {
  if (!kroopy.connected()) return { ok: false, error: 'No has iniciado sesión en KROOPY.' };
  try {
    let r: { id: string } | null | boolean = null;
    switch (op) {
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
      default:
        return { ok: false, error: `Operación desconocida: ${op}` };
    }
    if (!r) return { ok: false, error: 'No lo encuentro en KROOPY.' };
    return { ok: true, id: typeof r === 'object' ? r.id : undefined };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function notify(title: string, body: string) {
  if (Notification.isSupported()) {
    const n = new Notification({ title, body, icon: ICON });
    n.on('click', revealMain);
    n.show();
  }
  if (win && !win.isFocused()) win.flashFrame(true);
}

// ---------- arranque ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', revealMain);

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID);
    Menu.setApplicationMenu(null);
    loadSettings();
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(['media', 'notifications', 'clipboard-sanitized-write'].includes(permission)));
    registerIpc();
    createMain(!process.argv.includes('--hidden'));
    createIsland();
    createTray();
    applyHotkey();
    for (const ev of ['display-added', 'display-removed', 'display-metrics-changed'] as const) screen.on(ev as 'display-added', placeIsland);
    initReminders((r) => {
      notify('⏰ Recordatorio de KROO', r.text);
      broadcast('kroo:reminder', r);
      islandSay(`Te recuerdo: ${r.text}`);
    });
    kroopy.initKroopy(() => broadcast('kroo:kroopy:changed'));
    setInterval(tick, Number(process.env.KROO_TICK_MS) || 30_000);
    setTimeout(tick, 8_000);
  });

  app.on('before-quit', () => {
    quitting = true;
    kroopy.flush();
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !settings.keepInTray) app.quit();
  });
  app.on('activate', revealMain);
}
