// KROOPY dentro de KROO: inicias sesión con tu cuenta de KROOPY y KROO lee y edita tus datos (tareas, hábitos,
// ideas, proyectos de contenido, calendario, objetivos y gym: entrenos, peso, agua y sueño) con la misma API y el mismo formato que usa KROOPY.
// Los cambios viajan como en KROOPY: el último cambio gana y los borrados viajan como «lápidas».
// La sesión y la copia local se guardan cifradas en este PC. La contraseña nunca se guarda.
import { app, safeStorage } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getSecret, setSecret } from './key';

export const KROOPY_SITE = (process.env.KROOPY_SITE || 'https://kroopy.es').replace(/\/+$/, '');
const API = (process.env.KROOPY_API || `${KROOPY_SITE}/api`).replace(/\/+$/, '');

/** Colecciones de KROOPY que KROO usa (el resto de tu cuenta no se toca). */
const KEEP = ['tasks', 'habits', 'habitLogs', 'ideas', 'projects', 'events', 'goals', 'goalProgress', 'timeLogs', 'analytics', 'workouts', 'bodyLogs'] as const;
export type Coll = (typeof KEEP)[number];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rec = Record<string, any> & { id: string };
interface Row {
  collection: string;
  id: string;
  data: Rec | null;
  deleted: boolean;
  device?: string | null;
  updated_at?: string;
}

interface Cache {
  v: 1;
  user: { id: string; email: string } | null;
  cursor: string | null;
  lastSync: number | null;
  device: string;
  data: Record<Coll, Record<string, Rec>>;
  /** Ajustes de KROOPY (plataformas, inicio de semana, plantillas…). */
  settings: Rec | null;
  /** Cambios hechos en KROO que aún no han llegado a KROOPY. */
  outbox: Row[];
  /** Avisos ya dados (para no repetirlos). */
  nudged: Record<string, number>;
}

const emptyData = () => Object.fromEntries(KEEP.map((c) => [c, {}])) as Record<Coll, Record<string, Rec>>;
const fresh = (device = `kroo-${randomUUID()}`): Cache => ({ v: 1, user: null, cursor: null, lastSync: null, device, data: emptyData(), settings: null, outbox: [], nudged: {} });

// ---------- copia local cifrada ----------

const file = () => join(app.getPath('userData'), 'kroopy.bin');
let cache: Cache = fresh();
let loaded = false;
let saveTimer: NodeJS.Timeout | null = null;

function load() {
  if (loaded) return;
  loaded = true;
  try {
    if (!existsSync(file())) return;
    const raw = readFileSync(file());
    const txt = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    const c = JSON.parse(txt) as Cache;
    if (c?.v === 1) cache = { ...fresh(c.device), ...c, data: { ...emptyData(), ...c.data } };
  } catch {
    cache = fresh();
  }
}

function writeNow() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  try {
    const txt = JSON.stringify(cache);
    writeFileSync(file(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(txt) : Buffer.from(txt, 'utf8'));
  } catch {
    /* sin disco: queda en memoria */
  }
}

function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(writeNow, 400);
}

/** Guarda ya (al salir de KROO). */
export function flush() {
  if (saveTimer) writeNow();
}

// ---------- avisos a la app ----------

let onChange: () => void = () => {};
/** `cb` se llama cuando cambian los datos o el estado de la conexión. */
export function initKroopy(cb: () => void) {
  load();
  onChange = cb;
  setInterval(() => void sync(), 60_000);
  if (connected()) void sync();
}

let emitTimer: NodeJS.Timeout | null = null;
function emit() {
  if (emitTimer) return;
  emitTimer = setTimeout(() => {
    emitTimer = null;
    onChange();
  }, 60);
}

// ---------- API ----------

export class KroopyError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function friendly(status: number, code: string): string {
  if (code === 'invalid_credentials') return 'Email o contraseña incorrectos. Usa los mismos que en KROOPY.';
  if (code === 'rate_limited' || status === 429) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  if (code === 'locked') return 'Tu cuenta está bloqueada un rato por seguridad. Prueba más tarde.';
  if (code === 'account_gone') return 'Esa cuenta de KROOPY ya no existe.';
  if (status === 401) return 'Tu sesión de KROOPY ha caducado. Vuelve a iniciar sesión en Ajustes → KROOPY.';
  if (status >= 500) return 'KROOPY no responde ahora mismo. Lo reintento en un momento.';
  return `KROOPY respondió con un error (${status}).`;
}

let expired = false;
function expire() {
  setSecret('kroopy', '');
  expired = true;
  emit();
}

async function call<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const auth = init.auth !== false;
  const token = auth ? getSecret('kroopy') : '';
  if (auth && !token) throw new KroopyError(401, 'signed_out', 'No has iniciado sesión en KROOPY.');
  let res: Response;
  try {
    res = await fetch(API + path, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(auth ? { authorization: `Bearer ${token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new KroopyError(0, 'offline', 'No hay conexión con KROOPY. ¿Tienes internet?');
  }
  // KROOPY renueva la sesión sola: guardamos el token nuevo cuando llega.
  const renewed = res.headers.get('x-kroopy-token');
  if (auth && renewed) setSecret('kroopy', renewed);
  const payload = (await res.json().catch(() => null)) as (T & { code?: string }) | null;
  if (!res.ok) {
    const code = String(payload?.code ?? '');
    if (auth && res.status === 401) expire();
    throw new KroopyError(res.status, code, friendly(res.status, code));
  }
  return payload as T;
}

// ---------- sesión ----------

export const connected = () => !!cache.user && !!getSecret('kroopy');

let syncing = false;
let lastError = '';

export function status() {
  load();
  return {
    connected: connected(),
    expired: !!cache.user && !getSecret('kroopy'),
    email: cache.user?.email ?? '',
    lastSync: cache.lastSync,
    syncing,
    error: lastError,
    pending: cache.outbox.length,
    site: KROOPY_SITE,
    userId: cache.user?.id ?? '',
  };
}

export async function signIn(email: string, password: string) {
  load();
  try {
    const r = await call<{ token?: string; user?: { id: string; email?: string } }>('/auth/signin', {
      method: 'POST',
      body: { email: String(email).trim(), password: String(password) },
      auth: false,
    });
    if (!r?.token || !r.user?.id) throw new KroopyError(500, 'bad_response', 'KROOPY respondió algo inesperado.');
    // Otra cuenta: empezamos de cero (los cambios sin subir eran de la otra cuenta).
    if (cache.user?.id !== r.user.id) cache = fresh(cache.device);
    cache.user = { id: r.user.id, email: r.user.email || String(email).trim() };
    setSecret('kroopy', r.token);
    expired = false;
    lastError = '';
    writeNow();
    await sync();
    return { ok: true as const, status: status() };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message, status: status() };
  }
}

export async function signOut() {
  load();
  // Último intento de subir lo pendiente antes de cerrar.
  if (connected() && cache.outbox.length) await sync().catch(() => {});
  setSecret('kroopy', '');
  cache = fresh(cache.device);
  lastError = '';
  rmSync(file(), { force: true });
  emit();
  return status();
}

// ---------- sincronización ----------

let inflight: Promise<void> | null = null;
let again = false;

export function sync(): Promise<void> {
  load();
  if (inflight) {
    again = true;
    return inflight;
  }
  inflight = run().finally(() => {
    inflight = null;
    emit();
    if (again) {
      again = false;
      void sync();
    }
  });
  return inflight;
}

async function run() {
  if (!connected()) return;
  syncing = true;
  emit();
  try {
    // 1) Sube lo que has cambiado desde KROO.
    while (cache.outbox.length) {
      const batch = cache.outbox.slice(0, 500);
      await call('/sync', { method: 'POST', body: batch.map(({ collection, id, data, deleted, device }) => ({ collection, id, data, deleted, device })) });
      // Solo se quitan los enviados: si cambiaste algo mientras tanto, se queda para la siguiente.
      cache.outbox = cache.outbox.filter((r) => !batch.includes(r));
      save();
    }
    // 2) Baja lo nuevo de tus otros dispositivos (por orden del reloj del servidor).
    let changed = false;
    for (let page = 0; page < 60; page++) {
      const rows = await call<Row[]>(`/sync?limit=1000${cache.cursor ? `&since=${encodeURIComponent(cache.cursor)}` : ''}`);
      if (!Array.isArray(rows)) break;
      for (const r of rows) {
        if (applyRow(r)) changed = true;
        if (r.updated_at) cache.cursor = r.updated_at;
      }
      if (rows.length < 1000) break;
    }
    cache.lastSync = Date.now();
    lastError = '';
    save();
    if (changed) emit();
  } catch (e) {
    lastError = (e as Error).message;
  } finally {
    syncing = false;
  }
}

function applyRow(r: Row): boolean {
  // Si tienes un cambio sin subir de ese mismo registro, manda el tuyo.
  if (cache.outbox.some((o) => o.collection === r.collection && o.id === r.id)) return false;
  if (r.collection === '_single') {
    if (r.id !== 'settings') return false;
    cache.settings = r.deleted ? null : r.data;
    return true;
  }
  if (!(KEEP as readonly string[]).includes(r.collection)) return false;
  const store = cache.data[r.collection as Coll];
  if (r.deleted || !r.data) {
    if (!(r.id in store)) return false;
    delete store[r.id];
    return true;
  }
  store[r.id] = { ...r.data, id: r.id };
  return true;
}

let pushTimer: NodeJS.Timeout | null = null;
function queue(row: Row) {
  cache.outbox = cache.outbox.filter((o) => !(o.collection === row.collection && o.id === row.id));
  cache.outbox.push(row);
  save();
  emit();
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void sync(), 700);
}

function put(c: Coll, rec: Rec) {
  cache.data[c][rec.id] = rec;
  queue({ collection: c, id: rec.id, data: rec, deleted: false, device: cache.device });
  return rec;
}

function del(c: Coll, id: string) {
  delete cache.data[c][id];
  queue({ collection: c, id, data: null, deleted: true, device: cache.device });
}

const all = (c: Coll): Rec[] => Object.values(cache.data[c]);

// ---------- fechas (locales, como KROOPY) ----------

export const dayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = (s?: string) => {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const addDays = (d: Date, n: number) => {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
};
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const nowISO = () => new Date().toISOString();
const isoDay = (iso?: string) => (iso ? (iso.length === 10 ? iso : dayStr(new Date(iso))) : '');
const weekStartsOn = (): 0 | 1 => (cache.settings?.weekStartsOn === 0 ? 0 : 1);
function weekStart(d: Date, ws = weekStartsOn()) {
  const s = startOfDay(d);
  const diff = (s.getDay() - ws + 7) % 7;
  return addDays(s, -diff);
}

// ---------- búsqueda por nombre ----------

export const norm = (s: string) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const GYM = /\b(gym|gim|gimnasio|gimnas|entren\w*|pesas|workout|crossfit|fitness|deporte|ejercicio)\b/;

/** Encuentra un registro por id o por (parte del) nombre. «gym» también encuentra «Ir al gimnasio» o «Entrenar». */
function find(list: Rec[], q: string, field = 'title'): Rec | undefined {
  const raw = String(q ?? '').trim();
  if (!raw) return undefined;
  const byId = list.find((x) => x.id === raw);
  if (byId) return byId;
  const n = norm(raw);
  const name = (x: Rec) => norm(String(x[field] ?? ''));
  return (
    list.find((x) => name(x) === n) ??
    list.find((x) => name(x).includes(n)) ??
    list.find((x) => n.includes(name(x)) && name(x).length > 2) ??
    (GYM.test(n) ? list.find((x) => GYM.test(name(x))) : undefined) ??
    list.find((x) => n.split(' ').filter((w) => w.length > 3).some((w) => name(x).includes(w)))
  );
}

const touch = (r: Rec, patch: Partial<Rec>): Rec => ({ ...r, ...patch, updatedAt: nowISO() });
const base = () => {
  const t = nowISO();
  return { id: randomUUID(), createdAt: t, updatedAt: t };
};
const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

// ---------- tareas ----------

export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskCategory = 'content' | 'personal' | 'work' | 'learning' | 'business' | 'other';
export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface TaskInput {
  title: string;
  description?: string;
  dueDate?: string;
  dueTime?: string;
  priority?: Priority;
  category?: TaskCategory;
  recurrence?: Recurrence;
  myDay?: boolean;
  projectId?: string;
}

export function addTask(p: TaskInput): Rec {
  const title = clip(p.title, 300).trim();
  if (!title) throw new Error('La tarea necesita un título.');
  return put('tasks', {
    ...base(),
    title,
    description: clip(p.description, 4000),
    category: p.category ?? 'content',
    priority: p.priority ?? 'medium',
    status: 'todo',
    reminder: null,
    recurrence: p.recurrence ?? 'none',
    subtasks: [],
    order: Date.now(),
    ...(p.dueDate && DAY.test(p.dueDate) ? { dueDate: p.dueDate } : {}),
    ...(p.dueTime && TIME.test(p.dueTime) ? { dueTime: p.dueTime } : {}),
    ...(p.myDay ? { myDay: dayStr() } : {}),
    ...(p.projectId && cache.data.projects[p.projectId] ? { projectId: p.projectId } : {}),
  });
}

function nextDue(t: Rec): string | undefined {
  const d = parseDay(t.dueDate) ?? new Date();
  switch (t.recurrence) {
    case 'daily':
      return dayStr(addDays(d, 1));
    case 'weekdays': {
      let n = addDays(d, 1);
      while (n.getDay() === 0 || n.getDay() === 6) n = addDays(n, 1);
      return dayStr(n);
    }
    case 'weekly':
      return dayStr(addDays(d, 7));
    case 'monthly': {
      const n = new Date(d);
      n.setMonth(n.getMonth() + 1);
      return dayStr(n);
    }
    default:
      return undefined;
  }
}

/** Marca una tarea hecha o pendiente (las repetitivas crean la siguiente, como en KROOPY). */
export function setTaskDone(id: string, done: boolean): Rec | null {
  const t = cache.data.tasks[id];
  if (!t) return null;
  if ((t.status === 'done') === done) return t;
  const rec = put('tasks', touch(t, { status: done ? 'done' : 'todo', completedAt: done ? nowISO() : undefined }));
  if (done && t.recurrence && t.recurrence !== 'none') {
    put('tasks', {
      ...t,
      ...base(),
      status: 'todo',
      completedAt: undefined,
      dueDate: nextDue(t),
      myDay: undefined,
      order: Date.now(),
      subtasks: (t.subtasks ?? []).map((s: Rec) => ({ ...s, id: randomUUID(), done: false })),
    });
  }
  return rec;
}

export function updateTask(id: string, p: Partial<TaskInput> & { status?: 'todo' | 'in_progress' | 'done' }): Rec | null {
  let t = cache.data.tasks[id];
  if (!t) return null;
  if (p.status === 'done' || (p.status === 'todo' && t.status === 'done')) t = setTaskDone(id, p.status === 'done')!;
  const patch: Partial<Rec> = {};
  if (p.title?.trim()) patch.title = clip(p.title, 300).trim();
  if (p.description !== undefined) patch.description = clip(p.description, 4000);
  if (p.dueDate !== undefined) patch.dueDate = p.dueDate && DAY.test(p.dueDate) ? p.dueDate : undefined;
  if (p.dueTime !== undefined) patch.dueTime = p.dueTime && TIME.test(p.dueTime) ? p.dueTime : undefined;
  if (p.priority) patch.priority = p.priority;
  if (p.category) patch.category = p.category;
  if (p.recurrence) patch.recurrence = p.recurrence;
  if (p.myDay !== undefined) patch.myDay = p.myDay ? dayStr() : undefined;
  if (p.status === 'in_progress') patch.status = 'in_progress';
  return Object.keys(patch).length ? put('tasks', touch(t, patch)) : t;
}

export function removeTask(id: string): boolean {
  if (!cache.data.tasks[id]) return false;
  del('tasks', id);
  return true;
}

export const findTask = (q: string) => {
  const list = all('tasks');
  const open = list.filter((t) => t.status !== 'done');
  return find(open, q) ?? find(list, q);
};

// ---------- hábitos (y el gym) ----------

export function habitScheduledOn(h: Rec, d: Date): boolean {
  const dow = d.getDay();
  if (h.frequency === 'daily' || h.frequency === 'weekly') return true;
  if (h.frequency === 'weekdays') return dow >= 1 && dow <= 5;
  return Array.isArray(h.days) && h.days.includes(dow);
}

/** Igual que KROOPY: racha (saltando días no programados), % de los últimos 30 días y veces esta semana. */
export function habitStats(h: Rec, now = new Date()) {
  const own = new Set(all('habitLogs').filter((l) => l.habitId === h.id).map((l) => String(l.date)));
  const today = startOfDay(now);
  const created = startOfDay(new Date(h.createdAt ?? now));
  const todayDone = own.has(dayStr(today));
  let streak = 0;
  if (h.frequency === 'weekly') {
    let ws = weekStart(today);
    const countIn = (s: Date) => Array.from({ length: 7 }, (_, i) => dayStr(addDays(s, i))).filter((x) => own.has(x)).length;
    if (countIn(ws) >= (h.target || 1)) streak++;
    ws = addDays(ws, -7);
    while (ws >= addDays(created, -7) && countIn(ws) >= (h.target || 1)) {
      streak++;
      ws = addDays(ws, -7);
    }
  } else {
    let d = todayDone ? today : addDays(today, -1);
    for (let guard = 0; guard < 1000; guard++) {
      if (d < created && !own.has(dayStr(d))) break;
      if (!habitScheduledOn(h, d)) {
        d = addDays(d, -1);
        continue;
      }
      if (own.has(dayStr(d))) {
        streak++;
        d = addDays(d, -1);
      } else break;
    }
  }
  const windowStart = created > addDays(today, -29) ? created : addDays(today, -29);
  const span = Math.round((today.getTime() - windowStart.getTime()) / 86_400_000);
  let scheduled = 0;
  let done = 0;
  if (h.frequency === 'weekly') {
    scheduled = Math.max(1, Math.ceil((span + 1) / 7)) * (h.target || 1);
    for (let i = 0; i <= span; i++) if (own.has(dayStr(addDays(windowStart, i)))) done++;
    done = Math.min(done, scheduled);
  } else {
    for (let i = 0; i <= span; i++) {
      const d = addDays(windowStart, i);
      if (!habitScheduledOn(h, d)) continue;
      if (i === span && !own.has(dayStr(d))) continue;
      scheduled++;
      if (own.has(dayStr(d))) done++;
    }
  }
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i);
    return { date: dayStr(d), done: own.has(dayStr(d)), scheduled: habitScheduledOn(h, d) };
  });
  const last = Array.from({ length: 35 }, (_, i) => dayStr(addDays(today, i - 34))).filter((x) => own.has(x));
  return {
    streak,
    rate: scheduled ? Math.round((done / scheduled) * 100) : 0,
    total: own.size,
    todayDone,
    thisWeek: week.filter((x) => x.done).length,
    plannedThisWeek: h.frequency === 'weekly' ? h.target || 1 : week.filter((x) => x.scheduled).length,
    scheduledToday: h.frequency === 'weekly' || habitScheduledOn(h, today),
    week,
    last,
  };
}

export const isGym = (h: Rec) => GYM.test(norm(h.name));
export const findHabit = (q: string) => find(all('habits').filter((h) => !h.archived), q, 'name');

export function setHabit(habitId: string, date: string, done: boolean): boolean {
  if (!cache.data.habits[habitId] || !DAY.test(date)) return false;
  const logs = all('habitLogs').filter((l) => l.habitId === habitId && l.date === date);
  if (done && !logs.length) put('habitLogs', { id: randomUUID(), habitId, date, createdAt: nowISO() });
  if (!done) for (const l of logs) del('habitLogs', l.id);
  return true;
}

export interface HabitInput {
  name: string;
  description?: string;
  frequency?: 'daily' | 'weekdays' | 'custom' | 'weekly';
  /** 0 = domingo … 6 = sábado (para `custom`). */
  days?: number[];
  target?: number;
  reminderTime?: string;
  color?: string;
}

export function addHabit(p: HabitInput): Rec {
  const name = clip(p.name, 120).trim();
  if (!name) throw new Error('El hábito necesita un nombre.');
  const days = (p.days ?? [1, 2, 3, 4, 5]).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return put('habits', {
    ...base(),
    name,
    description: clip(p.description, 1000),
    frequency: p.frequency ?? (p.days?.length ? 'custom' : 'daily'),
    days: [...new Set(days)].sort(),
    target: Math.max(1, Math.min(14, Math.round(p.target ?? 1))),
    color: p.color || '#D4F53C',
    archived: false,
    ...(p.reminderTime && TIME.test(p.reminderTime) ? { reminderTime: p.reminderTime } : {}),
  });
}

export function updateHabit(id: string, p: Partial<HabitInput> & { archived?: boolean }): Rec | null {
  const h = cache.data.habits[id];
  if (!h) return null;
  const patch: Partial<Rec> = {};
  if (p.name?.trim()) patch.name = clip(p.name, 120).trim();
  if (p.description !== undefined) patch.description = clip(p.description, 1000);
  if (p.frequency) patch.frequency = p.frequency;
  if (p.days) patch.days = [...new Set(p.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (p.target) patch.target = Math.max(1, Math.min(14, Math.round(p.target)));
  if (p.reminderTime !== undefined) patch.reminderTime = p.reminderTime && TIME.test(p.reminderTime) ? p.reminderTime : undefined;
  if (p.archived !== undefined) patch.archived = !!p.archived;
  return Object.keys(patch).length ? put('habits', touch(h, patch)) : h;
}

// ---------- ideas y proyectos de contenido ----------

export const STAGES = ['idea', 'planning', 'script', 'ready', 'recording', 'editing', 'review', 'scheduled', 'published'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_ES: Record<Stage, string> = {
  idea: 'Idea',
  planning: 'Planificación',
  script: 'Guion',
  ready: 'Listo para grabar',
  recording: 'Grabación',
  editing: 'Edición',
  review: 'Revisión',
  scheduled: 'Programado',
  published: 'Publicado',
};

export interface IdeaInput {
  title: string;
  description?: string;
  category?: string;
  format?: string;
  platformIds?: string[];
  priority?: Priority;
  tags?: string[];
  reference?: string;
}

export function addIdea(p: IdeaInput): Rec {
  const title = clip(p.title, 300).trim();
  if (!title) throw new Error('La idea necesita un título.');
  return put('ideas', {
    ...base(),
    title,
    description: clip(p.description, 8000),
    category: p.category || 'Other',
    platformIds: (p.platformIds ?? []).slice(0, 10),
    format: p.format ?? '',
    reference: clip(p.reference, 1000),
    priority: p.priority ?? 'medium',
    status: 'inbox',
    tags: (p.tags ?? []).map((t) => clip(t, 40)).slice(0, 12),
    favorite: false,
  });
}

export function updateIdea(id: string, p: Partial<IdeaInput> & { status?: string; favorite?: boolean }): Rec | null {
  const i = cache.data.ideas[id];
  if (!i) return null;
  const patch: Partial<Rec> = {};
  if (p.title?.trim()) patch.title = clip(p.title, 300).trim();
  if (p.description !== undefined) patch.description = clip(p.description, 8000);
  if (p.priority) patch.priority = p.priority;
  if (p.status && ['inbox', 'interesting', 'developing', 'ready', 'converted', 'archived'].includes(p.status)) patch.status = p.status;
  if (p.favorite !== undefined) patch.favorite = !!p.favorite;
  if (p.tags) patch.tags = p.tags.slice(0, 12);
  return put('ideas', touch(i, patch));
}

export const findIdea = (q: string) => find(all('ideas'), q);
export const findProject = (q: string) => {
  const list = all('projects');
  return find(
    list.filter((p) => p.stage !== 'published'),
    q,
  ) ?? find(list, q);
};

const DEFAULT_PRODUCTION = ['Preparar el equipo', 'Preparar el sitio', 'Montar la luz', 'Grabar A-roll', 'Grabar B-roll', 'Grabar recursos extra', 'Revisar lo grabado'];
const DEFAULT_EDITING = ['Primer corte', 'Selección de clips', 'Música', 'Subtítulos', 'Color', 'Efectos', 'Exportar', 'Revisión final'];
const checklist = (labels: unknown) =>
  (Array.isArray(labels) && labels.length ? labels : []).map((label) => ({ id: randomUUID(), label: String(label), done: false }));

export interface ProjectInput {
  title: string;
  description?: string;
  platformIds?: string[];
  format?: string;
  category?: string;
  priority?: Priority;
  stage?: Stage;
  recordDate?: string;
  editDate?: string;
  publishDate?: string;
  publishTime?: string;
  goal?: string;
  tags?: string[];
}

function newProject(p: ProjectInput & Partial<Rec>): Rec {
  const stage: Stage = p.stage && STAGES.includes(p.stage) ? p.stage : 'idea';
  const t = nowISO();
  return {
    ...base(),
    description: '',
    platformIds: [],
    format: 'vertical',
    category: 'Other',
    goal: '',
    priority: 'medium',
    tags: [],
    concept: { originalIdea: '', objective: '', audience: '', message: '', references: '', inspiration: '' },
    script: { hook: '', intro: '', body: '', keyPoints: '', cta: '', closing: '' },
    shots: [],
    production: checklist(cache.settings?.productionTemplate ?? DEFAULT_PRODUCTION),
    editing: checklist(cache.settings?.editingTemplate ?? DEFAULT_EDITING),
    publication: { caption: '', hashtags: '', link: '' },
    assetIds: [],
    ...p,
    stage,
    stageDates: { ...(p.stageDates ?? {}), [stage]: t },
  };
}

export function createProject(p: ProjectInput): Rec {
  const title = clip(p.title, 300).trim();
  if (!title) throw new Error('El proyecto necesita un título.');
  const dates: Partial<Rec> = {};
  for (const k of ['recordDate', 'editDate', 'publishDate'] as const) if (p[k] && DAY.test(p[k]!)) dates[k] = p[k];
  if (p.publishTime && TIME.test(p.publishTime)) dates.publishTime = p.publishTime;
  return put(
    'projects',
    newProject({
      title,
      description: clip(p.description, 8000),
      platformIds: p.platformIds ?? [],
      format: p.format || 'vertical',
      category: p.category || 'Other',
      priority: p.priority ?? 'medium',
      stage: p.stage ?? 'planning',
      goal: clip(p.goal, 500),
      tags: p.tags ?? [],
      ...dates,
    }),
  );
}

/** Convierte una idea en proyecto (igual que el botón de KROOPY). */
export function convertIdea(id: string): Rec | null {
  const idea = cache.data.ideas[id];
  if (!idea) return null;
  if (idea.projectId && cache.data.projects[idea.projectId]) return cache.data.projects[idea.projectId];
  const project = put(
    'projects',
    newProject({
      title: idea.title,
      description: idea.description ?? '',
      platformIds: idea.platformIds ?? [],
      format: idea.format || 'vertical',
      category: idea.category ?? 'Other',
      priority: idea.priority ?? 'medium',
      tags: idea.tags ?? [],
      stage: 'planning',
      ideaId: idea.id,
      concept: { originalIdea: idea.description || idea.title, objective: '', audience: '', message: '', references: idea.reference ?? '', inspiration: '' },
    }),
  );
  put('ideas', touch(idea, { status: 'converted', projectId: project.id }));
  return project;
}

export function setStage(id: string, stage: Stage): Rec | null {
  const p = cache.data.projects[id];
  if (!p || !STAGES.includes(stage)) return null;
  const patch: Partial<Rec> = { stage };
  if (!p.stageDates?.[stage]) patch.stageDates = { ...(p.stageDates ?? {}), [stage]: nowISO() };
  if (stage === 'published' && !p.publishedAt) {
    patch.publishedAt = nowISO();
    if (!p.publishDate) patch.publishDate = dayStr();
  }
  if (stage !== 'published' && p.publishedAt) patch.publishedAt = undefined;
  return put('projects', touch(p, patch));
}

export interface ProjectPatch {
  title?: string;
  description?: string;
  stage?: Stage;
  recordDate?: string | null;
  editDate?: string | null;
  publishDate?: string | null;
  publishTime?: string | null;
  priority?: Priority;
  script?: Partial<Record<'hook' | 'intro' | 'body' | 'keyPoints' | 'cta' | 'closing', string>>;
  caption?: string;
  hashtags?: string;
  link?: string;
  /** Marca (o desmarca) un paso de la lista de grabación o de edición por su texto. */
  checklist?: { list: 'production' | 'editing'; item: string; done: boolean };
}

export function updateProject(id: string, p: ProjectPatch): Rec | null {
  let cur = cache.data.projects[id];
  if (!cur) return null;
  if (p.stage && p.stage !== cur.stage) cur = setStage(id, p.stage)!;
  const patch: Partial<Rec> = {};
  if (p.title?.trim()) patch.title = clip(p.title, 300).trim();
  if (p.description !== undefined) patch.description = clip(p.description, 8000);
  if (p.priority) patch.priority = p.priority;
  for (const k of ['recordDate', 'editDate', 'publishDate'] as const) {
    if (p[k] === null || p[k] === '') patch[k] = undefined;
    else if (p[k] && DAY.test(p[k]!)) patch[k] = p[k];
  }
  if (p.publishTime === null || p.publishTime === '') patch.publishTime = undefined;
  else if (p.publishTime && TIME.test(p.publishTime)) patch.publishTime = p.publishTime;
  if (p.script) {
    const s: Record<string, string> = {};
    for (const [k, v] of Object.entries(p.script)) if (typeof v === 'string' && k in (cur.script ?? {})) s[k] = clip(v, 20_000);
    patch.script = { ...(cur.script ?? {}), ...s };
  }
  if (p.caption !== undefined || p.hashtags !== undefined || p.link !== undefined) {
    patch.publication = {
      ...(cur.publication ?? { caption: '', hashtags: '', link: '' }),
      ...(p.caption !== undefined ? { caption: clip(p.caption, 5000) } : {}),
      ...(p.hashtags !== undefined ? { hashtags: clip(p.hashtags, 1000) } : {}),
      ...(p.link !== undefined ? { link: clip(p.link, 500) } : {}),
    };
  }
  if (p.checklist) {
    const list = (cur[p.checklist.list] ?? []) as Rec[];
    const hit = find(list, p.checklist.item, 'label');
    if (hit) patch[p.checklist.list] = list.map((x) => (x.id === hit.id ? { ...x, done: !!p.checklist!.done } : x));
  }
  return Object.keys(patch).length ? put('projects', touch(cur, patch)) : cur;
}

// ---------- calendario, tiempo y objetivos ----------

export interface EventInput {
  title: string;
  type?: 'recording' | 'editing' | 'meeting' | 'personal' | 'other';
  date: string;
  startTime?: string;
  endTime?: string;
  notes?: string;
  projectId?: string;
}

export function addEvent(p: EventInput): Rec {
  const title = clip(p.title, 300).trim();
  if (!title || !DAY.test(p.date)) throw new Error('El evento necesita título y fecha (AAAA-MM-DD).');
  return put('events', {
    ...base(),
    title,
    type: p.type ?? 'personal',
    date: p.date,
    notes: clip(p.notes, 4000),
    reminder: null,
    ...(p.startTime && TIME.test(p.startTime) ? { startTime: p.startTime } : {}),
    ...(p.endTime && TIME.test(p.endTime) ? { endTime: p.endTime } : {}),
    ...(p.projectId && cache.data.projects[p.projectId] ? { projectId: p.projectId } : {}),
  });
}

export const ACTIVITIES = ['planning', 'scripting', 'recording', 'editing', 'publishing', 'admin', 'learning'] as const;
export function logTime(p: { minutes: number; activity?: (typeof ACTIVITIES)[number]; date?: string; note?: string; projectId?: string }): Rec {
  const minutes = Math.max(1, Math.min(24 * 60, Math.round(p.minutes)));
  return put('timeLogs', {
    ...base(),
    date: p.date && DAY.test(p.date) ? p.date : dayStr(),
    minutes,
    activity: p.activity && ACTIVITIES.includes(p.activity) ? p.activity : 'editing',
    note: clip(p.note, 1000),
    ...(p.projectId && cache.data.projects[p.projectId] ? { projectId: p.projectId } : {}),
  });
}

// ---------- métricas de redes (importadas de un archivo) ----------

export interface MetricInput {
  title: string;
  platformId: string;
  publishedDate: string;
  publishedTime?: string;
  format?: string;
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  reach?: number;
  followersGained?: number;
  externalId?: string;
  url?: string;
}
const FORMATS = ['vertical', 'horizontal', 'carousel', 'photo', 'story', 'live'];
const NETWORK: Record<string, string> = { tiktok: 'tiktok', ig_reels: 'instagram', ig_stories: 'instagram', yt_shorts: 'youtube', yt_long: 'youtube' };
const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 1e12) : 0);
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

/** Id de la publicación: el mismo que usa KROOPY al importar de una cuenta conectada (`red-idDelPost`), para no duplicarla. */
export function metricId(m: Pick<MetricInput, 'platformId' | 'externalId' | 'title' | 'publishedDate'>): string {
  const net = NETWORK[m.platformId] ?? m.platformId;
  const ext = String(m.externalId ?? '').replace(/[^A-Za-z0-9_-]/g, '');
  if (ext) return `${net}-${ext}`.slice(0, 120);
  return `import-${net}-${hash(`${norm(m.title)}|${m.publishedDate}`)}`.replace(/[^A-Za-z0-9_-]/g, '');
}

/** Guarda (o actualiza) publicaciones con sus números en las analíticas de KROOPY. Respeta la categoría y el proyecto que ya tuvieran. */
export function importAnalytics(rows: MetricInput[]): { created: number; updated: number; linked: number; skipped: number } {
  if (!Array.isArray(rows)) throw new Error('No hay publicaciones que importar.');
  if (rows.length > 5000) throw new Error('Son demasiadas filas (máximo 5000 por archivo).');
  const known = new Set(platforms().map((p) => p.id));
  const projects = all('projects');
  const out = { created: 0, updated: 0, linked: 0, skipped: 0 };
  const now = nowISO();
  for (const m of rows) {
    const title = clip(m?.title, 300).replace(/\s+/g, ' ').trim();
    if (!m || !DAY.test(String(m.publishedDate)) || !known.has(String(m.platformId)) || (!title && !m.externalId)) {
      out.skipped++;
      continue;
    }
    const url = /^https?:\/\/\S+$/i.test(String(m.url ?? '')) ? clip(m.url, 500) : undefined;
    const externalId = String(m.externalId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100) || undefined;
    const id = metricId({ ...m, title, externalId });
    const prev = cache.data.analytics[id];
    let projectId: string | undefined = prev?.projectId;
    if (!projectId && title.length >= 6) {
      const n = norm(title);
      const hit = projects.find((p) => {
        const t = norm(p.title);
        return t.length >= 6 && (t === n || (t.length >= 12 && n.includes(t)) || (n.length >= 12 && t.includes(n)));
      });
      if (hit) {
        projectId = hit.id;
        out.linked++;
      }
    }
    const project = projectId ? cache.data.projects[projectId] : undefined;
    put('analytics', {
      ...(prev ?? {}),
      id,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      title: title || prev?.title || 'Sin título',
      platformId: m.platformId,
      category: prev?.category ?? project?.category ?? '',
      format: FORMATS.includes(String(m.format)) ? m.format : (prev?.format ?? project?.format ?? 'vertical'),
      publishedDate: m.publishedDate,
      ...(m.publishedTime && TIME.test(m.publishedTime) ? { publishedTime: m.publishedTime } : {}),
      views: count(m.views),
      likes: count(m.likes),
      comments: count(m.comments),
      shares: count(m.shares),
      saves: count(m.saves),
      reach: count(m.reach),
      followersGained: count(m.followersGained),
      source: prev?.source ?? 'manual',
      ...(projectId ? { projectId } : {}),
      ...(externalId ? { externalId } : {}),
      ...(url ? { url } : {}),
    });
    if (prev) out.updated++;
    else out.created++;
  }
  return out;
}

const producedAt = (p: Rec) =>
  ['review', 'scheduled', 'published']
    .map((s) => p.stageDates?.[s])
    .filter(Boolean)
    .sort()[0] as string | undefined;

/** Progreso de un objetivo con las mismas métricas que KROOPY. */
export function goalValue(g: Rec): { value: number; pct: number } {
  const start = startOfDay(parseDay(g.startDate) ?? new Date());
  const end = addDays(startOfDay(parseDay(g.dueDate) ?? new Date()), 1);
  const within = (iso?: string) => {
    if (!iso) return false;
    const d = iso.length === 10 ? parseDay(iso) : new Date(iso);
    return !!d && d >= start && d < end;
  };
  const byPlatform = (p: Rec) => !g.platformId || (p.platformIds ?? []).includes(g.platformId);
  let value = 0;
  switch (g.metric) {
    case 'videos_published':
      value = all('projects').filter((p) => p.stage === 'published' && byPlatform(p) && within(p.publishedAt)).length;
      break;
    case 'videos_produced':
      value = all('projects').filter((p) => byPlatform(p) && within(producedAt(p))).length;
      break;
    case 'tasks_completed':
      value = all('tasks').filter((t) => t.status === 'done' && within(t.completedAt)).length;
      break;
    case 'ideas_captured':
      value = all('ideas').filter((i) => within(i.createdAt)).length;
      break;
    case 'habit_checkins':
      value = all('habitLogs').filter((l) => within(l.date)).length;
      break;
    case 'hours_created':
      value = Math.round((all('timeLogs').filter((l) => within(l.date)).reduce((a, l) => a + (l.minutes || 0), 0) / 60) * 10) / 10;
      break;
    case 'followers_gained':
      value = all('analytics')
        .filter((a) => (!g.platformId || a.platformId === g.platformId) && within(a.publishedDate))
        .reduce((a, r) => a + (r.followersGained || 0), 0);
      break;
    default:
      value = all('goalProgress')
        .filter((p) => p.goalId === g.id)
        .reduce((a, p) => a + (p.value || 0), 0);
  }
  return { value, pct: g.target > 0 ? Math.min(100, Math.round((value / g.target) * 100)) : 0 };
}

// ---------- vistas para la interfaz y para el cerebro ----------

const DEFAULT_PLATFORMS = [
  { id: 'tiktok', name: 'TikTok', color: '#FF0055' },
  { id: 'ig_reels', name: 'Instagram Reels', color: '#D4F53C' },
  { id: 'ig_stories', name: 'Instagram Stories', color: '#EFF8FF' },
  { id: 'yt_shorts', name: 'YouTube Shorts', color: '#2F5BFF' },
  { id: 'yt_long', name: 'YouTube', color: '#8EA6FF' },
];
export const platforms = (): { id: string; name: string; color: string }[] =>
  Array.isArray(cache.settings?.platforms) && cache.settings!.platforms.length
    ? cache.settings!.platforms.map((p: Rec) => ({ id: p.id, name: p.name, color: p.color }))
    : DEFAULT_PLATFORMS;

const projectView = (p: Rec) => ({
  id: p.id,
  title: p.title,
  description: p.description ?? '',
  stage: p.stage as Stage,
  priority: p.priority,
  platformIds: p.platformIds ?? [],
  format: p.format,
  category: p.category,
  recordDate: p.recordDate,
  editDate: p.editDate,
  publishDate: p.publishDate,
  publishTime: p.publishTime,
  publishedAt: p.publishedAt,
  updatedAt: p.updatedAt,
  script: p.script ?? {},
  publication: p.publication ?? {},
  production: (p.production ?? []).map((x: Rec) => ({ label: x.label, done: !!x.done })),
  editing: (p.editing ?? []).map((x: Rec) => ({ label: x.label, done: !!x.done })),
  tags: p.tags ?? [],
});


const SCRIPT_PARTS = ['hook', 'intro', 'body', 'keyPoints', 'cta', 'closing'] as const;
/**
 * Los guiones del usuario que mejor le han ido (por visualizaciones de la publicación enlazada, luego publicados, luego
 * recientes), para que el cerebro escriba con su estilo. Fuera los de demo y los que planificó KROO y no se han publicado.
 */
export function styleSamples(exclude = '', max = 3) {
  load();
  const views = new Map<string, number>();
  for (const a of all('analytics')) if (a.projectId) views.set(String(a.projectId), (views.get(String(a.projectId)) ?? 0) + (Number(a.views) || 0));
  return all('projects')
    .filter((p) => !p.demo && p.id !== exclude && !(Array.isArray(p.tags) && p.tags.includes('kroo') && p.stage !== 'published'))
    .map((p) => {
      const sc = (p.script ?? {}) as Rec;
      const text = SCRIPT_PARTS.map((k) => String(sc[k] ?? '').trim().slice(0, 1200))
        .filter(Boolean)
        .join('\n');
      return { id: String(p.id), title: String(p.title ?? '').slice(0, 120), text: text.slice(0, 1400), views: views.get(String(p.id)) ?? 0, published: p.stage === 'published', updated: String(p.updatedAt ?? '') };
    })
    .filter((x) => x.text.length >= 120)
    .sort((a, b) => b.views - a.views || Number(b.published) - Number(a.published) || b.updated.localeCompare(a.updated))
    .slice(0, max)
    .map(({ id: _id, updated: _u, ...x }) => x);
}

/** Sus copys publicados que mejor funcionaron (para escribir uno nuevo con su estilo). */
export function captionSamples(exclude = '', max = 3) {
  load();
  const views = new Map<string, number>();
  for (const a of all('analytics')) if (a.projectId) views.set(String(a.projectId), (views.get(String(a.projectId)) ?? 0) + (Number(a.views) || 0));
  return all('projects')
    .filter((p) => !p.demo && p.id !== exclude && String(p.publication?.caption ?? '').trim().length >= 40 && !(Array.isArray(p.tags) && p.tags.includes('kroo') && p.stage !== 'published'))
    .map((p) => ({ caption: String(p.publication.caption).trim().slice(0, 900), hashtags: String(p.publication?.hashtags ?? '').slice(0, 300), views: views.get(String(p.id)) ?? 0, updated: String(p.updatedAt ?? '') }))
    .sort((a, b) => b.views - a.views || b.updated.localeCompare(a.updated))
    .slice(0, max)
    .map(({ updated: _u, ...x }) => x);
}

// ---------- gym: entrenos y cuerpo (el mismo formato que la página Gym de KROOPY) ----------

const num = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};
function cleanWorkout(w: Rec, prev?: Rec): Rec {
  if (!DAY.test(String(w.date))) throw new Error('El entreno necesita una fecha.');
  const entries = (Array.isArray(w.entries) ? w.entries : []).slice(0, 40).map((e: Rec) => ({
    exercise: clip(e.exercise, 80).trim() || 'Ejercicio',
    ...(e.exerciseId ? { exerciseId: clip(e.exerciseId, 60) } : {}),
    ...(e.note ? { note: clip(e.note, 300) } : {}),
    sets: (Array.isArray(e.sets) ? e.sets : []).slice(0, 30).map((x: Rec) => ({
      reps: Math.round(num(x.reps, 0, 500)),
      kg: Math.round(num(x.kg, 0, 1000) * 4) / 4,
      ...(x.secs ? { secs: Math.round(num(x.secs, 0, 36000)) } : {}),
      ...(x.done === false ? { done: false } : {}),
    })),
  }));
  const t = nowISO();
  return {
    ...(prev ?? {}),
    id: String(w.id || prev?.id || randomUUID()),
    createdAt: prev?.createdAt ?? w.createdAt ?? t,
    updatedAt: t,
    date: String(w.date),
    ...(w.startedAt ? { startedAt: Math.round(Number(w.startedAt)) } : {}),
    ...(w.endedAt ? { endedAt: Math.round(Number(w.endedAt)) } : {}),
    entries,
    note: clip(w.note, 1000),
  };
}
/** Guarda (crea o reemplaza) una sesión de gym. */
export function putWorkout(w: Rec): Rec {
  const prev = w.id ? cache.data.workouts[String(w.id)] : undefined;
  return put('workouts', cleanWorkout(w, prev));
}
export function removeWorkout(id: string): boolean {
  if (!cache.data.workouts[id]) return false;
  del('workouts', id);
  return true;
}
const METRICS = ['weight', 'water', 'sleep'];
/** Peso (kg), agua (ml) o sueño (horas) de un día: un registro por medida y día, como en KROOPY. */
export function setBody(metric: string, value: number, date = dayStr()): Rec | true {
  if (!METRICS.includes(metric)) throw new Error('Medida desconocida.');
  if (!DAY.test(date)) throw new Error('Fecha no válida.');
  const id = `${metric}-${date}`;
  const prev = cache.data.bodyLogs[id];
  if (!(value > 0)) {
    if (prev) del('bodyLogs', id);
    return true;
  }
  const v = metric === 'water' ? Math.round(Math.min(value, 20000)) : Math.round(Math.min(value, metric === 'sleep' ? 24 : 500) * 10) / 10;
  const t = nowISO();
  return put('bodyLogs', { ...(prev ?? {}), id, createdAt: prev?.createdAt ?? t, updatedAt: t, date, metric, value: v });
}
/** Sube los entrenos y medidas que había en este PC antes de conectar KROOPY (sin pisar nada que ya esté). */
export function importGym(p: { workouts?: Rec[]; bodyLogs?: Rec[] }): { workouts: number; bodyLogs: number } {
  let w = 0;
  let b = 0;
  for (const x of (p.workouts ?? []).slice(0, 5000)) {
    if (!x?.id || cache.data.workouts[String(x.id)]) continue;
    try {
      put('workouts', cleanWorkout(x));
      w++;
    } catch {
      /* uno roto no para el resto */
    }
  }
  for (const x of (p.bodyLogs ?? []).slice(0, 5000)) {
    const id = `${x?.metric}-${x?.date}`;
    if (cache.data.bodyLogs[id] || !METRICS.includes(x?.metric) || !DAY.test(String(x?.date))) continue;
    setBody(x.metric, Number(x.value), String(x.date));
    b++;
  }
  return { workouts: w, bodyLogs: b };
}

/** Todo lo que la interfaz de KROO necesita para pintar tus datos de KROOPY. */
export function snapshot() {
  load();
  const today = dayStr();
  const since = dayStr(addDays(new Date(), -120));
  const since21 = dayStr(addDays(new Date(), -21));
  const logs = all('habitLogs').filter((l) => l.date >= since21);
  return {
    status: status(),
    today,
    weekStartsOn: weekStartsOn(),
    platforms: platforms(),
    tasks: all('tasks')
      .filter((t) => t.status !== 'done' || (t.completedAt && isoDay(t.completedAt) >= since))
      .map((t) => ({ id: t.id, title: t.title, description: t.description ?? '', status: t.status, priority: t.priority, category: t.category, dueDate: t.dueDate, dueTime: t.dueTime, myDay: t.myDay, recurrence: t.recurrence, projectId: t.projectId, completedAt: t.completedAt, order: t.order ?? 0, subtasks: (t.subtasks ?? []).length, subtasksDone: (t.subtasks ?? []).filter((s: Rec) => s.done).length })),
    habits: all('habits')
      .filter((h) => !h.archived)
      .map((h) => ({ id: h.id, name: h.name, description: h.description ?? '', frequency: h.frequency, days: h.days ?? [], target: h.target ?? 1, color: h.color, reminderTime: h.reminderTime, gym: isGym(h), stats: habitStats(h), recent: [...new Set(logs.filter((l) => l.habitId === h.id).map((l) => String(l.date)))].sort() })),
    ideas: all('ideas')
      .filter((i) => i.status !== 'archived')
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 300)
      .map((i) => ({ id: i.id, title: i.title, description: i.description ?? '', status: i.status, priority: i.priority, category: i.category, platformIds: i.platformIds ?? [], favorite: !!i.favorite, createdAt: i.createdAt, projectId: i.projectId })),
    projects: all('projects')
      .filter((p) => p.stage !== 'published' || (p.publishedAt && isoDay(p.publishedAt) >= since))
      .map(projectView),
    events: all('events')
      .filter((e) => e.date >= dayStr(addDays(new Date(), -7)))
      .sort((a, b) => (a.date + (a.startTime ?? '')).localeCompare(b.date + (b.startTime ?? '')))
      .slice(0, 200)
      .map((e) => ({ id: e.id, title: e.title, type: e.type, date: e.date, startTime: e.startTime, endTime: e.endTime, notes: e.notes ?? '' })),
    goals: all('goals')
      .filter((g) => g.status === 'active')
      .map((g) => ({ id: g.id, title: g.title, metric: g.metric, target: g.target, unit: g.unit ?? '', dueDate: g.dueDate, ...goalValue(g) })),
    minutesToday: all('timeLogs')
      .filter((l) => l.date === today)
      .reduce((a, l) => a + (l.minutes || 0), 0),
    /** Publicaciones con sus números (último año), para «Métricas». */
    analytics: all('analytics')
      .filter((r) => String(r.publishedDate ?? '') >= dayStr(addDays(new Date(), -400)))
      .sort((a, b) => String(b.publishedDate).localeCompare(String(a.publishedDate)))
      .slice(0, 2000)
      .map((r) => ({ id: r.id, title: String(r.title ?? ''), platformId: String(r.platformId ?? ''), format: r.format ?? '', category: r.category ?? '', publishedDate: String(r.publishedDate ?? ''), publishedTime: r.publishedTime as string | undefined, views: r.views || 0, likes: r.likes || 0, comments: r.comments || 0, shares: r.shares || 0, saves: r.saves || 0, reach: r.reach || 0, followersGained: r.followersGained || 0, source: String(r.source ?? 'manual'), projectId: r.projectId as string | undefined, url: r.url as string | undefined })),
    /** Gym (último año y medio): las sesiones, peso/agua/sueño y los ajustes de la página Gym. */
    workouts: all('workouts')
      .filter((w) => !w.demo && String(w.date) >= dayStr(addDays(new Date(), -550)))
      .map((w) => ({ id: w.id, date: String(w.date), startedAt: w.startedAt as number | undefined, endedAt: w.endedAt as number | undefined, createdAt: w.createdAt as string | undefined, updatedAt: w.updatedAt as string | undefined, note: String(w.note ?? ''), entries: (w.entries ?? []) as Rec[] })),
    bodyLogs: all('bodyLogs')
      .filter((l) => !l.demo && String(l.date) >= dayStr(addDays(new Date(), -550)))
      .map((l) => ({ id: l.id, date: String(l.date), metric: l.metric as 'weight' | 'water' | 'sleep', value: Number(l.value) || 0 })),
    gym: (cache.settings?.gym ?? null) as Rec | null,
    /** Minutos creando por día (últimas 3 semanas), para la revisión semanal. */
    minutesByDay: all('timeLogs')
      .filter((l) => l.date >= since21)
      .reduce<Record<string, number>>((acc, l) => ((acc[l.date] = (acc[l.date] ?? 0) + (l.minutes || 0)), acc), {}),
  };
}

export type Snapshot = ReturnType<typeof snapshot>;

/** Resumen de hoy (para el cerebro y para los avisos). */
export function today() {
  const d = dayStr();
  const tasks = all('tasks').filter((t) => t.status !== 'done');
  const habits = all('habits')
    .filter((h) => !h.archived)
    .map((h) => ({ h, s: habitStats(h) }));
  const projects = all('projects');
  const week = dayStr(addDays(new Date(), 7));
  const upcoming = (k: 'recordDate' | 'editDate' | 'publishDate') =>
    projects
      .filter((p) => p[k] && p[k] >= d && p[k] <= week && p.stage !== 'published')
      .sort((a, b) => String(a[k]).localeCompare(String(b[k])))
      .map((p) => ({ id: p.id, title: p.title, date: p[k], time: k === 'publishDate' ? p.publishTime : undefined, stage: STAGE_ES[p.stage as Stage] ?? p.stage }));
  return {
    date: d,
    tasksToday: tasks.filter((t) => t.dueDate === d || t.myDay === d).map((t) => ({ id: t.id, title: t.title, time: t.dueTime, priority: t.priority })),
    overdue: tasks.filter((t) => t.dueDate && t.dueDate < d).map((t) => ({ id: t.id, title: t.title, due: t.dueDate })),
    openTasks: tasks.length,
    habits: habits.map(({ h, s }) => ({ id: h.id, name: h.name, gym: isGym(h), dueToday: s.scheduledToday, doneToday: s.todayDone, streak: s.streak, thisWeek: s.thisWeek, plannedThisWeek: s.plannedThisWeek, reminderTime: h.reminderTime })),
    record: upcoming('recordDate'),
    edit: upcoming('editDate'),
    publish: upcoming('publishDate'),
    pipeline: Object.fromEntries(STAGES.filter((s) => s !== 'published').map((s) => [STAGE_ES[s], projects.filter((p) => p.stage === s).length])),
    ideasInbox: all('ideas').filter((i) => i.status === 'inbox').length,
    events: all('events')
      .filter((e) => e.date === d)
      .sort((a, b) => String(a.startTime ?? '').localeCompare(String(b.startTime ?? '')))
      .map((e) => ({ title: e.title, start: e.startTime, end: e.endTime, type: e.type })),
    goals: all('goals')
      .filter((g) => g.status === 'active')
      .map((g) => ({ title: g.title, target: g.target, unit: g.unit, due: g.dueDate, ...goalValue(g) })),
  };
}

/** Unas líneas para el contexto del cerebro. */
export function contextLines(): string {
  if (!connected()) return '';
  const t = today();
  const list = (xs: string[]) => (xs.length ? xs.slice(0, 8).join('; ') : 'nada');
  return [
    `KROOPY conectado (la app de creación de contenido del usuario). Usa las herramientas kroopy_* para sus tareas, hábitos (incluido el gym), ideas, proyectos, calendario y objetivos.`,
    `  Tareas para hoy: ${list(t.tasksToday.map((x) => x.title + (x.time ? ` (${x.time})` : '')))}. Vencidas: ${t.overdue.length}. Abiertas en total: ${t.openTasks}.`,
    `  Hábitos de hoy: ${list(t.habits.filter((h) => h.dueToday).map((h) => `${h.name}${h.gym ? ' [gym]' : ''}: ${h.doneToday ? 'hecho' : 'pendiente'}, racha ${h.streak}, ${h.thisWeek}/${h.plannedThisWeek} esta semana`))}.`,
    `  Contenido próximos 7 días: grabar ${list(t.record.map((p) => `«${p.title}» ${p.date}`))}; editar ${list(t.edit.map((p) => `«${p.title}» ${p.date}`))}; publicar ${list(t.publish.map((p) => `«${p.title}» ${p.date}${p.time ? ' ' + p.time : ''}`))}.`,
    `  Eventos de hoy: ${list(t.events.map((e) => `${e.start ?? ''} ${e.title}`.trim()))}. Ideas sin revisar: ${t.ideasInbox}.`,
  ].join('\n');
}

// ---------- avisos proactivos (gym, publicaciones, tareas con aviso) ----------

export interface Nudge {
  key: string;
  title: string;
  text: string;
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const minus = (time: string, min: number) => {
  const [h, m] = time.split(':').map(Number);
  const t = h * 60 + m - min;
  return t < 0 ? '00:00' : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Avisos que tocan ahora (cada uno solo una vez). Se llama cada 30 s. */
export function dueNudges(now = new Date()): Nudge[] {
  if (!connected()) return [];
  const d = dayStr(now);
  const nowMin = minutesOf(hhmm(now));
  // Solo si la hora del aviso fue hace menos de 45 min (si enciendes el PC tarde, no te llueven avisos viejos).
  const fresh = (time: string) => nowMin >= minutesOf(time) && nowMin - minutesOf(time) < 45;
  const out: Nudge[] = [];
  for (const h of all('habits')) {
    if (h.archived || !h.reminderTime || !TIME.test(h.reminderTime)) continue;
    const s = habitStats(h, now);
    if (!s.scheduledToday || s.todayDone || !fresh(h.reminderTime)) continue;
    const gym = isGym(h);
    out.push({
      key: `habit:${h.id}:${d}`,
      title: gym ? '💪 Hoy toca gym' : `✨ ${h.name}`,
      text: gym
        ? `Hoy toca ${h.name}. ${s.streak > 1 ? `Llevas ${s.streak} seguidos: no rompas la racha.` : '¡A por ello!'}`
        : `Te toca: ${h.name}.${s.streak > 1 ? ` Racha de ${s.streak}.` : ''}`,
    });
  }
  for (const p of all('projects')) {
    if (p.stage === 'published' || p.publishDate !== d || !p.publishTime || !TIME.test(p.publishTime)) continue;
    if (!fresh(minus(p.publishTime, 30))) continue;
    out.push({ key: `publish:${p.id}:${d}:${p.publishTime}`, title: '🎬 Publicación en 30 minutos', text: `A las ${p.publishTime} publicas «${p.title}».` });
  }
  for (const t of all('tasks')) {
    if (t.status === 'done' || t.dueDate !== d || !t.dueTime || t.reminder == null || !TIME.test(t.dueTime)) continue;
    if (!fresh(minus(t.dueTime, Number(t.reminder) || 0))) continue;
    out.push({ key: `task:${t.id}:${d}:${t.dueTime}`, title: '✅ Tarea', text: `${t.title} — a las ${t.dueTime}.` });
  }
  for (const e of all('events')) {
    if (e.date !== d || !e.startTime || e.reminder == null || !TIME.test(e.startTime)) continue;
    if (!fresh(minus(e.startTime, Number(e.reminder) || 0))) continue;
    out.push({ key: `event:${e.id}:${d}:${e.startTime}`, title: '📅 En tu calendario', text: `${e.title} a las ${e.startTime}.` });
  }
  const fire = out.filter((n) => !cache.nudged[n.key]);
  if (fire.length) {
    const cutoff = Date.now() - 3 * 86_400_000;
    for (const [k, at] of Object.entries(cache.nudged)) if (at < cutoff) delete cache.nudged[k];
    for (const n of fire) cache.nudged[n.key] = Date.now();
    save();
  }
  return fire;
}
