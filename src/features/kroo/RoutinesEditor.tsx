/* Routines editor: the phrase(s) that start a routine, and its steps. Saved in Settings (synced). */
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Field, Input, Select, Switch } from '@/components/ui';
import { $t } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import { getModes } from '@/lib/music';
import type { Routine, RoutineStep, RoutineStepType } from '@/lib/types';
import { cn, uid } from '@/lib/utils';
import { cleanRoutine, describeStep, getRoutines, newStep, PAGES, saveRoutines, STEP_TYPES, stepMeta, templates, fromTemplate } from './routines';

export function RoutinesEditor() {
  useStore((s) => s.settings.kroo?.routines); // re-render when they change
  const list = getRoutines();
  const [editing, setEditing] = useState<Routine | null>(null);
  const missing = templates().filter((t) => !list.some((r) => r.template === t.template));

  const save = (r: Routine) => {
    const clean = cleanRoutine(r);
    if (!clean.name || !clean.steps.length) return;
    saveRoutines(list.some((x) => x.id === clean.id) ? list.map((x) => (x.id === clean.id ? clean : x)) : [...list, clean]);
    setEditing(null);
  };

  if (editing) return <RoutineForm value={editing} onCancel={() => setEditing(null)} onSave={save} />;

  return (
    <div className="col gap-12">
      <ul className="kroutines">
        {list.map((r) => (
          <li key={r.id} className={cn('kroutine', !r.on && 'kroutine--off')}>
            <div className="kroutine__head">
              <b>{r.name}</b>
              <Switch checked={r.on} onChange={(on) => saveRoutines(list.map((x) => (x.id === r.id ? { ...x, on } : x)))} label={$t('Routine on')} />
            </div>
            {r.phrases.length > 0 && <p className="subtle kroutine__phrases">{r.phrases.map((p) => `«${p}»`).join(' · ')}</p>}
            <ol className="kroutine__steps">
              {r.steps.map((s, i) => (
                <li key={i}>{describeStep(s)}</li>
              ))}
            </ol>
            <div className="row gap-8">
              <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => setEditing(structuredClone(r))}>
                {$t('Edit')}
              </Button>
              <Button size="sm" variant="danger-ghost" icon={<Trash2 />} onClick={() => saveRoutines(list.filter((x) => x.id !== r.id))}>
                {$t('Delete')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
        <Button icon={<Plus />} onClick={() => setEditing({ id: uid(), name: '', phrases: [], steps: [newStep('say')], on: true })}>
          {$t('New routine')}
        </Button>
        {missing.map((t) => (
          <Button key={t.template} variant="ghost" icon={<Plus />} onClick={() => saveRoutines([...list, fromTemplate(t)])} title={t.about}>
            {t.name}
          </Button>
        ))}
      </div>
      <p className="subtle" style={{ fontSize: 13 }}>
        {$t('Say the name or one of its phrases on its own («recording mode», «hey KROO, recording mode»). In a longer sentence it goes to the AI instead.')}
      </p>
    </div>
  );
}

function RoutineForm({ value, onCancel, onSave }: { value: Routine; onCancel: () => void; onSave: (r: Routine) => void }) {
  const [r, setR] = useState<Routine>(value);
  const [phrase, setPhrase] = useState('');
  const set = (p: Partial<Routine>) => setR((x) => ({ ...x, ...p }));
  const setStep = (i: number, p: Partial<RoutineStep>) => set({ steps: r.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const move = (i: number, d: -1 | 1) => {
    const steps = [...r.steps];
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    [steps[i], steps[j]] = [steps[j]!, steps[i]!];
    set({ steps });
  };
  const addPhrase = () => {
    const p = phrase.trim();
    if (p && !r.phrases.includes(p)) set({ phrases: [...r.phrases, p].slice(0, 6) });
    setPhrase('');
  };
  const ok = !!r.name.trim() && r.steps.length > 0;

  return (
    <div className="col gap-12">
      <Field label={$t('Name (you can say it)')}>
        <Input value={r.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder={$t('Recording mode')} autoFocus />
      </Field>
      <Field label={$t('Other phrases that start it')}>
        <div className="row gap-8">
          <Input value={phrase} maxLength={60} onChange={(e) => setPhrase(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addPhrase())} placeholder={$t('let’s record')} />
          <Button icon={<Plus />} onClick={addPhrase} disabled={!phrase.trim()} aria-label={$t('Add phrase')} />
        </div>
        {r.phrases.length > 0 && (
          <div className="row gap-6 mt-8" style={{ flexWrap: 'wrap' }}>
            {r.phrases.map((p) => (
              <span key={p} className="kroutine__chip">
                «{p}»
                <button type="button" onClick={() => set({ phrases: r.phrases.filter((x) => x !== p) })} aria-label={$t('Remove')}>
                  <X />
                </button>
              </span>
            ))}
          </div>
        )}
      </Field>
      <div className="col gap-8">
        <span className="field__label">{$t('Steps, in order')}</span>
        {r.steps.map((s, i) => (
          <StepRow key={i} step={s} onChange={(p) => setStep(i, p)} onUp={() => move(i, -1)} onDown={() => move(i, 1)} onRemove={() => set({ steps: r.steps.filter((_, j) => j !== i) })} />
        ))}
        {r.steps.length < 10 && (
          <Select
            sm
            value=""
            placeholder={$t('+ Add a step')}
            onChange={(e) => e.target.value && set({ steps: [...r.steps, newStep(e.target.value as RoutineStepType)] })}
            options={STEP_TYPES.map((t) => ({ value: t.type, label: t.label() }))}
            aria-label={$t('Add a step')}
          />
        )}
      </div>
      <div className="row gap-8" style={{ justifyContent: 'flex-end' }}>
        <Button variant="ghost" onClick={onCancel}>
          {$t('Cancel')}
        </Button>
        <Button variant="primary" onClick={() => onSave(r)} disabled={!ok}>
          {$t('Save routine')}
        </Button>
      </div>
    </div>
  );
}

function StepRow({ step, onChange, onUp, onDown, onRemove }: { step: RoutineStep; onChange: (p: Partial<RoutineStep>) => void; onUp: () => void; onDown: () => void; onRemove: () => void }) {
  const m = stepMeta(step.type);
  const placeholder =
    step.type === 'open_web' ? 'youtube.com/studio' : step.type === 'task' ? $t('Reply to comments') : step.type === 'habit' ? $t('Read 10 pages') : step.type === 'reminder' ? $t('How was the workout?') : $t('Go for it, {name}!');
  return (
    <div className="kstep">
      <span className="kstep__type">{m.label()}</span>
      <div className="kstep__fields">
        {step.type === 'open_page' && <Select sm value={step.text ?? '/'} onChange={(e) => onChange({ text: e.target.value })} options={PAGES.map((p) => ({ value: p.to, label: p.label() }))} aria-label={m.label()} />}
        {m.field === 'text' && <Input sm value={step.text ?? ''} maxLength={step.type === 'open_web' ? 300 : 160} onChange={(e) => onChange({ text: e.target.value })} placeholder={placeholder} aria-label={m.label()} />}
        {step.type === 'focus' && (
          <Select
            sm
            value={step.action ?? 'start'}
            onChange={(e) => onChange({ action: e.target.value as 'start' | 'stop' })}
            options={[
              { value: 'start', label: $t('Start') },
              { value: 'stop', label: $t('Stop and log') },
            ]}
            aria-label={$t('Focus timer')}
          />
        )}
        {step.type === 'music' && (
          <>
            <Select
              sm
              value={step.action ?? 'start'}
              onChange={(e) => onChange({ action: e.target.value as 'start' | 'stop' })}
              options={[
                { value: 'start', label: $t('Play') },
                { value: 'stop', label: $t('Pause') },
              ]}
              aria-label={$t('Music')}
            />
            {step.action !== 'stop' && (
              <Select sm value={step.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} options={getModes().map((m) => ({ value: m.id, label: `${m.emoji}  ${m.name}` }))} aria-label={$t('Music mode')} />
            )}
          </>
        )}
        {(step.type === 'reminder' || (step.type === 'focus' && step.action !== 'stop')) && (
          <label className="kstep__min">
            <Input sm type="number" min={1} max={600} value={step.n ?? (step.type === 'focus' ? 50 : 60)} onChange={(e) => onChange({ n: Number(e.target.value) })} aria-label={$t('Minutes')} />
            <span>min</span>
          </label>
        )}
      </div>
      <div className="kstep__tools">
        <button type="button" onClick={onUp} aria-label={$t('Move up')}>
          <ChevronUp />
        </button>
        <button type="button" onClick={onDown} aria-label={$t('Move down')}>
          <ChevronDown />
        </button>
        <button type="button" onClick={onRemove} aria-label={$t('Remove')}>
          <X />
        </button>
      </div>
    </div>
  );
}
