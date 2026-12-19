/* «Your week with Kroo»: the dates to fill, Kroo's plan (KROOPY AI when signed in, proven formats
   otherwise) and turning the videos the person keeps into Content Studio projects. */
import { addDays, subDays } from 'date-fns';
import { aiToken } from '@/lib/ai';
import { newProject } from '@/lib/factories';
import { $t, LANG } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { CreatorProfile, PlatformDef } from '@/lib/types';
import { toDateStr, todayStr } from '@/lib/utils';

export interface PlanVideo {
  date: string;
  /** HH:MM when Kroo picked a time from what works for the person (set in the app, not by the AI). */
  time?: string;
  platform: string;
  title: string;
  hook: string;
  body: string;
  cta: string;
  caption: string;
  why: string;
}
export interface WeekPlan {
  intro: string;
  videos: PlanVideo[];
  source: 'ai' | 'template';
}

/** `count` publish dates spread over the next 7 days (from today until 2 pm, else from tomorrow). */
export function planDates(count: number, now = new Date()): string[] {
  const n = Math.max(1, Math.min(14, Math.round(count)));
  const start = now.getHours() < 14 ? now : addDays(now, 1);
  return Array.from({ length: n }, (_, i) => toDateStr(addDays(start, Math.floor((i * 7) / n))));
}

const platformNames = (profile: CreatorProfile, all: PlatformDef[]) => {
  const names = profile.platformIds.map((id) => all.find((p) => p.id === id)?.name).filter(Boolean) as string[];
  return names.length ? names : all.slice(0, 2).map((p) => p.name);
};

/* Proven short-form formats, filled with the creator's niche (beats separated by « / »). Used without an account or when the AI can't answer. */
const FORMATS = () => [
  {
    title: $t('3 mistakes everyone makes with {niche}'),
    hook: $t('If you’re into {niche}, you’re probably making mistake number 2.'),
    body: $t('Mistake 1 — show it, then the fix / Mistake 2 — the one nobody notices / Mistake 3 — the expensive one / Close: which one did you make?'),
    cta: $t('Save this so you don’t forget it.'),
    why: $t('Lists of mistakes get saved and shared — easy first win.'),
  },
  {
    title: $t('What nobody tells you about {niche}'),
    hook: $t('Nobody told me this when I started with {niche}.'),
    body: $t('The myth everyone repeats / What actually happened to you / The lesson, in one sentence'),
    cta: $t('Follow for the part they don’t show.'),
    why: $t('An honest, personal angle builds trust from day one.'),
  },
  {
    title: $t('A day of {niche} with me'),
    hook: $t('This is what a real day of {niche} looks like.'),
    body: $t('Morning: quick clips, no talking / Midday: the hard part, honestly / Evening: the result / Voice-over ties it together'),
    cta: $t('Tell me what your day looks like.'),
    why: $t('Behind-the-scenes needs no script and shows who you are.'),
  },
  {
    title: $t('{niche}: myth vs reality'),
    hook: $t('Everyone believes this about {niche}. It’s wrong.'),
    body: $t('State the myth on screen / Show the reality / One line of proof or experience'),
    cta: $t('Comment the next myth you want me to bust.'),
    why: $t('Contrast creates tension in the first second.'),
  },
  {
    title: $t('{niche} for beginners in 60 seconds'),
    hook: $t('Starting with {niche}? Do this first.'),
    body: $t('Step 1 — the simplest start / Step 2 — what to ignore / Step 3 — the first small win'),
    cta: $t('Send this to someone who wants to start.'),
    why: $t('Beginner guides reach the widest audience.'),
  },
  {
    title: $t('Beginner vs pro: {niche}'),
    hook: $t('Beginner vs pro — the difference is smaller than you think.'),
    body: $t('Split screen or two takes / Same task, two ways / The one detail that changes everything'),
    cta: $t('Which one are you? Tell me below.'),
    why: $t('Comparisons are easy to watch twice.'),
  },
  {
    title: $t('Answering your questions about {niche}'),
    hook: $t('You asked me this about {niche}, so here’s the honest answer.'),
    body: $t('Show the question on screen / Answer in 3 short points / Ask for the next question'),
    cta: $t('Leave your question for the next video.'),
    why: $t('Replies turn viewers into a community.'),
  },
];

export function templatePlan(profile: CreatorProfile, all: PlatformDef[], dates: string[]): WeekPlan {
  const raw = profile.niche.trim() || $t('my niche');
  // «Cooking» from a chip reads «with cooking» mid-sentence; acronyms and names (TikTok, IA) stay as typed.
  const niche = raw.length > 1 && raw[1] === raw[1]!.toLowerCase() ? raw[0]!.toLowerCase() + raw.slice(1) : raw;
  const names = platformNames(profile, all);
  const formats = FORMATS();
  return {
    intro: $t('A balanced first week: easy wins first, then formats that build trust. Change anything you like.'),
    source: 'template',
    videos: dates.map((date, i) => {
      const f = formats[i % formats.length]!;
      const fill = (s: string) => {
        const out = s.replaceAll('{niche}', niche);
        return out.charAt(0).toUpperCase() + out.slice(1);
      };
      const tag = `#${niche.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '')}`;
      return {
        date,
        platform: names[i % names.length]!,
        title: fill(f.title),
        hook: fill(f.hook),
        body: fill(f.body).split(' / ').join('\n'),
        cta: fill(f.cta),
        caption: `${fill(f.hook)} ${tag.length > 1 ? tag : ''} #creator`.trim(),
        why: f.why,
      };
    }),
  };
}

export class PlanError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

/** Kroo's plan from KROOPY AI (needs an account). Throws PlanError so the caller can fall back to the template. */
export async function aiPlan(
  profile: CreatorProfile,
  all: PlatformDef[],
  dates: string[],
  mode: 'first' | 'week' | 'network',
  signal?: AbortSignal,
  /** mode «network»: the network, the person's numbers there and its platform names */
  net?: { network: string; brief: string; platforms: string[] },
): Promise<WeekPlan> {
  const token = aiToken();
  if (!token) throw new PlanError('signed-out', 401);
  const res = await fetch('/api/ai/plan', {
    method: 'POST',
    signal,
    cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ lang: LANG, niche: profile.niche, audience: profile.audience, goal: profile.goal, platforms: net?.platforms.length ? net.platforms : platformNames(profile, all), dates, mode, ...(net ? { network: net.network, brief: net.brief } : {}) }),
  }).catch(() => null);
  if (!res) throw new PlanError($t('You’re offline.'));
  const data = (await res.json().catch(() => ({}))) as { plan?: Omit<WeekPlan, 'source'>; error?: string };
  if (!res.ok || !data.plan?.videos?.length) throw new PlanError(data.error || $t('KROOPY AI could not answer right now.'), res.status);
  return { ...data.plan, source: 'ai' };
}

/** Days already taken by a publication (not yet published), so the plan doesn't stack two on the same day. */
export function busyPublishDays(): string[] {
  return useStore
    .getState()
    .projects.filter((p) => p.publishDate && p.stage !== 'published' && !p.demo)
    .map((p) => p.publishDate!);
}

/** Creates a Content Studio project (script stage) for each kept video, with its recording day the day before. */
export function applyPlan(plan: WeekPlan, keep: boolean[], all: PlatformDef[]) {
  const st = useStore.getState();
  const today = todayStr();
  const created: string[] = [];
  plan.videos.forEach((v, i) => {
    if (keep[i] === false) return;
    const platform = all.find((p) => p.name.toLowerCase() === v.platform.toLowerCase());
    const before = toDateStr(subDays(new Date(`${v.date}T12:00`), 1));
    const p = newProject(
      {
        title: v.title,
        description: v.why,
        platformIds: platform ? [platform.id] : [],
        stage: 'script',
        stageDates: { script: new Date().toISOString() },
        publishDate: v.date,
        ...(v.time ? { publishTime: v.time } : {}),
        recordDate: before >= today ? before : v.date,
        tags: ['kroo'],
      },
      st.settings,
    );
    p.concept = { ...p.concept, originalIdea: v.why };
    p.script = { ...p.script, hook: v.hook, body: v.body, cta: v.cta };
    p.publication = { ...p.publication, caption: v.caption };
    st.insert('projects', p);
    created.push(p.id);
  });
  return created;
}
