/* «Improve it with Kroo»: why a video worked, what to improve, a remake to record and three follow-ups.
   Kroo gets the post's real numbers and the person's usual numbers on that network (computed here with the
   same formulas the page shows). Nothing is saved until the person keeps something. */
import { Check, ClipboardCopy, Clapperboard, Lightbulb, RefreshCw, Sparkles, ThumbsUp, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mascot } from '@/components/Mascot';
import { Modal } from '@/components/overlay';
import { Button } from '@/components/ui';
import { aiToken } from '@/lib/ai';
import { FORMATS } from '@/lib/constants';
import { newIdea, newProject } from '@/lib/factories';
import { $t, LANG } from '@/lib/i18n';
import { erOf, reportBrief, type Net, type NetPost, type NetReport } from '@/lib/networkStats';
import { useStore } from '@/lib/store';
import type { Shot } from '@/lib/types';
import { toast } from '@/lib/ui';
import { track } from '@/lib/usage';
import { copyText, uid } from '@/lib/utils';
import { NET_META, netPlatforms } from './net';

export interface Coaching {
  verdict: string;
  worked: string[];
  improve: string[];
  remake: { title: string; hook: string; beats: { say: string; show: string }[]; cta: string; caption: string; length: string; tips: string[] };
  next: { title: string; hook: string; why: string }[];
}

const formatName = (id: string) => FORMATS.find((f) => f.id === id)?.label ?? id;

/** The project's script and shots, as Kroo reads them (when the post is linked to a Content Studio project). */
function planOf(projectId?: string): string {
  if (!projectId) return '';
  const p = useStore.getState().projects.find((x) => x.id === projectId);
  if (!p) return '';
  const s = p.script;
  const parts = [
    s.hook && `Hook: ${s.hook}`,
    s.intro && `Intro: ${s.intro}`,
    s.body && `Body: ${s.body}`,
    s.keyPoints && `Key points: ${s.keyPoints}`,
    s.cta && `CTA: ${s.cta}`,
    p.shots.length ? `Shots: ${p.shots.map((x) => [x.type, x.description].filter(Boolean).join(' — ')).join(' | ')}` : '',
    p.publication.caption && `Caption: ${p.publication.caption}`,
  ].filter(Boolean);
  return parts.join('\n').slice(0, 4000);
}

class CoachError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

async function askKroo(net: Net, post: NetPost, report: NetReport, signal: AbortSignal): Promise<Coaching> {
  const token = aiToken();
  if (!token) throw new CoachError('signed-out', 401);
  const st = useStore.getState();
  const platform = st.settings.platforms.find((p) => p.id === post.platformId)?.name ?? NET_META[net].name;
  const res = await fetch('/api/ai/coach', {
    method: 'POST',
    signal,
    cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      lang: LANG,
      network: NET_META[net].name,
      niche: st.settings.creator?.niche ?? '',
      post: {
        title: post.title,
        platform,
        format: post.format ? formatName(post.format) : '',
        category: post.category,
        date: post.publishedDate,
        time: post.time ?? '',
        views: post.views,
        reach: post.reach,
        likes: post.likes,
        comments: post.comments,
        shares: post.shares,
        saves: post.saves,
        followersGained: post.followersGained,
        ratio: report.cur.medianViews > 0 ? post.views / report.cur.medianViews : 0,
        engagement: erOf(post),
      },
      script: planOf(post.projectId),
      brief: reportBrief(report, { net: NET_META[net].name, format: formatName }),
    }),
  }).catch(() => null);
  if (!res) throw new CoachError($t('You’re offline.'));
  const data = (await res.json().catch(() => ({}))) as { coaching?: Coaching; error?: string };
  if (!res.ok || !data.coaching) throw new CoachError(data.error || $t('KROOPY AI could not answer right now.'), res.status);
  return data.coaching;
}

export function CoachModal({ net, post, report, onClose }: { net: Net; post: NetPost; report: NetReport; onClose: () => void }) {
  const navigate = useNavigate();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<{ message: string; status: number } | null>(null);
  const [data, setData] = useState<Coaching | null>(null);
  const [saved, setSaved] = useState<number[]>([]);
  const abort = useRef<AbortController | null>(null);
  const meta = NET_META[net];

  const run = async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setState('loading');
    setError(null);
    try {
      const out = await askKroo(net, post, report, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setData(out);
      setSaved([]);
      setState('ready');
      track('coach_done');
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const err = e as CoachError;
      setError({ message: err.message, status: err.status });
      setState('error');
    }
  };

  useEffect(() => {
    void run();
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const platformIds = () => {
    const mine = netPlatforms(net, useStore.getState().settings.platforms);
    return mine.some((p) => p.id === post.platformId) ? [post.platformId] : mine[0] ? [mine[0].id] : [];
  };

  const saveIdea = (i: number) => {
    if (!data) return;
    const n = data.next[i]!;
    useStore.getState().insert(
      'ideas',
      newIdea({ title: n.title, description: `${$t('Hook')}: «${n.hook}»\n\n${n.why}`, platformIds: platformIds(), format: (post.format as never) || '', category: post.category || 'Other', tags: ['kroo'] }),
    );
    setSaved((s) => [...s, i]);
    toast($t('Saved to Ideas'), { description: n.title });
  };

  const createProject = () => {
    if (!data) return;
    const st = useStore.getState();
    const r = data.remake;
    const p = newProject(
      {
        title: r.title,
        description: data.verdict,
        platformIds: platformIds(),
        ...(post.format ? { format: post.format as never } : {}),
        category: post.category || 'Other',
        stage: 'script',
        stageDates: { script: new Date().toISOString() },
        tags: ['kroo'],
      },
      st.settings,
    );
    p.concept = { ...p.concept, originalIdea: $t('Remake of «{title}» ({views} views).', { title: post.title, views: post.views }) };
    p.script = {
      ...p.script,
      hook: r.hook,
      body: r.beats.map((b, i) => `${i + 1}. ${b.say}`).join('\n'),
      cta: r.cta,
      closing: r.tips.length ? `${$t('Recording tips')}:\n${r.tips.map((t) => `· ${t}`).join('\n')}` : p.script.closing,
    };
    p.shots = r.beats.map((b, i): Shot => ({ id: uid(), description: b.show, type: `${$t('Beat')} ${i + 1}`, location: '', gear: '', status: 'pending', notes: b.say }));
    p.publication = { ...p.publication, caption: r.caption };
    st.insert('projects', p);
    track('coach_project');
    onClose();
    navigate(`/studio/${p.id}`);
  };

  const copyAll = async () => {
    if (!data) return;
    const r = data.remake;
    const text = [r.title, '', `${$t('Hook')}: ${r.hook}`, '', ...r.beats.map((b, i) => `${i + 1}. ${b.say}\n   ${$t('Show')}: ${b.show}`), '', `${$t('Call to action')}: ${r.cta}`, '', r.caption].join('\n');
    if (await copyText(text)) toast($t('Copied'));
  };

  return (
    <Modal open onClose={onClose} size="lg" title={<span className="row gap-8"><Sparkles size={18} /> {$t('Improve it with Kroo')}</span>}>
      <div className="coach">
        <div className="coach__post">
          <span className="coach__net" style={{ background: meta.color }} aria-hidden />
          <div style={{ minWidth: 0 }}>
            <div className="truncate" style={{ fontWeight: 600 }}>{post.title}</div>
            <div className="subtle" style={{ fontSize: 12 }}>
              {meta.name} · {post.views.toLocaleString()} {$t('views')} · {erOf(post).toFixed(1)}%
              {report.cur.medianViews > 0 ? ` · ×${(post.views / report.cur.medianViews).toFixed(1)} ${$t('your median')}` : ''}
            </div>
          </div>
        </div>

        {state === 'loading' && (
          <div className="planner__loading" aria-live="polite">
            <Mascot size={112} state="thinking" />
            <p className="display">{$t('Kroo is studying your video…')}</p>
            <p className="subtle">{$t('Its numbers next to your usual ones on {net}.', { net: meta.name })}</p>
          </div>
        )}

        {state === 'error' && error && (
          <div className="coach__error">
            <Mascot size={88} state="confused" />
            {error.status === 401 ? (
              <p>
                {$t('Create a free account to use KROOPY AI.')} <Link to="/account" className="link" onClick={onClose}>{$t('Create account')}</Link>
              </p>
            ) : (
              <>
                <p>{error.message}</p>
                <Button icon={<RefreshCw />} onClick={() => void run()}>
                  {$t('Try again')}
                </Button>
              </>
            )}
          </div>
        )}

        {state === 'ready' && data && (
          <>
            <div className="planner__bubble">
              <Mascot size={56} state="proud" />
              <p>{data.verdict}</p>
            </div>
            <div className="coach__cols">
              <section>
                <h4><ThumbsUp size={15} aria-hidden /> {$t('Why it worked')}</h4>
                <ul>{data.worked.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </section>
              <section>
                <h4><Wrench size={15} aria-hidden /> {$t('To make it even better')}</h4>
                <ul>{data.improve.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </section>
            </div>

            <section className="coach__remake">
              <div className="coach__remake-head">
                <div>
                  <span className="eyebrow">{$t('Record it better')}</span>
                  <h4 className="display">{data.remake.title}</h4>
                </div>
                {data.remake.length && <span className="badge">{data.remake.length}</span>}
              </div>
              <p className="plan-video__hook">«{data.remake.hook}»</p>
              <ol className="coach__beats">
                {data.remake.beats.map((b, i) => (
                  <li key={i}>
                    <span className="coach__say">{b.say}</span>
                    <span className="coach__show subtle">{b.show}</span>
                  </li>
                ))}
              </ol>
              <p><b>{$t('Call to action')}:</b> {data.remake.cta}</p>
              <details className="plan-video__more">
                <summary>{$t('Caption')}</summary>
                <p className="subtle" style={{ whiteSpace: 'pre-wrap' }}>{data.remake.caption}</p>
              </details>
              {data.remake.tips.length > 0 && (
                <div className="coach__tips">
                  <h5>{$t('Recording tips')}</h5>
                  <ul>{data.remake.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
                </div>
              )}
              <div className="planner__actions">
                <Button variant="ghost" icon={<ClipboardCopy />} onClick={() => void copyAll()}>
                  {$t('Copy script')}
                </Button>
                <Button variant="lime" icon={<Clapperboard />} onClick={createProject}>
                  {$t('Create it in Content Studio')}
                </Button>
              </div>
            </section>

            <section className="coach__next">
              <h4><Lightbulb size={15} aria-hidden /> {$t('Your next three videos')}</h4>
              <ul>
                {data.next.map((n, i) => (
                  <li key={i}>
                    <div style={{ minWidth: 0 }}>
                      <strong>{n.title}</strong>
                      <p className="plan-video__hook">«{n.hook}»</p>
                      <p className="subtle">{n.why}</p>
                    </div>
                    {saved.includes(i) ? (
                      <span className="badge badge--accent"><Check size={12} /> {$t('In Ideas')}</span>
                    ) : (
                      <Button size="sm" onClick={() => saveIdea(i)}>
                        {$t('Save idea')}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <div className="planner__actions">
              <Button variant="ghost" icon={<RefreshCw />} onClick={() => void run()}>
                {$t('Ask again')}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
