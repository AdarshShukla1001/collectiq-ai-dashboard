import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IndianRupee, MessageSquareWarning, PhoneIncoming, PhoneOutgoing, Target, type LucideIcon } from 'lucide-react';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { LoanRow } from '@/components/cases/LoanRow';
import { useAssistant } from '@/hooks/use-assistant';
import { STAGE_LABELS } from '@/lib/cases';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { callStatusLabel } from '@/lib/labels';
import { supabase } from '@/lib/supabase';
import { callTime } from '@/lib/today';
import { outcomeLabel } from '@/lib/utils';
import type { Contact } from '@/types/assistant';

interface LoanCallRow { id: string; started_at: string | null; summary: string | null; call_outcome: string | null; loan_account: string }
interface Entry { id: string; at: string; icon: LucideIcon; title: string; text: string | null; note: string; to: string }

/** Everything that has happened with one person, newest first. */
export function ContactHistory({ contact, today }: { contact: Contact; today: string }) {
  const { data } = useAssistant();
  const [loanCalls, setLoanCalls] = useState<LoanCallRow[]>([]);
  useEffect(() => {
    void supabase.from('calls').select('id, started_at, summary, call_outcome, loan_account').eq('contact_id', contact.id)
      .not('started_at', 'is', null).order('started_at', { ascending: false }).limit(100)
      .then(({ data: rows }: { data: LoanCallRow[] | null }) => setLoanCalls(rows ?? []));
    // Read again whenever the shared data reloads, which any new call causes.
  }, [contact.id, data]);
  if (!data) return null;

  const loans = data.loans.filter((loan) => loan.contact_id === contact.id);
  const entries: Entry[] = [
    ...data.calls.filter((call) => call.contact_id === contact.id).map((call) => ({
      id: call.id, at: callTime(call), icon: call.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing,
      title: call.direction === 'inbound' ? 'Called you' : call.goal ?? 'Your call', text: call.answer ?? call.summary,
      note: callStatusLabel(call), to: `/assistant-calls/${call.id}`,
    })),
    ...loanCalls.map((call) => ({
      id: call.id, at: call.started_at!, icon: IndianRupee, title: `Reminder for loan ${call.loan_account}`,
      text: call.summary, note: call.call_outcome ? outcomeLabel(call.call_outcome) : '', to: `/calls/${call.id}`,
    })),
    ...data.matters.filter((matter) => matter.contact_id === contact.id && matter.type !== 'general').map((matter) => ({
      id: matter.id, at: matter.created_at, icon: matter.type === 'lead' ? Target : MessageSquareWarning,
      title: `${matter.type === 'lead' ? 'Became a lead' : 'Complained'}: ${matter.title}`, text: null,
      note: STAGE_LABELS[matter.stage], to: `/cases/${matter.id}`,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <>
      {loans.length > 0 && <Section title="Loans"><ul className="divide-y">{loans.map((loan) => <LoanRow key={loan.id} loan={loan} today={today} />)}</ul></Section>}
      <Section title="History">
        {entries.length === 0 && <EmptyRow>Nothing with {contact.name} yet.</EmptyRow>}
        <ol className="divide-y">
          {entries.map(({ id, at, icon: Icon, title, text, note, to }) => (
            <li key={id}>
              <Link to={to} className="flex items-start gap-3 px-4 py-3.5 text-sm hover:bg-accent/60 sm:px-5">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium">{title}</span>
                  {text && <span className="mt-0.5 line-clamp-2 text-muted-foreground">{text}</span>}
                </span>
                <span className="shrink-0 text-right text-[13px] text-muted-foreground">
                  <span className="block first-letter:uppercase">{formatDay(dayKey(at), today)}, {formatTime(at)}</span>{note}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
