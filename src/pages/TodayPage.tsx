import { useState } from 'react';
import { ChevronLeft, ChevronRight, PhoneOutgoing } from 'lucide-react';
import { Agenda } from '@/components/assistant/Agenda';
import { Brief } from '@/components/assistant/Brief';
import { CallList } from '@/components/assistant/CallList';
import { Drafts } from '@/components/assistant/Drafts';
import { LiveCalls } from '@/components/assistant/LiveCalls';
import { LoadState } from '@/components/assistant/LoadState';
import { NeedsYou } from '@/components/assistant/NeedsYou';
import { Payments } from '@/components/assistant/Payments';
import { Promises } from '@/components/assistant/Promises';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { CaseSummary } from '@/components/cases/CaseSummary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { addDays, dayKey } from '@/lib/dates';
import { summarise, viewDay } from '@/lib/today';

const longDate = (day: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));

export function TodayPage() {
  const { data, openCall } = useAssistant();
  const now = useNow(60);
  const today = dayKey(now);
  // Null follows the current day, so a tab left open overnight moves on by itself.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const choose = (next: string) => setPicked(next && next < today ? next : null);

  const view = data && viewDay(data, day, today);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[15px] font-semibold">{day === today ? 'Today' : 'Earlier day'}</h1>
          <p className="text-sm text-muted-foreground">{longDate(day)}</p>
        </div>
        <div className="order-last flex w-full items-center gap-1 sm:order-none sm:ml-auto sm:w-auto">
          <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => choose(addDays(day, -1))}><ChevronLeft /></Button>
          <Input type="date" aria-label="Choose a day" className="w-[9.5rem]" max={today} value={day} onChange={(event) => choose(event.target.value)} />
          <Button variant="ghost" size="icon" aria-label="Next day" disabled={day === today} onClick={() => choose(addDays(day, 1))}><ChevronRight /></Button>
        </div>
        <Button onClick={() => openCall()}><PhoneOutgoing /> New call</Button>
      </header>

      {!view ? <LoadState /> : (
        <>
          <Brief parts={summarise(view, today)} />
          <LiveCalls calls={data.calls} />
          {view.isToday && <CaseSummary data={data} now={now} />}
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="space-y-6">
              <NeedsYou items={view.needsYou} />
              <Drafts items={view.drafts} />
            </div>
            <div className="space-y-6">
              <Payments view={view} today={today} />
              <Promises items={view.agreed} today={today} />
              <Agenda items={view.agenda} today={today} />
            </div>
          </div>
          <Section title="Calls" aside={view.calls.length > 0 && `${view.calls.length} in and out`}>
            {view.calls.length === 0
              ? <EmptyRow>{view.isToday ? 'No calls yet today. Start one with New call.' : 'There were no calls on this day.'}</EmptyRow>
              : <CallList calls={view.calls} today={today} />}
          </Section>
        </>
      )}
    </div>
  );
}
