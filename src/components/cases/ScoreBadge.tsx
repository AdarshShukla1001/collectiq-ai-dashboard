import { SCORE_LABELS } from '@/lib/cases';
import { cn } from '@/lib/utils';

/** How likely a lead is to go ahead, as judged from the call. */
export function ScoreBadge({ score }: { score: string }) {
  return (
    <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
      score === 'hot' ? 'bg-destructive/15 text-destructive' : score === 'warm' ? 'bg-warning/15 text-warning' : 'bg-info/15 text-info')}>
      {SCORE_LABELS[score] ?? score}
    </span>
  );
}
