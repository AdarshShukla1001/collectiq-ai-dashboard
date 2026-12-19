import { Link } from 'react-router-dom';
import { PhoneOutgoing } from 'lucide-react';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useItemAction } from '@/hooks/use-item-action';
import { useNow } from '@/hooks/use-now';
import { callerName, timeAgo } from '@/lib/labels';
import { formatPhone } from '@/lib/utils';
import type { Item } from '@/types/assistant';

/** Suggested next steps waiting for the founder's decision, most urgent first. */
export function NeedsYou({ items }: { items: Item[] }) {
  return (
    <Section title="Needs you" aside={items.length > 0 && `${items.length} waiting`}>
      {items.length === 0 && <EmptyRow>Nothing is waiting for a decision. Suggestions from new calls appear here.</EmptyRow>}
      <ul className="divide-y">
        {items.map((item) => <Suggestion key={item.id} item={item} />)}
      </ul>
    </Section>
  );
}

function Suggestion({ item }: { item: Item }) {
  const { data, openCall } = useAssistant();
  const { busy, run } = useItemAction(item);
  const now = useNow(30);
  const call = data?.calls.find((candidate) => candidate.id === item.call_id);
  const contact = data?.contacts.find((candidate) => candidate.id === item.contact_id);
  const missed = data?.calls.find(
    (candidate) => candidate.source_item_id === item.id && ['no_answer', 'failed'].includes(candidate.status)
  );

  return (
    <li className="space-y-3 px-4 py-5 sm:px-5">
      {call && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          {call.urgency === 'urgent' && (
            <span className="rounded bg-destructive/15 px-1.5 py-0.5 font-medium text-destructive">Urgent</span>
          )}
          <Link to={`/assistant-calls/${call.id}`} className="underline-offset-4 hover:text-foreground hover:underline">
            From {call.direction === 'inbound' ? `${callerName(call)}'s call` : `your call to ${callerName(call)}`}, {timeAgo(call.started_at ?? call.created_at, now)}
          </Link>
        </p>
      )}
      <p className="max-w-[60ch] text-[17px] font-medium leading-snug">{item.title}</p>
      {call?.summary && <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">{call.summary}</p>}
      {missed && (
        <p className="text-sm text-warning">
          {missed.status === 'no_answer' ? `${callerName(missed)} did not answer last time.` : `The last try failed. ${missed.error_message ?? ''}`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {contact ? (
          <Button disabled={busy} onClick={() => void run('approve')}>
            <PhoneOutgoing /> {busy ? 'Starting…' : `Approve and call ${contact.name.split(' ')[0]}`}
          </Button>
        ) : (
          <Button disabled={busy} onClick={() => openCall({ item })}>
            <PhoneOutgoing /> Choose who to call
          </Button>
        )}
        <Button variant="outline" disabled={busy} onClick={() => openCall({ item })}>Edit</Button>
        <Button variant="outline" disabled={busy} onClick={() => void run('keep')}>I'll do it</Button>
        <Button variant="ghost" disabled={busy} onClick={() => void run('dismiss')}>Dismiss</Button>
      </div>
      {contact && (
        <p className="text-[13px] text-muted-foreground">
          Rings {contact.name}{contact.company ? ` at ${contact.company}` : ''}, <span className="font-mono">{formatPhone(contact.phone)}</span>
        </p>
      )}
    </li>
  );
}
