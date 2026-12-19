import { Link } from 'react-router-dom';
import { useNow } from '@/hooks/use-now';
import { useAssistant } from '@/hooks/use-assistant';
import { CATEGORY_LABELS, isLate, isOpen, STAGE_LABELS } from '@/lib/cases';
import { dayKey, formatDayTime } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { Matter } from '@/types/assistant';

/** Complaints, each with its stage and when it should be solved. */
export function ComplaintList({ complaints }: { complaints: Matter[] }) {
  const { data } = useAssistant();
  const now = useNow(60);
  const today = dayKey(now);
  return (
    <ul className="divide-y">
      {complaints.map((complaint) => {
        const contact = data?.contacts.find((candidate) => candidate.id === complaint.contact_id);
        const late = isLate(complaint, now);
        const open = isOpen(complaint);
        return (
          <li key={complaint.id}>
            <Link to={`/cases/${complaint.id}`} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 px-4 py-3.5 hover:bg-accent/60 sm:px-5">
              <span className="min-w-0 flex-1 basis-60">
                <span className={cn('block text-sm font-medium', !open && 'text-muted-foreground')}>{complaint.title}</span>
                <span className="mt-0.5 block text-[13px] text-muted-foreground">
                  {[contact?.name ?? 'Unknown caller', CATEGORY_LABELS[complaint.details.category ?? 'other']].join(' · ')}
                  {open && complaint.priority === 'urgent' && <span className="font-medium text-destructive"> · Urgent</span>}
                  {open && Boolean(complaint.details.reopened) && <span className="text-warning"> · Reopened</span>}
                </span>
              </span>
              <span className="text-[13px] sm:text-right">
                <span className={cn('block', complaint.stage === 'solved' ? 'text-primary' : 'text-foreground')}>{STAGE_LABELS[complaint.stage]}</span>
                {open && complaint.due_at && (
                  <span className={cn('block text-muted-foreground', late && 'text-destructive')}>
                    {late ? 'Late since' : 'Solve by'} {formatDayTime(complaint.due_at, today)}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
