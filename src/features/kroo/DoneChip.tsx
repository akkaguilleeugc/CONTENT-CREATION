/* An action KROO already did (logged a workout, saved ideas…), with Open and Undo. */
import { Check, Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toolName, type ActionName, type ToolPart } from '@/features/aiActions';
import { $t } from '@/lib/i18n';
import { haptic } from '@/lib/pwa';
import { cn } from '@/lib/utils';
import type { Undo } from './state';

export function DoneChip({ part, u, onUndo, onOpen }: { part: ToolPart; u?: Undo; onUndo: () => void; onOpen?: () => void }) {
  const out = part.output ?? {};
  const failed = part.state === 'output-error' || out.done === false;
  const name = toolName(part) as ActionName;
  const where = name === 'log_workout' ? '/gym' : name === 'log_body' ? '/gym?tab=body' : name === 'save_ideas' ? '/ideas' : name === 'create_tasks' ? '/tasks' : '/calendar';
  const what =
    name === 'log_workout'
      ? $t('Logged in Gym')
      : name === 'log_body'
        ? $t('Saved in Gym → Body')
        : name === 'save_ideas'
          ? $t('Saved in My Ideas')
          : name === 'create_tasks'
            ? $t('Added to Tasks')
            : $t('Added to your calendar');
  if (part.state === 'input-streaming' || part.state === 'input-available') return <div className="ai-chip ai-chip--running">{$t('Doing it…')}</div>;
  if (failed) return <div className="ai-chip ai-chip--muted">{$t('Couldn’t do it: {e}', { e: String(out.error ?? '') })}</div>;
  return (
    <div className={cn('kroo__done', u?.undone && 'kroo__done--undone')}>
      <Check />
      <span>{u?.undone ? $t('Undone') : what}</span>
      {!u?.undone && (
        <Link to={where} className="kroo__done-link" onClick={onOpen}>
          {$t('Open')}
        </Link>
      )}
      {u && !u.undone && (
        <button
          type="button"
          className="kroo__undo"
          onClick={() => {
            u.undo();
            onUndo();
            haptic(10);
          }}
        >
          <Undo2 /> {$t('Undo')}
        </button>
      )}
    </div>
  );
}
