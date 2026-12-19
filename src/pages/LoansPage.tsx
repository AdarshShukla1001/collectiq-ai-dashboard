import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Upload } from 'lucide-react';
import { LoadState } from '@/components/assistant/LoadState';
import { EmptyRow } from '@/components/assistant/Section';
import { FilterButtons } from '@/components/cases/FilterButtons';
import { LoanRow } from '@/components/cases/LoanRow';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAssistant } from '@/hooks/use-assistant';
import { useNow } from '@/hooks/use-now';
import { LOAN_LABELS, loanState, type LoanState } from '@/lib/cases';
import { dayKey } from '@/lib/dates';
import { formatRupees } from '@/lib/utils';

const ORDER: LoanState[] = ['broken', 'due', 'promised', 'disputed', 'paid'];

/** Every loan once, however many campaigns it has been in. */
export function LoansPage() {
  const { data } = useAssistant();
  const today = dayKey(useNow(60));
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [filter, setFilter] = useState<LoanState | 'all'>('all');
  if (!data) return <LoadState />;

  const words = search.trim().toLowerCase();
  const found = data.loans.filter((loan) => `${loan.borrower_name} ${loan.loan_account}`.toLowerCase().includes(words));
  const inState = (state: LoanState | 'all') => found.filter((loan) => state === 'all' || loanState(loan, today) === state);
  const loans = inState(filter).sort((a, b) =>
    ORDER.indexOf(loanState(a, today)) - ORDER.indexOf(loanState(b, today)) || a.due_date.localeCompare(b.due_date));
  const unpaid = found.filter((loan) => loan.status !== 'paid').reduce((sum, loan) => sum + Number(loan.overdue_amount), 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold">Loans</h1>
          <p className="text-sm text-muted-foreground"><span className="font-mono text-foreground">{formatRupees(unpaid)}</span> unpaid</p>
        </div>
        <Button asChild><Link to="/upload"><Upload /> Upload loans</Link></Button>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input aria-label="Search loans" placeholder="Search name or account" className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <FilterButtons label="Filter loans" value={filter} onChange={setFilter}
          options={[{ value: 'all' as const, label: 'All', count: found.length }, ...ORDER.map((state) => ({ value: state, label: LOAN_LABELS[state], count: inState(state).length }))]} />
      </div>
      <div className="rounded-lg border bg-card">
        {loans.length === 0
          ? <EmptyRow>{data.loans.length === 0 ? 'No loans yet. Upload a CSV file to add them.' : 'No loans match.'}</EmptyRow>
          : <ul className="divide-y">{loans.map((loan) => <LoanRow key={loan.id} loan={loan} today={today} />)}</ul>}
      </div>
    </div>
  );
}
