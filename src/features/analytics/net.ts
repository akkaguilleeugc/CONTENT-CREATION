/* Analytics per network: names, colours and turning the person's records into posts of one network. */
import { $t } from '@/lib/i18n';
import { NETS, netOf, type Net, type NetPost } from '@/lib/networkStats';
import type { AnalyticsRecord, ContentProject, PlatformDef } from '@/lib/types';
import { postTime } from '@/features/whatWorks';

export interface NetMeta {
  id: Net;
  name: string;
  color: string;
  /** what the network calls its audience */
  followers: () => string;
  gained: () => string;
  /** the platforms of this network KROOPY ships with, preferred first */
  platforms: string[];
}

export const NET_META: Record<Net, NetMeta> = {
  instagram: { id: 'instagram', name: 'Instagram', color: '#E1306C', followers: () => $t('Followers'), gained: () => $t('Followers gained'), platforms: ['ig_reels', 'ig_stories'] },
  youtube: { id: 'youtube', name: 'YouTube', color: '#FF0033', followers: () => $t('Subscribers'), gained: () => $t('Subscribers gained'), platforms: ['yt_shorts', 'yt_long'] },
  tiktok: { id: 'tiktok', name: 'TikTok', color: '#25F4EE', followers: () => $t('Followers'), gained: () => $t('Followers gained'), platforms: ['tiktok'] },
};

export const isNet = (v: string | null | undefined): v is Net => !!v && (NETS as readonly string[]).includes(v);

export function netOfRecord(r: AnalyticsRecord, platforms: PlatformDef[]): Net | null {
  return netOf(r.platformId, r.source, platforms.find((p) => p.id === r.platformId)?.name);
}

/** The person's platforms (Settings) that belong to a network. */
export function netPlatforms(net: Net, platforms: PlatformDef[]): PlatformDef[] {
  const mine = platforms.filter((p) => netOf(p.id, undefined, p.name) === net);
  return [...mine].sort((a, b) => {
    const ia = NET_META[net].platforms.indexOf(a.id);
    const ib = NET_META[net].platforms.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}

export function toNetPost(r: AnalyticsRecord, timeOf: Map<string, string>): NetPost {
  const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  return {
    id: r.id,
    title: r.title || $t('Untitled'),
    platformId: r.platformId,
    format: r.format || '',
    category: r.category === 'Other' ? '' : r.category || '',
    publishedDate: r.publishedDate,
    time: postTime(r, timeOf),
    views: n(r.views),
    likes: n(r.likes),
    comments: n(r.comments),
    shares: n(r.shares),
    saves: n(r.saves),
    reach: n(r.reach),
    followersGained: n(r.followersGained),
    url: r.url,
    projectId: r.projectId,
  };
}

/** Every record, split by network (records of other platforms are left out). */
export function postsByNet(records: AnalyticsRecord[], projects: ContentProject[], platforms: PlatformDef[]): Record<Net, NetPost[]> {
  const timeOf = new Map(projects.filter((p) => p.publishTime).map((p) => [p.id, p.publishTime!]));
  const out: Record<Net, NetPost[]> = { instagram: [], youtube: [], tiktok: [] };
  for (const r of records) {
    const net = netOfRecord(r, platforms);
    if (net && /^\d{4}-\d{2}-\d{2}$/.test(r.publishedDate)) out[net].push(toNetPost(r, timeOf));
  }
  return out;
}
