import { Link } from 'react-router-dom';
import { CalendarClock, Check, ListTodo, PhoneCall } from 'lucide-react';
import { ItemMenu } from '@/components/assistant/ItemMenu';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useItemAction } from '@/hooks/use-item-action';
import { formatDayTime } from '@/lib/dates';
import { callerName, callStatusLabel } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { Item } from '@/types/assistant';

/** Approved follow-ups and the meetings people asked for. */
export function Agenda({ items, today }: { items: Item[]; today: string }) {
  return (
    <Section title="Tasks and meetings">
      {items.length === 0 && <EmptyRow>Nothing planned. Approved steps and meeting requests appear here.</EmptyRow>}
      <ul className="divide-y">
        {items.map((item) => <AgendaItem key={item.id} item={item} today={today} />)}
      </ul>
    </Section>
  );
}

function AgendaItem({ item, today }: { item: Item; today: string }) {
  const { data } = useAssistant();
  const { busy, run } = useItemAction(item);
  const done = item.status === 'done';
  const isMeeting = item.kind === 'meeting';
  // Calls are newest first, so this is the latest try.
  const call = isMeeting ? undefined : data?.calls.find((candidate) => candidate.source_item_id === item.id);
  const calling = call && ['queued', 'ringing', 'in_progress'].includes(call.status) && !done;
  const Icon = isMeeting ? CalendarClock : call ? PhoneCall : ListTodo;

  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      <Icon className={cn('mt-0.5 size-4 shrink-0', done ? 'text-muted-foreground' : 'text-info')} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className={cn('text-sm font-medium', done && 'text-muted-foreground line-through')}>{item.title}</p>
        {item.due_at && <p className="text-sm first-letter:uppercase">{formatDayTime(item.due_at, today)}</p>}
        {item.body && <p className="text-[13px] text-muted-foreground">{item.body}</p>}
        {calling && (
          <Link to={`/assistant-calls/${call.id}`} className="block text-[13px] text-primary underline-offset-4 hover:underline">
            {callStatusLabel(call)}: {callerName(call)}
          </Link>
        )}
        {done && call?.answer && (
          <Link to={`/assistant-calls/${call.id}`} className="block text-sm leading-relaxed underline-offset-4 hover:underline">{call.answer}</Link>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {!done && !calling && (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void run('done', {}, 'Marked as done')}>
            <Check /> Done
          </Button>
        )}
        {!calling && (
          <ItemMenu item={item} callGoal={isMeeting ? `Confirm the time for this: ${item.body ?? item.title}` : item.title} />
        )}
      </div>
    </li>
  );
}
