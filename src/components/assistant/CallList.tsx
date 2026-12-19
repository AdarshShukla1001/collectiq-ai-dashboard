import { Link } from 'react-router-dom';
import { PhoneIncoming, PhoneOutgoing } from 'lucide-react';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { CALLER_LABELS, callerName, callStatusLabel } from '@/lib/labels';
import { callTime } from '@/lib/today';
import { cn, formatDuration, formatPhone } from '@/lib/utils';
import type { AssistantCall } from '@/types/assistant';

/** Calls in and out, each with its one-line summary and a link to the transcript. */
export function CallList({ calls, today, showDay = false }: { calls: AssistantCall[]; today: string; showDay?: boolean }) {
  return (
    <ul className="divide-y">
      {calls.map((call) => {
        const Icon = call.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing;
        const quiet = call.caller_type === 'sales_spam';
        const time = callTime(call);
        return (
          <li key={call.id}>
            <Link to={`/assistant-calls/${call.id}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-accent/60 sm:px-5">
              <Icon className={cn('mt-0.5 size-4 shrink-0', call.status === 'failed' ? 'text-destructive' : 'text-muted-foreground')}
                aria-label={call.direction === 'inbound' ? 'Incoming' : 'Outgoing'} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className={cn('font-medium', quiet && 'text-muted-foreground')}>{callerName(call)}</span>
                  {call.caller_type && call.caller_type !== 'unclear' && (
                    <span className="text-[13px] text-muted-foreground">{CALLER_LABELS[call.caller_type]}</span>
                  )}
                  {call.urgency === 'urgent' && <span className="text-[13px] font-medium text-destructive">Urgent</span>}
                  {!call.contact_id && call.phone && (
                    <span className="font-mono text-[13px] text-muted-foreground">{formatPhone(call.phone)}</span>
                  )}
                </p>
                <p className={cn('mt-0.5 line-clamp-2 text-sm text-muted-foreground', call.answer && 'text-foreground/90')}>
                  {call.answer ?? call.summary ?? call.error_message ?? call.goal ?? callStatusLabel(call)}
                </p>
              </div>
              <div className="shrink-0 text-right text-[13px] text-muted-foreground">
                <p className="first-letter:uppercase">{showDay && `${formatDay(dayKey(time), today)}, `}{formatTime(time)}</p>
                <p>{call.status === 'completed' ? formatDuration(call.duration_seconds) : callStatusLabel(call)}</p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
