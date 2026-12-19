import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, PhoneOutgoing } from 'lucide-react';
import { Agenda } from '@/components/assistant/Agenda';
import { CallList } from '@/components/assistant/CallList';
import { Drafts } from '@/components/assistant/Drafts';
import { LiveCalls } from '@/components/assistant/LiveCalls';
import { LoadState } from '@/components/assistant/LoadState';
import { NativeSelect } from '@/components/assistant/NativeSelect';
import { NeedsYou } from '@/components/assistant/NeedsYou';
import { Promises } from '@/components/assistant/Promises';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { ScoreBadge } from '@/components/cases/ScoreBadge';
import { Button } from '@/components/ui/button';
import { useApiAction } from '@/hooks/use-api-action';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { CATEGORY_LABELS, isLate, isOpen, PRIORITY_LABELS, SOURCE_LABELS, STAGE_LABELS } from '@/lib/cases';
import { dayKey, formatDayTime } from '@/lib/dates';
import { cn, formatPhone } from '@/lib/utils';
import { STAGES } from '../../api/_lib/case-rules';

/** One complaint or lead: where it stands, what happens next, and every call about it. */
export function CasePage() {
  const { id } = useParams<{ id: string }>();
  const { data, openCall } = useAssistant();
  const { busy, run } = useApiAction();
  const now = useNow(60);
  const today = dayKey(now);
  if (!data) return <LoadState />;

  const matter = data.matters.find((candidate) => candidate.id === id);
  if (!matter) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <p className="font-medium">This case was not found</p>
        <Link to="/today" className="text-sm text-info hover:underline">Go to Today</Link>
      </div>
    );
  }

  const lead = matter.type === 'lead';
  const open = isOpen(matter);
  const late = isLate(matter, now);
  const contact = data.contacts.find((candidate) => candidate.id === matter.contact_id);
  const loan = data.loans.find((candidate) => candidate.id === matter.loan_id);
  const calls = data.calls.filter((call) => call.matter_id === matter.id);
  const items = data.items.filter((item) => item.matter_id === matter.id && item.status !== 'dismissed');
  const tasks = items.filter((item) => item.kind === 'task');
  const agenda = items.filter((item) => item.kind === 'meeting' || (item.kind === 'task' && item.status !== 'open'));
  const drafts = items.filter((item) => item.kind === 'draft');
  const promises = items.filter((item) => item.kind === 'promise');
  const waiting = tasks.filter((item) => item.status === 'open');
  const calling = calls.some((call) => ['queued', 'ringing', 'in_progress'].includes(call.status));
  const { category, wants, reopened, need, amount, timing, score, reason } = matter.details;
  const facts: [string, string | null | undefined][] = lead
    ? [['Needs', need], ['Amount', amount], ['When', timing], ['Why this score', reason]]
    : [['About', CATEGORY_LABELS[category ?? 'other']], ['What they said', wants], ['Came back unsolved', reopened ? `${reopened} time${reopened > 1 ? 's' : ''}` : null]];
  const known = facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
  const move = (stage: string) => run('/api/cases', { action: 'move', id: matter.id, stage }, `Moved to ${STAGE_LABELS[stage]}`);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link to={lead ? '/leads' : '/complaints'} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {lead ? 'All leads' : 'All complaints'}
      </Link>

      <header className="space-y-4">
        <div className="space-y-1.5">
          <h1 className="max-w-[40ch] text-balance text-[22px] font-bold leading-snug">{matter.title} {score && <ScoreBadge score={score} />}</h1>
          <p className="text-sm text-muted-foreground">
            {contact
              ? <><Link to={`/contacts/${contact.id}`} className="text-foreground underline-offset-4 hover:underline">{contact.name}</Link> · <span className="font-mono">{formatPhone(contact.phone)}</span></>
              : 'Unknown caller'}
            {' · '}{SOURCE_LABELS[matter.source]}
            {loan && <> · <Link to={`/loans?search=${encodeURIComponent(loan.loan_account)}`} className="text-info underline-offset-4 hover:underline">Loan {loan.loan_account}</Link></>}
          </p>
          {!lead && matter.type === 'complaint' && open && matter.due_at && (
            <p className={cn('text-sm', late ? 'text-destructive' : 'text-muted-foreground')}>
              {late ? 'Late since' : 'Solve by'} {formatDayTime(matter.due_at, today)}
            </p>
          )}
          {loan?.status === 'disputed' && <p className="text-sm text-warning">Reminder calls for this loan are stopped until this is solved.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect aria-label="Stage" className="w-56" disabled={busy} value={matter.stage} onChange={(event) => void move(event.target.value)}>
            {STAGES[matter.type].map((stage) => <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>)}
          </NativeSelect>
          {matter.type === 'complaint' && (
            <NativeSelect aria-label="How urgent" className="w-32" disabled={busy} value={matter.priority}
              onChange={(event) => void run('/api/cases', { action: 'edit', id: matter.id, title: matter.title, priority: event.target.value }, 'Saved')}>
              {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          )}
          <Button variant="outline" onClick={() => openCall({ matterId: matter.id, contactId: lead ? matter.contact_id : null })}><PhoneOutgoing /> New call</Button>
          {matter.type === 'complaint' && open && contact && (
            <Button variant="outline" disabled={busy || calling} onClick={() => void run('/api/cases', { action: 'check', id: matter.id }, `Calling ${contact.name}`)}>
              <Check /> Ask if it is solved
            </Button>
          )}
        </div>
      </header>

      <LiveCalls calls={calls} />
      {waiting.length > 0 && <NeedsYou items={waiting} />}

      {known.length > 0 && (
        <Section title="Details">
          <dl className="divide-y">
            {known.map(([label, value]) => (
              <div key={label} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[10rem_1fr] sm:px-5">
                <dt className="text-muted-foreground">{label}</dt><dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
      {promises.length > 0 && <Promises items={promises} today={today} />}
      {drafts.length > 0 && <Drafts items={drafts} />}
      {agenda.length > 0 && <Agenda items={agenda} today={today} />}

      <Section title="Calls about this">
        {calls.length === 0 ? <EmptyRow>No assistant calls about this yet.</EmptyRow> : <CallList calls={calls} today={today} showDay />}
        {matter.loan_call_id && (
          <p className="border-t px-4 py-3 text-sm sm:px-5"><Link to={`/calls/${matter.loan_call_id}`} className="text-info underline-offset-4 hover:underline">See the loan call where they disputed it</Link></p>
        )}
      </Section>
    </div>
  );
}
