import { Link } from 'react-router-dom';
import { Check, Handshake, PhoneOutgoing } from 'lucide-react';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useItemAction } from '@/hooks/use-item-action';
import { dayKey, formatDay } from '@/lib/dates';
import { callStatusLabel } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { Item } from '@/types/assistant';

/** What people said they would do, and whether they did. */
export function Promises({ items, today }: { items: Item[]; today: string }) {
  return (
    <Section title="Promises">
      {items.length === 0 && <EmptyRow>No promises yet. When someone says what they will do, it is kept here.</EmptyRow>}
      <ul className="divide-y">
        {items.map((item) => <Agreed key={item.id} item={item} today={today} />)}
      </ul>
    </Section>
  );
}

function Agreed({ item, today }: { item: Item; today: string }) {
  const { data, openCall } = useAssistant();
  const { busy, run } = useItemAction(item);
  const contact = data?.contacts.find((candidate) => candidate.id === item.contact_id);
  const call = data?.calls.find((candidate) => candidate.source_item_id === item.id);
  const calling = call && item.status === 'approved' && ['queued', 'ringing', 'in_progress'].includes(call.status);
  const settled = item.status === 'done' || item.status === 'broken';
  const day = item.due_at && dayKey(item.due_at);
  const late = !settled && day !== null && day < today;

  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      <Handshake className={cn('mt-0.5 size-4 shrink-0', settled ? 'text-muted-foreground' : 'text-info')} aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className={cn('text-sm font-medium', settled && 'text-muted-foreground')}>{item.title}</p>
        <p className="text-[13px] text-muted-foreground">
          {contact?.name ?? 'Unknown caller'}
          {item.status === 'done' ? ', kept' : item.status === 'broken' ? ', not kept' : day && (
            <span className={cn(late && 'text-destructive')}>, {late ? 'was due' : 'by'} {formatDay(day, today)}</span>
          )}
        </p>
        {calling && <Link to={`/assistant-calls/${call.id}`} className="block text-[13px] text-primary hover:underline">{callStatusLabel(call)}</Link>}
        {!calling && call?.answer && <Link to={`/assistant-calls/${call.id}`} className="block text-sm leading-relaxed hover:underline">{call.answer}</Link>}
        {!settled && !calling && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('done', {}, 'Marked as kept')}><Check /> Kept</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => (contact ? void run('approve') : openCall({ item }))}><PhoneOutgoing /> Ask</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('broken')}>Not kept</Button>
          </div>
        )}
      </div>
    </li>
  );
}
