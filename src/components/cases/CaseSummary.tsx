import { Link } from 'react-router-dom';
import type { AssistantData } from '@/lib/assistant';
import { isLate, isOpen, loanState } from '@/lib/cases';
import { dayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** How complaints, leads and loans stand right now, each linking to its screen. */
export function CaseSummary({ data, now }: { data: AssistantData; now: Date }) {
  const today = dayKey(now);
  const complaints = data.matters.filter((matter) => matter.type === 'complaint' && isOpen(matter));
  const leads = data.matters.filter((matter) => matter.type === 'lead' && isOpen(matter));
  const late = complaints.filter((matter) => isLate(matter, now)).length;
  const fresh = leads.filter((matter) => matter.stage === 'new').length;
  const unpaid = data.loans.filter((loan) => loan.status !== 'paid');
  const broken = unpaid.filter((loan) => loanState(loan, today) === 'broken').length;
  const tiles = [
    { to: '/complaints', label: 'Open complaints', count: complaints.length, note: late ? `${late} late` : 'None late', alert: late > 0 },
    { to: '/leads', label: 'Open leads', count: leads.length, note: fresh ? `${fresh} not called yet` : 'All called', alert: false },
    { to: '/loans', label: 'Unpaid loans', count: unpaid.length, note: broken ? `${broken} broken ${broken === 1 ? 'promise' : 'promises'}` : 'No broken promises', alert: broken > 0 },
  ];
  return (
    <nav aria-label="Complaints, leads and loans" className="grid divide-y rounded-lg border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {tiles.map(({ to, label, count, note, alert }) => (
        <Link key={to} to={to} className="flex items-baseline justify-between gap-3 px-4 py-3 hover:bg-accent/60 sm:block sm:px-5 sm:py-4">
          <span className="text-[13px] text-muted-foreground">{label}</span>
          <span className="flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums">{count}</span>
            <span className={cn('text-[13px] text-muted-foreground', alert && 'text-destructive')}>{note}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
