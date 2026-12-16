// Puente mínimo y seguro entre la interfaz de KROO y Electron.
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel, cb) => {
  const fn = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('kroo', {
  platform: process.platform,
  notify: (title, body, page) => ipcRenderer.send('kroo:notify', { title, body, page }),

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
  addReminder: (text, at) => ipcRenderer.invoke('kroo:reminders:add', text, at),
  /** Enfoque: la ventana de delante (solo mientras lo pides). */
  clip: {
    list: () => ipcRenderer.invoke('kroo:clip:list'),
    copy: (id) => ipcRenderer.invoke('kroo:clip:copy', String(id)),
    remove: (id) => ipcRenderer.invoke('kroo:clip:remove', String(id)),
    clear: () => ipcRenderer.invoke('kroo:clip:clear'),
    onChange: (cb) => {
      const h = () => cb();
      ipcRenderer.on('kroo:clip', h);
      return () => ipcRenderer.removeListener('kroo:clip', h);
    },
  },
  usage: {
    get: () => ipcRenderer.invoke('kroo:usage:get'),
    eleven: () => ipcRenderer.invoke('kroo:usage:eleven'),
    onChange: (cb) => {
      const h = () => cb();
      ipcRenderer.on('kroo:usage', h);
      return () => ipcRenderer.removeListener('kroo:usage', h);
    },
  },
  backup: {
    list: () => ipcRenderer.invoke('kroo:backup:list'),
    now: () => ipcRenderer.invoke('kroo:backup:now'),
    open: () => ipcRenderer.invoke('kroo:backup:open'),
    restore: (name) => ipcRenderer.invoke('kroo:backup:restore', String(name)),
    onChange: (cb) => {
      const h = () => cb();
      ipcRenderer.on('kroo:backup', h);
      return () => ipcRenderer.removeListener('kroo:backup', h);
    },
  },
  fg: {
    watch: (on) => ipcRenderer.send('kroo:fg:watch', !!on),
    onChange: (cb) => {
      const h = (_e, fg) => cb(fg);
      ipcRenderer.on('kroo:fg', h);
      return () => ipcRenderer.removeListener('kroo:fg', h);
    },
  },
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
  gcal: {
    status: () => ipcRenderer.invoke('kroo:gcal:status'),
    connect: (url) => ipcRenderer.invoke('kroo:gcal:connect', String(url ?? '')),
    disconnect: () => ipcRenderer.invoke('kroo:gcal:disconnect'),
    sync: () => ipcRenderer.invoke('kroo:gcal:sync'),
    events: (from, to) => ipcRenderer.invoke('kroo:gcal:events', String(from), String(to)),
    add: (ev) => ipcRenderer.invoke('kroo:gcal:add', ev),
    onChange: (cb) => on('kroo:gcal:changed', cb),
  },
  update: {
    status: () => ipcRenderer.invoke('kroo:update:status'),
    check: () => ipcRenderer.invoke('kroo:update:check'),
    download: () => ipcRenderer.invoke('kroo:update:download'),
    cancel: () => ipcRenderer.invoke('kroo:update:cancel'),
    install: () => ipcRenderer.invoke('kroo:update:install'),
    setRepo: (repo) => ipcRenderer.invoke('kroo:update:repo', String(repo ?? '')),
    setToken: (token) => ipcRenderer.invoke('kroo:update:token', String(token ?? '')),
    onChange: (cb) => on('kroo:update:changed', cb),
  },
  wakeLocal: {
    status: () => ipcRenderer.invoke('kroo:wakeLocal:status'),
    train: (samples) => ipcRenderer.invoke('kroo:wakeLocal:train', samples),
    verify: (wav, sens) => ipcRenderer.invoke('kroo:wakeLocal:verify', wav, sens),
    learn: (kind) => ipcRenderer.invoke('kroo:wakeLocal:learn', kind),
    clear: () => ipcRenderer.invoke('kroo:wakeLocal:clear'),
    onChange: (cb) => on('kroo:wakeLocal:changed', cb),
  },
  music: {
    get: () => ipcRenderer.invoke('kroo:music:get'),
    control: (action, value) => ipcRenderer.invoke('kroo:music:control', String(action), Number(value) || 0),
    lyrics: (q) => ipcRenderer.invoke('kroo:music:lyrics', { title: String(q?.title ?? ''), artist: String(q?.artist ?? ''), album: String(q?.album ?? ''), dur: Number(q?.dur) || 0 }),
    onState: (cb) => on('kroo:music:state', cb),
    onStatus: (cb) => on('kroo:music:status', cb),
  },
  studio: {
    list: () => ipcRenderer.invoke('kroo:studio:list'),
    pick: () => ipcRenderer.invoke('kroo:studio:pick'),
    folder: (mode) => ipcRenderer.invoke('kroo:studio:folder', mode === 'clear' ? 'clear' : 'pick'),
    forget: (id) => ipcRenderer.invoke('kroo:studio:forget', String(id)),
    saveSrt: (id, srt) => ipcRenderer.invoke('kroo:studio:save-srt', String(id), String(srt)),
    reveal: (id, srt) => ipcRenderer.invoke('kroo:studio:reveal', String(id), !!srt),
    transcribe: (wav, lang, prompt) => ipcRenderer.invoke('kroo:studio:transcribe', wav, String(lang ?? 'es'), String(prompt ?? '')),
    caption: (input) => ipcRenderer.invoke('kroo:studio:caption', input),
    onNew: (cb) => on('kroo:studio:new', cb),
  },
  onBriefing: (cb) => on('kroo:briefing', cb),
  onReview: (cb) => on('kroo:review', cb),
  prompter: {
    open: (script) => ipcRenderer.invoke('kroo:prompter:open', script),
    get: () => ipcRenderer.invoke('kroo:prompter:get'),
    close: () => ipcRenderer.send('kroo:prompter:close'),
    onLoad: (cb) => on('kroo:prompter:load', cb),
  },
  idea: {
    capture: (screen) => ipcRenderer.invoke('kroo:idea:capture', !!screen),
    onNote: (cb) => on('kroo:note:add', cb),
  },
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
    suggest: (id) => ipcRenderer.invoke('kroo:notifs:suggest', String(id)),
    reply: (id, text) => ipcRenderer.invoke('kroo:notifs:reply', String(id), String(text)),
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
    focus: (on) => ipcRenderer.send('kroo:island:focus', !!on),
    onSummon: (cb) => on('kroo:island:summon', cb),
    onSay: (cb) => on('kroo:island:say', cb),
    onBusy: (cb) => on('kroo:island:busy', cb),
  },
  main: {
    collapse: () => ipcRenderer.send('kroo:main:collapse'),
    onReveal: (cb) => on('kroo:main:reveal', cb),
    onCollapse: (cb) => on('kroo:main:collapse', cb),
    go: (page) => ipcRenderer.send('kroo:main:go', String(page)),
    onGo: (cb) => on('kroo:main:go', cb),
  },
});
