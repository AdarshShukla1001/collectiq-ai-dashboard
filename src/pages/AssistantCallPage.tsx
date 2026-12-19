import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, PhoneOutgoing } from 'lucide-react';
import { Agenda } from '@/components/assistant/Agenda';
import { Drafts } from '@/components/assistant/Drafts';
import { LoadState } from '@/components/assistant/LoadState';
import { NeedsYou } from '@/components/assistant/NeedsYou';
import { Payments } from '@/components/assistant/Payments';
import { Promises } from '@/components/assistant/Promises';
import { Section } from '@/components/assistant/Section';
import { Transcript } from '@/components/assistant/Transcript';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { CALLER_LABELS, callerName, callStatusLabel, URGENCY_LABELS } from '@/lib/labels';
import { callTime, type DayView } from '@/lib/today';
import { formatDuration, formatPhone } from '@/lib/utils';

export function AssistantCallPage() {
  const { id } = useParams<{ id: string }>();
  const { data, openCall } = useAssistant();
  const today = dayKey(useNow(60));
  if (!data) return <LoadState />;

  const call = data.calls.find((candidate) => candidate.id === id);
  if (!call) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <p className="font-medium">This call was not found</p>
        <Link to="/assistant-calls" className="text-sm text-info hover:underline">See all calls</Link>
      </div>
    );
  }

  const left = data.items.filter((item) => item.call_id === call.id && item.status !== 'dismissed');
  const needsYou = left.filter((item) => item.kind === 'task' && item.status === 'open');
  const drafts = left.filter((item) => item.kind === 'draft');
  const agenda = left.filter((item) => item.kind === 'meeting' || (item.kind === 'task' && item.status !== 'open'));
  const payments = left.filter((item) => item.kind === 'payment');
  const paymentView: DayView = { isToday: true, calls: [], needsYou: [], payments, promises: [], drafts: [], agenda: [], agreed: [] };
  const agreed = left.filter((item) => item.kind === 'promise');
  const matter = data.matters.find((candidate) => candidate.id === call.matter_id && candidate.type !== 'general');
  const facts = [
    call.direction === 'inbound' ? 'Incoming' : 'Outgoing',
    `${formatDay(dayKey(callTime(call)), today)}, ${formatTime(callTime(call))}`,
    call.duration_seconds ? formatDuration(call.duration_seconds) : null,
    callStatusLabel(call),
    call.caller_type && CALLER_LABELS[call.caller_type],
    call.urgency && call.urgency !== 'unclear' ? URGENCY_LABELS[call.urgency] : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link to="/assistant-calls" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All calls
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[22px] font-bold">
            {call.contact_id ? <Link to={`/contacts/${call.contact_id}`} className="underline-offset-4 hover:underline">{callerName(call)}</Link> : callerName(call)}
          </h1>
          <p className="font-mono text-sm text-muted-foreground">{formatPhone(call.phone ?? '')}</p>
          <p className="text-sm text-muted-foreground">{facts.join(' · ')}</p>
          {matter && <Link to={`/cases/${matter.id}`} className="inline-block text-sm text-info underline-offset-4 hover:underline">{matter.type === 'lead' ? 'Lead' : 'Complaint'}: {matter.title}</Link>}
        </div>
        {call.contact_id && (
          <Button variant="outline" onClick={() => openCall({ contactId: call.contact_id, goal: call.direction === 'outbound' ? (call.goal ?? '') : '' })}>
            <PhoneOutgoing /> Call again
          </Button>
        )}
      </header>

      {call.error_message && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">{call.error_message}</p>}

      {(call.answer || call.summary) && (
        <div className="space-y-2">
          {call.answer && <p className="max-w-[50ch] text-balance text-xl font-medium leading-snug">{call.answer}</p>}
          {call.summary && <p className="max-w-[65ch] text-[15px] leading-relaxed text-muted-foreground">{call.summary}</p>}
        </div>
      )}

      {call.goal && (
        <Section title="What you asked for">
          <div className="space-y-2 px-4 py-4 text-sm sm:px-5">
            <p>{call.goal}</p>
            {call.questions.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {call.questions.map((question) => <li key={question}>{question}</li>)}
              </ul>
            )}
          </div>
        </Section>
      )}

      {needsYou.length > 0 && <NeedsYou items={needsYou} />}
      {payments.length > 0 && <Payments view={paymentView} today={today} />}
      {drafts.length > 0 && <Drafts items={drafts} />}
      {agreed.length > 0 && <Promises items={agreed} today={today} />}
      {agenda.length > 0 && <Agenda items={agenda} today={today} />}

      <Section title="Transcript">
        <div className="px-4 py-5 sm:px-5">
          {['queued', 'ringing', 'in_progress'].includes(call.status)
            ? <p className="text-sm text-muted-foreground">The transcript appears here when the call ends.</p>
            : <Transcript text={call.transcript} name={callerName(call)} />}
        </div>
      </Section>
    </div>
  );
}
