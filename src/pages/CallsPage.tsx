import { useState } from 'react';
import { PhoneOutgoing, Search } from 'lucide-react';
import { CallList } from '@/components/assistant/CallList';
import { LiveCalls } from '@/components/assistant/LiveCalls';
import { LoadState } from '@/components/assistant/LoadState';
import { EmptyRow } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { dayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { AssistantCall } from '@/types/assistant';

const FILTERS: [string, (call: AssistantCall) => boolean][] = [
  ['All', () => true],
  ['Incoming', (call) => call.direction === 'inbound' && call.caller_type !== 'sales_spam'],
  ['Outgoing', (call) => call.direction === 'outbound'],
  ['Urgent', (call) => call.urgency === 'urgent'],
  ['Not answered', (call) => call.status === 'no_answer' || call.status === 'failed'],
  ['Spam', (call) => call.caller_type === 'sales_spam'],
];

export function CallsPage() {
  const { data, openCall } = useAssistant();
  const today = dayKey(useNow(60));
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');

  const matches = FILTERS.find(([name]) => name === filter)![1];
  const words = search.trim().toLowerCase();
  const calls = data?.calls.filter(
    (call) =>
      matches(call) &&
      [call.caller_name, call.phone, call.goal, call.summary, call.answer].some((text) => (text ?? '').toLowerCase().includes(words))
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold">Calls</h1>
        <Button onClick={() => openCall()}><PhoneOutgoing /> New call</Button>
      </header>

      {!calls ? <LoadState /> : (
        <>
          <LiveCalls calls={data!.calls} />
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-52 flex-1">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden />
              <Input aria-label="Search calls" placeholder="Search names, numbers and summaries" className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter calls">
              {FILTERS.map(([name]) => (
                <Button key={name} size="sm" variant="ghost" aria-pressed={filter === name}
                  className={cn('text-muted-foreground', filter === name && 'bg-secondary text-foreground')} onClick={() => setFilter(name)}>
                  {name}
                </Button>
              ))}
            </div>
          </div>
          <div className="rounded-lg border bg-card">
            {calls.length === 0 ? (
              <EmptyRow>{data!.calls.length === 0 ? 'No calls yet. Start one with New call, or ring your assistant\'s number.' : 'No calls match. Try another search or filter.'}</EmptyRow>
            ) : (
              <CallList calls={calls} today={today} showDay />
            )}
          </div>
        </>
      )}
    </div>
  );
}
