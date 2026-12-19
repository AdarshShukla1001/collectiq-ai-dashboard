import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApiAction } from '@/hooks/use-api-action';
import { useAssistant } from '@/hooks/use-assistant';
import { LOAN_LABELS, loanState } from '@/lib/cases';
import { dayKey, formatDay } from '@/lib/dates';
import { cn, formatRupees } from '@/lib/utils';
import type { Loan } from '@/types/assistant';

/** One loan with where it stands, and a button for when the money arrives. */
export function LoanRow({ loan, today }: { loan: Loan; today: string }) {
  const { data } = useAssistant();
  const { busy, run } = useApiAction();
  const state = loanState(loan, today);
  const paid = state === 'paid';
  const dispute = data?.matters.find((matter) => matter.loan_id === loan.id && matter.type === 'complaint' && matter.stage !== 'solved');
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 text-sm sm:px-5">
      <div className="min-w-0 flex-1 basis-40">
        {loan.contact_id
          ? <Link to={`/contacts/${loan.contact_id}`} className="font-medium underline-offset-4 hover:underline">{loan.borrower_name}</Link>
          : <span className="font-medium">{loan.borrower_name}</span>}
        <p className="font-mono text-[13px] text-muted-foreground">{loan.loan_account}</p>
      </div>
      <div className="order-3 basis-36 grow sm:order-none sm:grow-0">
        {dispute && state === 'disputed'
          ? <Link to={`/cases/${dispute.id}`} className="text-warning underline-offset-4 hover:underline">Disputed</Link>
          : <span className={cn(state === 'broken' && 'text-destructive', state === 'paid' && 'text-primary')}>{LOAN_LABELS[state]}</span>}
        <p className="text-[13px] text-muted-foreground">
          {(state === 'promised' || state === 'broken') && loan.promised_date ? `${state === 'broken' ? 'Was for' : 'For'} ${formatDay(loan.promised_date, today)}`
            : paid ? loan.paid_at && formatDay(dayKey(loan.paid_at), today) : `Due ${formatDay(loan.due_date, today)}`}
        </p>
      </div>
      <p className={cn('w-24 text-right font-mono font-medium tabular-nums', paid && 'text-muted-foreground')}>{formatRupees(loan.overdue_amount)}</p>
      <Button size="sm" variant={paid ? 'ghost' : 'outline'} className="order-4 w-28 sm:order-none" disabled={busy}
        onClick={() => void run('/api/loans', { id: loan.id, action: paid ? 'due' : 'paid' }, paid ? 'Marked as due again' : 'Marked as paid')}>
        {paid ? 'Not paid' : <><Check /> Mark paid</>}
      </Button>
    </li>
  );
}
