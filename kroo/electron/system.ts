// Acciones de sistema que KROO puede hacer por ti: abrir webs y apps, estado del PC y el tiempo.
import { app, shell } from 'electron';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';

// ---------- webs ----------

const SEARCH: Record<string, string> = {
  google: 'https://www.google.com/search?q=',
  youtube: 'https://www.youtube.com/results?search_query=',
  maps: 'https://www.google.com/maps/search/',
  wikipedia: 'https://es.wikipedia.org/w/index.php?search=',
  amazon: 'https://www.amazon.es/s?k=',
  spotify: 'https://open.spotify.com/search/',
};

export async function openWebsite(input: { url?: string; query?: string; site?: string }) {
  let url = (input.url ?? '').trim();
  if (!url && input.query) {
    const base = SEARCH[(input.site ?? 'google').toLowerCase()] ?? SEARCH.google;
    url = base + encodeURIComponent(input.query.trim());
  }
  if (!url) return { ok: false, error: 'Falta la dirección o lo que hay que buscar.' };
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('protocolo');
    await shell.openExternal(u.toString());
    return { ok: true, opened: u.toString() };
  } catch {
    return { ok: false, error: 'No es una dirección web válida.' };
  }
}

// ---------- apps ----------

// Apps de Windows que se abren con su propio esquema (sin buscar accesos directos).
const BUILTIN: Record<string, string> = {
  ajustes: 'ms-settings:',
  configuracion: 'ms-settings:',
  configuración: 'ms-settings:',
  settings: 'ms-settings:',
  calculadora: 'calculator:',
  calculator: 'calculator:',
  calendario: 'outlookcal:',
  correo: 'outlookmail:',
  mail: 'outlookmail:',
  fotos: 'ms-photos:',
  reloj: 'ms-clock:',
  alarmas: 'ms-clock:',
  tienda: 'ms-windows-store:',
  'microsoft store': 'ms-windows-store:',
  mapas: 'bingmaps:',
  wifi: 'ms-settings:network-wifi',
  bluetooth: 'ms-settings:bluetooth',
  sonido: 'ms-settings:sound',
  pantalla: 'ms-settings:display',
  'windows update': 'ms-settings:windowsupdate',
  spotify: 'spotify:',
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.(lnk|url|exe)$/, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Accesos directos del menú Inicio (todos los usuarios y el tuyo). */
function startMenuShortcuts(): { name: string; path: string }[] {
  if (process.platform !== 'win32') return [];
  const roots = [
    join(process.env.ProgramData ?? 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    join(app.getPath('desktop')),
  ];
  const out: { name: string; path: string }[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || !existsSync(dir)) return;
    let items: string[] = [];
    try {
      items = readdirSync(dir);
    } catch {
      return;
    }
    for (const it of items) {
      const p = join(dir, it);
      try {
        const st = statSync(p);
        if (st.isDirectory()) walk(p, depth + 1);
        else if (/\.(lnk|url)$/i.test(it)) out.push({ name: it, path: p });
      } catch {
        /* ignorar */
      }
    }
  };
  roots.forEach((r) => walk(r, 0));
  return out;
}

function score(query: string, name: string): number {
  const q = norm(query);
  const n = norm(name);
  if (!q || !n) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (n.split(' ').includes(q)) return 70;
  if (n.includes(q)) return 60;
  const words = q.split(' ');
  const hits = words.filter((w) => w.length > 1 && n.includes(w)).length;
  return hits ? (hits / words.length) * 50 : 0;
}

export async function openApp(input: { name: string }) {
  const name = (input.name ?? '').trim();
  if (!name) return { ok: false, error: 'Falta el nombre de la app.' };
  if (process.platform !== 'win32') return { ok: false, error: 'Abrir apps solo funciona en Windows.' };
  const builtin = BUILTIN[name.toLowerCase()] ?? BUILTIN[norm(name)];
  const shortcuts = startMenuShortcuts();
  const best = shortcuts
    .map((s) => ({ ...s, score: score(name, s.name) }))
    .filter((s) => s.score > 0 && !/uninstall|desinstal/i.test(s.name))
    .sort((a, b) => b.score - a.score)[0];
  if (best && best.score >= 60) {
    const err = await shell.openPath(best.path);
    if (!err) return { ok: true, opened: best.name.replace(/\.(lnk|url)$/i, '') };
  }
  if (builtin) {
    try {
      await shell.openExternal(builtin);
      return { ok: true, opened: name };
    } catch {
      /* sigue */
    }
  }
  if (best) {
    const err = await shell.openPath(best.path);
    if (!err) return { ok: true, opened: best.name.replace(/\.(lnk|url)$/i, '') };
  }
  return { ok: false, error: `No encuentro ninguna app llamada «${name}» en el menú Inicio.` };
}

// ---------- estado del PC ----------

function cpuSnapshot() {
  return os.cpus().map((c) => {
    const t = c.times;
    return { idle: t.idle, total: t.user + t.nice + t.sys + t.idle + t.irq };
  });
}

export async function systemStatus() {
  const a = cpuSnapshot();
  await new Promise((r) => setTimeout(r, 400));
  const b = cpuSnapshot();
  let idle = 0;
  let total = 0;
  a.forEach((x, i) => {
    idle += b[i].idle - x.idle;
    total += b[i].total - x.total;
  });
  const cpu = total > 0 ? Math.round((1 - idle / total) * 100) : 0;
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  let disk: { freeGB: number; totalGB: number } | null = null;
  try {
    const root = process.platform === 'win32' ? (process.env.SystemDrive ?? 'C:') + '\\' : '/';
    const s = await statfs(root);
    disk = { freeGB: Math.round(((s.bavail * s.bsize) / 1e9) * 10) / 10, totalGB: Math.round(((s.blocks * s.bsize) / 1e9) * 10) / 10 };
  } catch {
    /* sin datos de disco */
  }
  const up = os.uptime();
  return {
    cpuPercent: cpu,
    cpuModel: os.cpus()[0]?.model?.trim() ?? '',
    cores: os.cpus().length,
    memory: { usedGB: Math.round(((totalMem - freeMem) / 1e9) * 10) / 10, totalGB: Math.round((totalMem / 1e9) * 10) / 10, percent: Math.round((1 - freeMem / totalMem) * 100) },
    disk,
    uptime: `${Math.floor(up / 3600)} h ${Math.floor((up % 3600) / 60)} min`,
    os: `${os.type()} ${os.release()}`,
    computer: os.hostname(),
  };
}

// ---------- el tiempo (Open-Meteo, sin clave) ----------

const WMO: Record<number, string> = {
  0: 'despejado',
  1: 'mayormente despejado',
  2: 'parcialmente nublado',
  3: 'nublado',
  45: 'niebla',
  48: 'niebla con escarcha',
  51: 'llovizna débil',
  53: 'llovizna',
  55: 'llovizna intensa',
  61: 'lluvia débil',
  63: 'lluvia',
  65: 'lluvia fuerte',
  71: 'nieve débil',
  73: 'nieve',
  75: 'nieve fuerte',
  80: 'chubascos',
  81: 'chubascos fuertes',
  82: 'chubascos violentos',
  95: 'tormenta',
  96: 'tormenta con granizo',
  99: 'tormenta fuerte con granizo',
};

export async function weather(input: { city?: string }, fallbackCity: string) {
  const city = (input.city || fallbackCity || '').trim();
  if (!city) return { ok: false, error: 'No sé tu ciudad. Puedes decírmela o ponerla en Ajustes.' };
  try {
    const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=es&format=json`).then((r) => r.json());
    const place = g?.results?.[0];
    if (!place) return { ok: false, error: `No encuentro la ciudad «${city}».` };
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto';
    const w = await fetch(url).then((r) => r.json());
    const days = (w.daily?.time ?? []).map((d: string, i: number) => ({
      date: d,
      summary: WMO[w.daily.weather_code[i]] ?? 'variable',
      max: Math.round(w.daily.temperature_2m_max[i]),
      min: Math.round(w.daily.temperature_2m_min[i]),
      rainChance: w.daily.precipitation_probability_max?.[i] ?? null,
    }));
    return {
      ok: true,
      place: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
      now: {
        temperature: Math.round(w.current.temperature_2m),
        feelsLike: Math.round(w.current.apparent_temperature),
        humidity: w.current.relative_humidity_2m,
        wind: Math.round(w.current.wind_speed_10m),
        summary: WMO[w.current.weather_code] ?? 'variable',
      },
      days,
    };
  } catch {
    return { ok: false, error: 'No he podido consultar el tiempo (¿hay conexión a internet?).' };
  }
}
