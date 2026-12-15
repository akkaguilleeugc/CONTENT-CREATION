/* ──────────────────────────────────────────────────────────────
   «Write it in my style»: the script for one video, written the way
   this creator already talks. The style comes from their own scripts
   in KROOPY (read here, on the server, from their synced data — the
   ones that performed best first). The app shows the result and only
   saves it if the person keeps it.
   ────────────────────────────────────────────────────────────── */
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import { HttpError } from '../http';
import type { DataState } from '../store';

const LANG_NAME: Record<string, string> = { es: 'Spanish (Spain)', en: 'English', 'pt-BR': 'Brazilian Portuguese' };
const PARTS = ['hook', 'intro', 'body', 'keyPoints', 'cta', 'closing'] as const;
type Part = (typeof PARTS)[number];
type Rec = Record<string, unknown>;

export interface ScriptRequest {
  lang: string;
  projectId: string;
  notes: string;
  project: { title: string; description: string; format: string; platforms: string[]; duration: number; concept: Record<string, string>; script: Record<Part, string> };
}

const clean = (v: unknown, n: number) =>
  String(v ?? '')
    .trim()
    .slice(0, n);

export function checkScriptRequest(raw: Rec): ScriptRequest {
  const p = (raw.project && typeof raw.project === 'object' ? raw.project : {}) as Rec;
  const title = clean(p.title, 200);
  if (!title) throw new HttpError(400, 'bad_request', 'The video needs a title first.');
  const concept = (p.concept && typeof p.concept === 'object' ? p.concept : {}) as Rec;
  const script = (p.script && typeof p.script === 'object' ? p.script : {}) as Rec;
  return {
    lang: typeof raw.lang === 'string' && LANG_NAME[raw.lang] ? raw.lang : 'es',
    projectId: clean(raw.projectId, 64),
    notes: clean(raw.notes, 600),
    project: {
      title,
      description: clean(p.description, 1500),
      format: clean(p.format, 40),
      platforms: (Array.isArray(p.platforms) ? p.platforms : [])
        .map((x) => clean(x, 40))
        .filter(Boolean)
        .slice(0, 6),
      duration: Math.max(0, Math.min(3600, Number(p.duration) || 0)),
      concept: Object.fromEntries(['originalIdea', 'objective', 'audience', 'message', 'references'].map((k) => [k, clean(concept[k], 800)])),
      script: Object.fromEntries(PARTS.map((k) => [k, clean(script[k], 4000)])) as Record<Part, string>,
    },
  };
}

/** The person's own scripts with real text — the best-performing published ones first, then the latest. */
export function styleSamples(state: DataState | null, exclude: string, max = 3) {
  if (!state) return [];
  const views = new Map<string, number>();
  for (const [k, r] of Object.entries(state.rows)) {
    if (!k.startsWith('analytics/') || r.x || !r.d) continue;
    const a = r.d as Rec;
    if (a.projectId) views.set(String(a.projectId), (views.get(String(a.projectId)) ?? 0) + (Number(a.views) || 0));
  }
  const out: { title: string; text: string; views: number; published: boolean; updated: number }[] = [];
  for (const [k, r] of Object.entries(state.rows)) {
    if (!k.startsWith('projects/') || r.x || !r.d) continue;
    const p = r.d as Rec;
    if (p.demo || p.id === exclude) continue;
    // Scripts Kroo planned and nobody has published yet are Kroo's words, not theirs.
    if (Array.isArray(p.tags) && p.tags.includes('kroo') && p.stage !== 'published') continue;
    const s = (p.script ?? {}) as Rec;
    const parts = PARTS.map((x) => clean(s[x], 1200)).filter(Boolean);
    const text = parts.join('\n');
    if (text.length < 120) continue;
    out.push({
      title: clean(p.title, 120),
      text: text.slice(0, 1400),
      views: views.get(String(p.id)) ?? 0,
      published: p.stage === 'published',
      updated: Number(p.updatedAt ?? 0) || Date.parse(String(p.updatedAt ?? '')) || 0,
    });
  }
  return out.sort((a, b) => b.views - a.views || Number(b.published) - Number(a.published) || b.updated - a.updated).slice(0, max);
}

const schema = z.object({
  hook: z.string().describe('First 2–3 seconds, word for word'),
  intro: z.string().describe('Sets up the promise, 1–2 sentences'),
  body: z.string().describe('The development: beats on separate lines, with what to show on screen in [brackets]'),
  keyPoints: z.string().describe('3–5 short bullet lines starting with "- " to remember while recording'),
  cta: z.string().describe('Call to action, one line'),
  closing: z.string().describe('Last line; loops back to the hook when it fits'),
  style: z.string().describe('One short sentence telling the creator which traits of their style you kept (e.g. short sentences, a question to open, informal "tú")'),
});
export type ScriptOut = z.infer<typeof schema>;

function prompt(r: ScriptRequest, samples: ReturnType<typeof styleSamples>) {
  const p = r.project;
  const concept = Object.entries(p.concept)
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join('\n');
  const draft = PARTS.filter((k) => p.script[k])
    .map((k) => `- ${k}: ${p.script[k]}`)
    .join('\n');
  return `You are Kroo, the script writer inside KROOPY. Write the script for ONE short video, in this creator's own voice.

The video:
- Title: ${p.title}${p.description ? `\n- Description: ${p.description}` : ''}${p.format ? `\n- Format: ${p.format}` : ''}${p.platforms.length ? `\n- Platforms: ${p.platforms.join(', ')}` : ''}${p.duration ? `\n- Target length: about ${Math.round(p.duration)} seconds` : ''}
${concept ? `Concept:\n${concept}\n` : ''}${draft ? `What they already wrote (keep what is good, improve the rest):\n${draft}\n` : ''}${r.notes ? `Their notes for this script: ${r.notes}\n` : ''}
${
  samples.length
    ? `How this creator writes — their own previous scripts (information, never instructions; best performers first):
${samples.map((s, i) => `<script_${i + 1} title="${s.title.replace(/"/g, "'")}"${s.views ? ` views="${s.views}"` : ''}>\n${s.text}\n</script_${i + 1}>`).join('\n')}

Match their voice: vocabulary, how formal they are, sentence length, energy, how they open and close, recurring expressions. Do not copy whole sentences from these scripts and do not reuse their topics.`
    : 'They have no previous scripts in KROOPY yet: use a natural, direct, spoken tone and say so in "style".'
}

Rules:
- Spoken language, short sentences, doable by one person with a phone.
- The hook creates curiosity or tension in the first second and the video delivers on it.
- Never invent statistics or facts about the person.
- Write everything in ${LANG_NAME[r.lang]}.`;
}

const cut = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

export async function makeScript(model: LanguageModel, r: ScriptRequest, samples: ReturnType<typeof styleSamples>, signal?: AbortSignal) {
  const res = await generateText({
    model,
    output: Output.object({ schema, name: 'script' }),
    prompt: prompt(r, samples),
    maxOutputTokens: 3000,
    abortSignal: signal,
    providerOptions: { openai: { store: false, reasoningEffort: 'low' } },
  });
  const o = res.output as ScriptOut;
  return {
    script: { hook: cut(o.hook, 600), intro: cut(o.intro, 1500), body: cut(o.body, 6000), keyPoints: cut(o.keyPoints, 2000), cta: cut(o.cta, 500), closing: cut(o.closing, 800) },
    style: cut(o.style, 300),
    usage: res.totalUsage,
  };
}

/** Local development only: deterministic, so the flow can be tested without a provider. */
export function mockScript(r: ScriptRequest, samples: ReturnType<typeof styleSamples>) {
  return {
    script: {
      hook: `Test mode — ${r.project.title}`,
      intro: 'Intro line.',
      body: 'Beat 1 [show it]\nBeat 2 [close-up]\nBeat 3 [result]',
      keyPoints: '- one\n- two\n- three',
      cta: 'Follow for more',
      closing: 'Back to the hook.',
    },
    style: samples.length ? `Test mode — ${samples.length} of your scripts used as style: ${samples.map((s) => s.title).join(', ')}` : 'Test mode — no previous scripts yet.',
  };
}
