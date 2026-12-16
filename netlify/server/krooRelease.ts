/* KROO for Windows — the newest published installer of the desktop assistant. The site looks it up on the public
   GitHub repository (releases tagged «kroo-v1.5.1» with KROO-Setup-<version>.exe attached, the same ones KROO's
   own updater reads), so visitors' browsers never call GitHub until they choose to download. Cached at the CDN.
   Served by netlify/functions/kroo.mts at GET /api/kroo/latest (no sign-in needed). */

const REPO = 'akkaguilleeugc/CONTENT-CREATION';
const PAGE = `https://github.com/${REPO}/releases`;
const TAG = /^(?:kroo-)?v(\d+)\.(\d+)\.(\d+)$/;
const EXE = /^KROO-Setup-[\w.-]+\.exe$/i;

interface GhAsset {
  name: string;
  size: number;
  browser_download_url: string;
}
export interface GhRelease {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  assets?: GhAsset[];
}
export interface KrooRelease {
  version: string;
  url: string;
  size: number;
  publishedAt: string | null;
}

const newer = (a: number[], b: number[]) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
};

export function pickRelease(list: GhRelease[]): KrooRelease | null {
  let best: { v: number[]; r: GhRelease; exe: GhAsset } | null = null;
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || r.draft || r.prerelease) continue;
    const m = TAG.exec(String(r.tag_name));
    const exe = r.assets?.find((a) => EXE.test(String(a.name)));
    if (!m || !exe) continue;
    let url: URL;
    try {
      url = new URL(exe.browser_download_url);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' || url.hostname !== 'github.com') continue;
    const v = m.slice(1).map(Number);
    if (!best || newer(v, best.v)) best = { v, r, exe };
  }
  return best ? { version: best.v.join('.'), url: best.exe.browser_download_url, size: Number(best.exe.size) || 0, publishedAt: best.r.published_at ?? null } : null;
}

const reply = (body: unknown, cdnSeconds: number) =>
  new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
      'netlify-cdn-cache-control': `public, durable, s-maxage=${cdnSeconds}, stale-while-revalidate=86400`,
    },
  });

export async function latestRelease(): Promise<Response> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'kroopy-site', 'x-github-api-version': '2022-11-28' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return reply({ release: null, page: PAGE, error: 'unavailable' }, 300);
    const release = pickRelease((await res.json()) as GhRelease[]);
    // A found installer stays put for an hour; «nothing yet» is rechecked every 10 minutes so a new release shows up soon.
    return reply({ release, page: PAGE }, release ? 3600 : 600);
  } catch {
    return reply({ release: null, page: PAGE, error: 'unavailable' }, 300);
  }
}
