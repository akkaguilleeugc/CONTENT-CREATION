// Puente mínimo y seguro entre la interfaz de KROO y Electron.
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel, cb) => {
  const fn = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('kroo', {
  platform: process.platform,
  notify: (title, body) => ipcRenderer.send('kroo:notify', { title, body }),

  key: {
    status: () => ipcRenderer.invoke('kroo:key:status'),
    set: (key) => ipcRenderer.invoke('kroo:key:set', key),
    test: (model) => ipcRenderer.invoke('kroo:key:test', model),
  },

  chat: (req) => ipcRenderer.invoke('kroo:chat', req),
  cancelChat: (id) => ipcRenderer.send('kroo:chat:cancel', id),
  onChatEvent: (cb) => on('kroo:chat:event', cb),
  onToolRequest: (handler) =>
    on('kroo:tool:run', async (req) => {
      let result;
      try {
        result = await handler(req.name, req.args);
      } catch (e) {
        result = { ok: false, error: String((e && e.message) || e) };
      }
      ipcRenderer.send('kroo:tool:result', { callId: req.callId, result });
    }),

  transcribe: (data, hint) => ipcRenderer.invoke('kroo:transcribe', data, hint),
  speak: (text, opts) => ipcRenderer.invoke('kroo:speak', text, opts),
  eleven: {
    status: () => ipcRenderer.invoke('kroo:eleven:status'),
    set: (key) => ipcRenderer.invoke('kroo:eleven:set', key),
    test: () => ipcRenderer.invoke('kroo:eleven:test'),
    voices: () => ipcRenderer.invoke('kroo:eleven:voices'),
    models: () => ipcRenderer.invoke('kroo:eleven:models'),
  },

  system: () => ipcRenderer.invoke('kroo:system'),
  openUrl: (url) => ipcRenderer.invoke('kroo:open-url', url),
  openApp: (name) => ipcRenderer.invoke('kroo:open-app', name),
  reminders: () => ipcRenderer.invoke('kroo:reminders'),
  cancelReminder: (id) => ipcRenderer.invoke('kroo:reminders:cancel', id),
  onReminder: (cb) => on('kroo:reminder', cb),

  mainSettings: () => ipcRenderer.invoke('kroo:main-settings'),
  setMainSettings: (patch) => ipcRenderer.invoke('kroo:main-settings:set', patch),
  onMainSettings: (cb) => on('kroo:main-settings', cb),

  summon: () => ipcRenderer.send('kroo:summon'),
  reportStatus: (status) => ipcRenderer.send('kroo:status', String(status)),
  onKeysChanged: (cb) => on('kroo:keys', cb),
  onOpenSettings: (cb) => on('kroo:open-settings', cb),

  kroopy: {
    status: () => ipcRenderer.invoke('kroo:kroopy:status'),
    signIn: (email, password) => ipcRenderer.invoke('kroo:kroopy:signin', email, password),
    signOut: () => ipcRenderer.invoke('kroo:kroopy:signout'),
    sync: () => ipcRenderer.invoke('kroo:kroopy:sync'),
    snapshot: () => ipcRenderer.invoke('kroo:kroopy:snapshot'),
    op: (name, args) => ipcRenderer.invoke('kroo:kroopy:op', name, args),
    open: (path) => ipcRenderer.invoke('kroo:kroopy:open', path),
    onChange: (cb) => on('kroo:kroopy:changed', cb),
  },
  onBriefing: (cb) => on('kroo:briefing', cb),
  pc: {
    action: (name, arg) => ipcRenderer.invoke('kroo:pc:action', String(name), arg),
    activity: () => ipcRenderer.invoke('kroo:activity:list'),
    clearActivity: () => ipcRenderer.invoke('kroo:activity:clear'),
    onActivity: (cb) => on('kroo:activity:changed', cb),
  },
  notifs: {
    list: () => ipcRenderer.invoke('kroo:notifs:list'),
    clear: () => ipcRenderer.invoke('kroo:notifs:clear'),
    open: (appId, name) => ipcRenderer.invoke('kroo:notifs:open', String(appId), String(name)),
    mute: (app, mute) => ipcRenderer.invoke('kroo:notifs:mute', String(app), !!mute),
    onChange: (cb) => on('kroo:notifs:changed', cb),
    onNew: (cb) => on('kroo:notifs:new', cb),
  },
  wake: {
    report: (state) => ipcRenderer.send('kroo:wake:state', String(state)),
    onSet: (cb) => on('kroo:wake:set', cb),
  },

  island: {
    hover: (over) => ipcRenderer.send('kroo:island:hover', !!over),
    open: () => ipcRenderer.send('kroo:island:open'),
    menu: () => ipcRenderer.send('kroo:island:menu'),
    drag: (phase, dx, dy) => ipcRenderer.send('kroo:island:drag', { phase, dx, dy }),
    layout: (notch) => ipcRenderer.send('kroo:island:layout', !!notch),
    center: () => ipcRenderer.send('kroo:island:center'),
    onSummon: (cb) => on('kroo:island:summon', cb),
    onSay: (cb) => on('kroo:island:say', cb),
    onBusy: (cb) => on('kroo:island:busy', cb),
  },
  main: {
    collapse: () => ipcRenderer.send('kroo:main:collapse'),
    onReveal: (cb) => on('kroo:main:reveal', cb),
    onCollapse: (cb) => on('kroo:main:collapse', cb),
  },
});
