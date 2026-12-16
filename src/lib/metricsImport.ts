/* Metrics files → Analytics: the exports of TikTok Studio, YouTube Studio and Meta Business Suite (Instagram), as
   CSV, Excel (.xlsx) or YouTube's .zip. It guesses which column is which (in Spanish, English or Portuguese) and turns
   each row into a post with its numbers. Importing the same file twice updates the posts instead of duplicating them.
   (Same reader as KROO on the computer.) */
import { strFromU8, unzipSync, type Unzipped } from 'fflate';
import { $t } from './i18n';
import { useStore } from './store';
import type { AnalyticsRecord, FormatId } from './types';
import { nowISO } from './utils';

export type Field = 'externalId' | 'title' | 'url' | 'date' | 'views' | 'likes' | 'comments' | 'shares' | 'saves' | 'reach' | 'followersGained' | 'duration' | 'type';
export type Network = 'tiktok' | 'instagram' | 'youtube' | '';
export interface Table {
  name: string;
  head: string[];
  rows: string[][];
}
export interface Parsed {
  file: string;
  table: Table;
  mapping: Partial<Record<Field, number>>;
  network: Network;
  /** ¿Las fechas 03/04/2026 son día/mes (true) o mes/día (false)? */
  dmy: boolean;
}
export interface MetricRow {
  title: string;
  platformId: string;
  publishedDate: string;
  publishedTime?: string;
  format?: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  reach: number;
  followersGained: number;
  externalId?: string;
  url?: string;
}

export const FIELD_LABEL = (): Record<Field, string> => ({
  title: $t('Title'),
  date: $t('Publish date'),
  views: $t('Views'),
  likes: $t('Likes'),
  comments: $t('Comments'),
  shares: $t('Shares'),
  saves: $t('Saves'),
  reach: $t('Reach'),
  followersGained: $t('Followers gained'),
  externalId: $t('Post id'),
  url: $t('Link'),
  duration: $t('Duration'),
  type: $t('Type'),
});
export const FIELDS: Field[] = ['title', 'date', 'views', 'likes', 'comments', 'shares', 'saves', 'reach', 'followersGained', 'externalId', 'url', 'duration', 'type'];
export const NETWORK_LABEL: Record<Exclude<Network, ''>, string> = { tiktok: 'TikTok', instagram: 'Instagram (Meta Business Suite)', youtube: 'YouTube Studio' };

export const normText = (s: string) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .trim();

// Nombres de columna conocidos (ya normalizados). El orden importa: los primeros pesan más.
const SYN: Record<Field, string[]> = {
  externalId: ['post id', 'id de la publicacion', 'identificador de la publicacion', 'id del post', 'video id', 'id del video', 'id de video', 'media id', 'content', 'contenido', 'id'],
  title: ['video title', 'titulo del video', 'title', 'titulo', 'description', 'descripcion', 'caption', 'pie de foto', 'video description', 'descripcion del video', 'texto', 'post', 'publicacion', 'name', 'nombre'],
  url: ['permalink', 'enlace permanente', 'video link', 'enlace del video', 'post link', 'enlace de la publicacion', 'link', 'enlace', 'url'],
  date: ['publish time', 'video publish time', 'hora de publicacion', 'hora de publicacion del video', 'post time', 'fecha de publicacion', 'publish date', 'date posted', 'published', 'publicado', 'create time', 'posted', 'fecha', 'date', 'time', 'hora'],
  views: ['views', 'visualizaciones', 'video views', 'visualizaciones del video', 'total views', 'total de visualizaciones', 'reproducciones', 'vistas', 'plays', 'impressions', 'impresiones'],
  likes: ['likes', 'me gusta', 'total likes', 'likes and reactions', 'me gusta y reacciones', 'reactions', 'reacciones', 'hearts'],
  comments: ['comments', 'comentarios', 'total comments', 'comments added', 'comentarios anadidos', 'comentarios agregados'],
  shares: ['shares', 'compartidos', 'veces compartido', 'veces que se ha compartido', 'total shares', 'compartido', 'shared'],
  saves: ['saves', 'guardados', 'veces guardado', 'veces que se ha guardado', 'total saves', 'favorites', 'favoritos', 'add to favorites', 'guardado'],
  reach: ['reach', 'alcance', 'accounts reached', 'cuentas alcanzadas'],
  followersGained: ['follows', 'seguimientos', 'subscribers', 'suscriptores', 'subscribers gained', 'suscriptores obtenidos', 'followers gained', 'new followers', 'nuevos seguidores', 'seguidores ganados', 'seguidores', 'followers'],
  duration: ['duration', 'duracion', 'duration sec', 'duracion s', 'duracion segundos', 'video duration', 'duracion del video'],
  type: ['post type', 'tipo de publicacion', 'media type', 'tipo de contenido', 'tipo', 'type', 'formato', 'format'],
};
// Columnas que parecen pero no son (tiempo de visualización, tasas, la cuenta…).
const NOT = /\b(account|cuenta|perfil|profile|average|promedio|media de|watch|tiempo de visualizacion|rate|tasa|porcentaje|unique|unicos|ctr|click|clic|duracion media|thumbnail|miniatura|%)\b|%/;
const NOT_FOR_DURATION = /\b(account|cuenta|average|promedio|media)\b/;

function score(field: Field, header: string): number {
  const h = normText(header);
  if (!h) return 0;
  if (field === 'duration' ? NOT_FOR_DURATION.test(h) : NOT.test(h)) return 0;
  const list = SYN[field];
  let best = 0;
  list.forEach((syn, i) => {
    const w = 1 - i / (list.length * 2); // los primeros sinónimos pesan algo más
    if (h === syn) best = Math.max(best, 3 * w);
    else if (syn.length >= 5 && new RegExp(`(^| )${syn}( |$)`).test(h)) best = Math.max(best, 2 * w);
  });
  return best;
}

/** Qué columna es cada cosa: el mejor emparejamiento sin repetir columnas. */
export function guessMapping(head: string[]): Partial<Record<Field, number>> {
  const pairs: { f: Field; c: number; s: number }[] = [];
  for (const f of FIELDS) head.forEach((h, c) => {
    const s = score(f, h);
    if (s > 0) pairs.push({ f, c, s });
  });
  pairs.sort((a, b) => b.s - a.s);
  const out: Partial<Record<Field, number>> = {};
  const used = new Set<number>();
  for (const p of pairs) {
    if (out[p.f] !== undefined || used.has(p.c)) continue;
    out[p.f] = p.c;
    used.add(p.c);
  }
  return out;
}
const headerScore = (row: string[]) => Object.keys(guessMapping(row)).length;

// ---------- leer el archivo ----------

function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  if (b.length > 3 && b[1] === 0 && b[3] === 0) return new TextDecoder('utf-16le').decode(b);
  const t = new TextDecoder('utf-8').decode(b).replace(/^﻿/, '');
  // Algunos Excel guardan el CSV en Windows-1252: si salen muchos «�», se lee así.
  const bad = (t.match(/�/g) ?? []).length;
  return bad > 2 ? new TextDecoder('windows-1252').decode(b) : t;
}

export function parseCsv(text: string): string[][] {
  let src = text;
  let sep = '';
  const hint = src.match(/^sep=(.)\r?\n/i);
  if (hint) {
    sep = hint[1];
    src = src.slice(hint[0].length);
  }
  if (!sep) {
    const first = src.split(/\r?\n/, 1)[0] ?? '';
    const n = (c: string) => first.split(c).length - 1;
    sep = ['\t', ';', ','].reduce((a, c) => (n(c) > n(a) ? c : a), ',');
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Número de serie de Excel (días desde 1899-12-30) → «AAAA-MM-DD HH:MM». */
function excelDate(v: number): string {
  const d = new Date(Math.round((v - 25569) * 86400000));
  const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const hm = d.getUTCHours() || d.getUTCMinutes() ? ` ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : '';
  return day + hm;
}

function readXlsx(files: Unzipped): Table[] {
  const xml = (p: string) => (files[p] ? new DOMParser().parseFromString(strFromU8(files[p]), 'application/xml') : null);
  const wb = xml('xl/workbook.xml');
  const rels = xml('xl/_rels/workbook.xml.rels');
  if (!wb) return [];
  const strings = [...(xml('xl/sharedStrings.xml')?.getElementsByTagName('si') ?? [])].map((si) =>
    [...si.getElementsByTagName('t')].map((t) => t.textContent ?? '').join(''),
  );
  // Estilos de fecha: formatos 14–22 y 45–47, o uno propio con d/m/a.
  const styles = xml('xl/styles.xml');
  const custom = new Map<number, string>();
  for (const f of styles?.getElementsByTagName('numFmt') ?? []) custom.set(Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') ?? '');
  const xfs = [...(styles?.getElementsByTagName('cellXfs')[0]?.getElementsByTagName('xf') ?? [])].map((x) => Number(x.getAttribute('numFmtId') ?? 0));
  const isDateFmt = (id: number) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (custom.has(id) && /[dmy]/i.test(custom.get(id)!.replace(/"[^"]*"|\[[^\]]*\]/g, '')));
  const out: Table[] = [];
  for (const sh of [...wb.getElementsByTagName('sheet')].slice(0, 12)) {
    const rid = sh.getAttribute('r:id');
    const target = [...(rels?.getElementsByTagName('Relationship') ?? [])].find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
    if (!target) continue;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const doc = xml(path);
    if (!doc) continue;
    const rows: string[][] = [];
    for (const r of doc.getElementsByTagName('row')) {
      const row: string[] = [];
      let next = 0;
      for (const c of r.getElementsByTagName('c')) {
        const ref = c.getAttribute('r') ?? '';
        const letters = ref.replace(/\d+/g, '');
        let col = next;
        if (letters) {
          col = 0;
          for (const ch of letters) col = col * 26 + (ch.charCodeAt(0) - 64);
          col -= 1;
        }
        next = col + 1;
        const t = c.getAttribute('t');
        const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
        let val = '';
        if (t === 's') val = strings[Number(v)] ?? '';
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent ?? '').join('');
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else {
          val = v;
          const s = Number(c.getAttribute('s') ?? -1);
          if (v && s >= 0 && isDateFmt(xfs[s] ?? 0) && Number.isFinite(Number(v))) val = excelDate(Number(v));
        }
        while (row.length < col) row.push('');
        row[col] = val;
      }
      if (row.some((x) => String(x).trim() !== '')) rows.push(row);
    }
    out.push({ name: sh.getAttribute('name') ?? 'Sheet', head: [], rows });
  }
  return out;
}

/** La tabla buena: la fila de títulos es la que más columnas conocidas tiene (en las 12 primeras). */
function shape(name: string, rows: string[][]): Table & { score: number } {
  let hi = 0;
  let best = -1;
  rows.slice(0, 12).forEach((r, i) => {
    const s = headerScore(r);
    if (s > best) {
      best = s;
      hi = i;
    }
  });
  const head = (rows[hi] ?? []).map((h) => String(h).trim());
  return { name, head, rows: rows.slice(hi + 1), score: Math.max(0, best) };
}

const MAX_BYTES = 25 * 1024 * 1024;

/** Lee un archivo y devuelve su tabla de publicaciones, o un error en castellano. */
export async function readMetricsFile(file: File): Promise<Parsed> {
  if (file.size > MAX_BYTES) throw new Error($t('The file is too large (25 MB at most).'));
  const buf = new Uint8Array(await file.arrayBuffer());
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  const candidates: (Table & { score: number })[] = [];
  if (isZip) {
    let files: Unzipped;
    try {
      files = unzipSync(buf, { filter: (f) => f.originalSize < MAX_BYTES && /\.(xml|rels|csv|tsv|txt)$/i.test(f.name) });
    } catch {
      throw new Error($t('KROOPY can’t open that compressed file.'));
    }
    if (files['xl/workbook.xml']) for (const t of readXlsx(files)) candidates.push(shape(t.name, t.rows));
    else
      for (const [name, data] of Object.entries(files))
        if (/\.(csv|tsv|txt)$/i.test(name)) {
          const t = shape(name.split('/').pop() ?? name, parseCsv(decode(data)));
          // En el .zip de YouTube vale «Table data» / «Datos de la tabla»; «Chart data» es día a día.
          if (/table|tabla/i.test(name)) t.score += 3;
          if (/chart|grafic|total/i.test(name)) t.score -= 3;
          candidates.push(t);
        }
  } else candidates.push(shape(file.name, parseCsv(decode(buf))));
  candidates.sort((a, b) => b.score - a.score);
  const table = candidates[0];
  if (!table || table.score < 2 || !table.rows.length)
    throw new Error($t('There’s no table of posts in that file. Use the content export of TikTok Studio, YouTube Studio (Analytics → Advanced mode → Export) or Meta Business Suite (Insights → Content → Export).'));
  const mapping = guessMapping(table.head);
  if (mapping.views === undefined && mapping.likes === undefined && mapping.reach === undefined)
    throw new Error($t('That file has no views or likes per post. Export the content table (video by video), not the summary.'));
  const { name: _n, score: _s, ...tbl } = table;
  return { file: file.name, table: { ...tbl, name: table.name }, mapping, network: detectNetwork(file.name, table, mapping), dmy: guessDmy(table, mapping) };
}

// ---------- red, fechas y números ----------

export function detectNetwork(fileName: string, t: Table, m: Partial<Record<Field, number>>): Network {
  const sample = t.rows.slice(0, 40);
  const urls = m.url !== undefined ? sample.map((r) => r[m.url!] ?? '').join(' ') : '';
  if (/tiktok\.com/i.test(urls)) return 'tiktok';
  if (/instagram\.com/i.test(urls)) return 'instagram';
  if (/youtube\.com|youtu\.be/i.test(urls)) return 'youtube';
  const types = m.type !== undefined ? sample.map((r) => r[m.type!] ?? '').join(' ') : '';
  if (/\bIG\b|reel|historia|story|carrusel|carousel/i.test(types)) return 'instagram';
  const h = t.head.map(normText).join('|');
  if (/watch time|tiempo de visualizacion|impressions click|porcentaje de clics|video publish time|hora de publicacion del video/.test(h)) return 'youtube';
  if (m.externalId !== undefined && /^(content|contenido)$/.test(normText(t.head[m.externalId]))) return 'youtube';
  if (/account username|nombre de usuario de la cuenta|permalink|enlace permanente|post type|tipo de publicacion/.test(h)) return 'instagram';
  if (/tiktok/i.test(fileName)) return 'tiktok';
  if (/youtube|\byt\b/i.test(fileName)) return 'youtube';
  if (/instagram|\big\b|meta|business/i.test(fileName)) return 'instagram';
  if (/video link|enlace del video|total likes/.test(h)) return 'tiktok';
  return '';
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/;
function guessDmy(t: Table, m: Partial<Record<Field, number>>): boolean {
  if (m.date !== undefined)
    for (const r of t.rows.slice(0, 300)) {
      const x = String(r[m.date] ?? '').trim().match(NUMERIC_DATE);
      if (!x) continue;
      if (Number(x[1]) > 12) return true;
      if (Number(x[2]) > 12) return false;
    }
  // Sin pistas: si los títulos de las columnas están en castellano, día/mes; si no, mes/día (formato de EE. UU.).
  return /publicacion|visualizaciones|comentarios|compartid|fecha|titulo|alcance|me gusta|suscriptores/.test(t.head.map(normText).join('|'));
}

const MONTHS: Record<string, number> = {
  jan: 1, ene: 1, january: 1, enero: 1, feb: 2, february: 2, febrero: 2, mar: 3, march: 3, marzo: 3, apr: 4, abr: 4, april: 4, abril: 4,
  may: 5, mayo: 5, jun: 6, june: 6, junio: 6, jul: 7, july: 7, julio: 7, aug: 8, ago: 8, august: 8, agosto: 8, sep: 9, sept: 9, set: 9,
  september: 9, septiembre: 9, setiembre: 9, oct: 10, october: 10, octubre: 10, nov: 11, november: 11, noviembre: 11, dec: 12, dic: 12, december: 12, diciembre: 12,
};
const okDay = (y: number, m: number, d: number) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
const local = (d: Date) => ({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` });

function clock(h: string | undefined, mi: string | undefined, ap?: string): string | undefined {
  if (h === undefined || mi === undefined) return undefined;
  let hh = Number(h);
  const pm = ap && /p/i.test(ap);
  if (ap && /[ap]/i.test(ap)) hh = (hh % 12) + (pm ? 12 : 0);
  return hh <= 23 && Number(mi) <= 59 ? `${pad(hh)}:${pad(Number(mi))}` : undefined;
}

/** Fecha (y hora, si viene) en casi cualquier formato de las exportaciones. */
export function parseDate(raw: string, dmy: boolean): { date: string; time?: string } | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  // ISO, con zona → hora local
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?/);
  if (m) {
    if (m[6]) {
      const d = new Date(s.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
      if (!Number.isNaN(d.getTime())) return local(d);
    }
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return okDay(y, mo, d) ? { date: `${y}-${pad(mo)}-${pad(d)}`, time: clock(m[4], m[5]) } : null;
  }
  // 03/04/2026 18:30 (o 3.4.26, 03-04-2026 6:30 PM)
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[,\sT]+(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s?m\.?)?)?/i);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    const [d, mo] = dmy ? [a, b] : [b, a];
    return okDay(y, mo, d) ? { date: `${y}-${pad(mo)}-${pad(d)}`, time: clock(m[4], m[5], m[6]) } : null;
  }
  const n = normText(s).replace(/\bde\b/g, ' ').replace(/\s+/g, ' ');
  // 1 dic 2026 · 1 de diciembre de 2026, 18:30
  m = n.match(/^(?:[a-z]+ )?(\d{1,2}) ([a-z]+) (\d{4})(?: (\d{1,2}) (\d{2})(?: \d{2})?(?: ([ap] ?m))?)?/);
  if (m && MONTHS[m[2]]) {
    const [y, mo, d] = [Number(m[3]), MONTHS[m[2]], Number(m[1])];
    return okDay(y, mo, d) ? { date: `${y}-${pad(mo)}-${pad(d)}`, time: clock(m[4], m[5], m[6]) } : null;
  }
  // Dec 1, 2026 · December 1 2026 6:30 PM
  m = n.match(/^(?:[a-z]+ )?([a-z]+) (\d{1,2}) (\d{4})(?: (\d{1,2}) (\d{2})(?: \d{2})?(?: ([ap] ?m))?)?/);
  if (m && MONTHS[m[1]]) {
    const [y, mo, d] = [Number(m[3]), MONTHS[m[1]], Number(m[2])];
    return okDay(y, mo, d) ? { date: `${y}-${pad(mo)}-${pad(d)}`, time: clock(m[4], m[5], m[6]) } : null;
  }
  // Marca de tiempo Unix o número de serie de Excel
  if (/^\d{10}(\d{3})?$/.test(s)) return local(new Date(s.length === 13 ? Number(s) : Number(s) * 1000));
  if (/^\d{5}(\.\d+)?$/.test(s) && Number(s) > 36000 && Number(s) < 80000) return parseDate(excelDate(Number(s)), true);
  return null;
}

/** «1.234», «1,234», «1,2 mil», «3.4M», «12K»… → número entero. */
export function parseNum(raw: string): number {
  let s = String(raw ?? '').trim().toLowerCase().replace(/[\s  ]/g, '');
  if (!s || /^[-—–]$/.test(s)) return 0;
  let mult = 1;
  const suf = s.match(/(k|mil|mill|millones|m|b)$/);
  if (suf) {
    mult = ({ k: 1e3, mil: 1e3, m: 1e6, mill: 1e6, millones: 1e6, b: 1e9 } as Record<string, number>)[suf[1]];
    s = s.slice(0, -suf[1].length);
  }
  s = s.replace(/[^0-9.,]/g, '');
  const dot = s.lastIndexOf('.');
  const comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    const dec = dot > comma ? '.' : ',';
    s = s.split(dec === '.' ? ',' : '.').join('').replace(dec, '.');
  } else if (dot >= 0 || comma >= 0) {
    const parts = s.split(dot >= 0 ? '.' : ',');
    s = parts.length > 2 || (parts[1]?.length === 3 && mult === 1) ? parts.join('') : parts.join('.');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.max(0, Math.round(n * mult)) : 0;
}

/** «0:45», «12:03», «1:02:03», «45», «45 s» → segundos. */
export function parseDuration(raw: string): number | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^\d+(:\d{1,2}){1,2}$/.test(s)) return s.split(':').reduce((a, x) => a * 60 + Number(x), 0);
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function idFromUrl(url: string): string | undefined {
  return (
    url.match(/tiktok\.com\/.*\/video\/(\d+)/)?.[1] ??
    url.match(/youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=)([\w-]{6,})/)?.[1] ??
    url.match(/youtu\.be\/([\w-]{6,})/)?.[1] ??
    url.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/)?.[1]
  );
}

const TOTAL = /^(total|totales|totals|suma|sum)$/;

/**
 * Convierte la tabla en publicaciones. `platform` es una plataforma de KROOPY o «auto»
 * (TikTok → tiktok; Instagram → Reels o Historias según el tipo; YouTube → Shorts si dura ≤ 3 min o el enlace es /shorts/).
 */
export function toRows(p: Parsed, platform: string, known: string[]): { rows: MetricRow[]; skipped: number; needsPlatform: boolean; moved: { from: string; to: string; n: number }[] } {
  const m = p.mapping;
  const cell = (r: string[], f: Field) => (m[f] !== undefined ? String(r[m[f]!] ?? '').trim() : '');
  const has = (id: string) => known.includes(id);
  const rows: MetricRow[] = [];
  let skipped = 0;
  let needsPlatform = false;
  const moved = new Map<string, { from: string; to: string; n: number }>();
  for (const r of p.table.rows) {
    const title = cell(r, 'title').replace(/\s+/g, ' ');
    const rawId = cell(r, 'externalId');
    if (TOTAL.test(normText(rawId)) || TOTAL.test(normText(title)) || TOTAL.test(normText(r[0] ?? ''))) {
      skipped++;
      continue;
    }
    const when = parseDate(cell(r, 'date'), p.dmy);
    if (!when || (!title && !rawId)) {
      skipped++;
      continue;
    }
    const url = /^https?:\/\//i.test(cell(r, 'url')) ? cell(r, 'url') : undefined;
    const externalId = (/^[\w-]{5,}$/.test(rawId) ? rawId : undefined) ?? (url ? idFromUrl(url) : undefined);
    const type = normText(cell(r, 'type'));
    const secs = parseDuration(cell(r, 'duration'));
    let platformId = platform;
    let format: string | undefined;
    if (/story|historia/.test(type)) format = 'story';
    else if (/carousel|carrusel|secuencia|album/.test(type)) format = 'carousel';
    else if (/image|imagen|photo|foto/.test(type)) format = 'photo';
    else if (/live|directo/.test(type)) format = 'live';
    if (platform === 'auto') {
      if (p.network === 'tiktok') platformId = 'tiktok';
      else if (p.network === 'instagram') platformId = format === 'story' ? 'ig_stories' : 'ig_reels';
      else if (p.network === 'youtube') platformId = (url && /\/shorts\//.test(url)) || (secs !== null && secs <= 180) ? 'yt_shorts' : 'yt_long';
      else {
        needsPlatform = true;
        platformId = '';
      }
    }
    if (!format) format = platformId === 'yt_long' ? 'horizontal' : platformId === 'ig_stories' ? 'story' : 'vertical';
    if (platformId && !has(platformId)) {
      // Si en tu KROOPY no está esa plataforma (p. ej. quitaste «YouTube»), va a la que tengas de la misma red.
      const from = platformId;
      const net = platformId.startsWith('ig') ? 'ig' : platformId.startsWith('yt') ? 'yt' : platformId;
      platformId = known.find((k) => k.startsWith(net)) ?? '';
      if (!platformId) needsPlatform = true;
      else {
        const k = `${from}>${platformId}`;
        moved.set(k, { from, to: platformId, n: (moved.get(k)?.n ?? 0) + 1 });
      }
    }
    rows.push({
      title: title || (url ?? rawId),
      platformId,
      publishedDate: when.date,
      publishedTime: when.time,
      format,
      views: parseNum(cell(r, 'views')),
      likes: parseNum(cell(r, 'likes')),
      comments: parseNum(cell(r, 'comments')),
      shares: parseNum(cell(r, 'shares')),
      saves: parseNum(cell(r, 'saves')),
      reach: parseNum(cell(r, 'reach')),
      followersGained: parseNum(cell(r, 'followersGained')),
      externalId,
      url,
    });
  }
  return { rows, skipped, needsPlatform, moved: [...moved.values()] };
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
const NET: Record<string, string> = { tiktok: 'tiktok', ig_reels: 'instagram', ig_stories: 'instagram', yt_shorts: 'youtube', yt_long: 'youtube' };
const normId = (s: string) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** El mismo id que usa KROOPY (`red-idDelPost`), para que importar dos veces actualice en vez de duplicar. */
export function metricId(m: Pick<MetricRow, 'platformId' | 'externalId' | 'title' | 'publishedDate'>): string {
  const net = NET[m.platformId] ?? m.platformId;
  const ext = String(m.externalId ?? '').replace(/[^A-Za-z0-9_-]/g, '');
  if (ext) return `${net}-${ext}`.slice(0, 120);
  return `import-${net}-${hash(`${normId(m.title)}|${m.publishedDate}`)}`.replace(/[^A-Za-z0-9_-]/g, '');
}

/* ── into KROOPY ── */
const FORMAT_IDS = ['vertical', 'horizontal', 'carousel', 'photo', 'story', 'live'];
const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 1e12) : 0);
const SOURCE: Record<string, AnalyticsRecord['source']> = { tiktok: 'tiktok', instagram: 'instagram', youtube: 'youtube' };

/** Which rows are new and which update a post already in Analytics. */
export function preview(rows: MetricRow[]) {
  const have = new Set(useStore.getState().analytics.map((a) => a.id));
  let fresh = 0;
  for (const r of rows) if (r.platformId && !have.has(metricId(r))) fresh++;
  return { fresh, updates: rows.filter((r) => r.platformId).length - fresh };
}

/** Saves (or updates) the posts in Analytics in one go; keeps the category and video they were already linked to. */
export function importAnalytics(rows: MetricRow[]): { created: number; updated: number; linked: number; skipped: number } {
  const st = useStore.getState();
  const known = new Set(st.settings.platforms.map((p) => p.id));
  const byId = new Map(st.analytics.map((a) => [a.id, a]));
  const projects = st.projects.filter((p) => !p.demo);
  const out = { created: 0, updated: 0, linked: 0, skipped: 0 };
  const now = nowISO();
  const changed = new Map<string, AnalyticsRecord>();
  for (const m of rows.slice(0, 5000)) {
    const title = String(m.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.publishedDate) || !known.has(m.platformId) || (!title && !m.externalId)) {
      out.skipped++;
      continue;
    }
    const url = m.url && /^https?:\/\/\S+$/i.test(m.url) ? m.url.slice(0, 500) : undefined;
    const externalId = String(m.externalId ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100) || undefined;
    const id = metricId({ ...m, title, externalId });
    const prev = changed.get(id) ?? byId.get(id);
    let projectId = prev?.projectId;
    if (!projectId && title.length >= 6) {
      const n = normId(title);
      const hit = projects.find((p) => {
        const t = normId(p.title);
        return t.length >= 6 && (t === n || (t.length >= 12 && n.includes(t)) || (n.length >= 12 && t.includes(n)));
      });
      if (hit) {
        projectId = hit.id;
        out.linked++;
      }
    }
    const project = projectId ? projects.find((p) => p.id === projectId) : undefined;
    const rec: AnalyticsRecord = {
      ...(prev ?? {}),
      id,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      title: title || prev?.title || $t('Untitled'),
      platformId: m.platformId,
      category: prev?.category ?? project?.category ?? '',
      format: (FORMAT_IDS.includes(String(m.format)) ? m.format : (prev?.format ?? project?.format ?? 'vertical')) as FormatId | '',
      publishedDate: m.publishedDate,
      views: count(m.views),
      likes: count(m.likes),
      comments: count(m.comments),
      shares: count(m.shares),
      saves: count(m.saves),
      reach: count(m.reach),
      followersGained: count(m.followersGained),
      source: prev?.source ?? SOURCE[NET[m.platformId] ?? ''] ?? 'manual',
      ...(projectId ? { projectId } : {}),
      ...(externalId ? { externalId } : {}),
      ...(url ? { url } : {}),
    };
    if (byId.has(id) && !changed.has(id)) out.updated++;
    else if (!changed.has(id)) out.created++;
    changed.set(id, rec);
  }
  if (changed.size)
    useStore.setState((s) => {
      const rest = s.analytics.filter((a) => !changed.has(a.id));
      return { analytics: [...changed.values(), ...rest], rev: s.rev + 1 };
    });
  return out;
}
