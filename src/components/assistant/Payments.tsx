import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react';
import { ItemMenu } from '@/components/assistant/ItemMenu';
import { EmptyRow, Section } from '@/components/assistant/Section';
import { Button } from '@/components/ui/button';
import { useItemAction } from '@/hooks/use-item-action';
import { dayKey, formatDay } from '@/lib/dates';
import { paymentTotals, type DayView } from '@/lib/today';
import { cn } from '@/lib/utils';
import type { Item } from '@/types/assistant';

const rupees = (amount: number) => `₹${Number(amount).toLocaleString('en-IN')}`;

/** Money to collect and to pay, including promises made on collections calls. */
export function Payments({ view, today }: { view: DayView; today: string }) {
  const totals = paymentTotals(view);
  const empty = view.payments.length + view.promises.length === 0;
  return (
    <Section title="Payments">
      {empty ? (
        <EmptyRow>No payments yet. Amounts people mention on calls appear here.</EmptyRow>
      ) : (
        <>
          <dl className="grid grid-cols-2 divide-x border-b">
            <Total label="To collect" amount={totals.collect} />
            <Total label="To pay" amount={totals.pay} />
          </dl>
          <ul className="divide-y">
            {view.payments.map((item) => <Payment key={item.id} item={item} today={today} />)}
            {view.promises.map((promise) => (
              <Row key={promise.id} collect amount={promise.ptp_amount}
                title={`Payment from ${promise.borrower_name}`}
                due={promise.ptp_date} today={today}
                tag={<Link to={`/calls/${promise.id}`} className="underline underline-offset-4 hover:text-foreground">Collections</Link>} />
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function Total({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="px-4 py-4 sm:px-5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-mono text-xl font-semibold tabular-nums tracking-tight">{rupees(amount)}</dd>
    </div>
  );
}

function Payment({ item, today }: { item: Item; today: string }) {
  const { busy, run } = useItemAction(item);
  const done = item.status === 'done';
  const collect = item.direction === 'collect';
  const about = item.amount ? `the payment of ${rupees(item.amount)}` : 'the pending payment';
  return (
    <Row collect={collect} amount={item.amount} title={item.title} due={item.due_at && dayKey(item.due_at)} today={today} done={done}
      actions={
        <>
          {!done && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void run('done', {}, collect ? 'Marked as received' : 'Marked as paid')}>
              <Check /> {collect ? 'Received' : 'Paid'}
            </Button>
          )}
          <ItemMenu item={item} callGoal={collect ? `Ask politely when ${about} will be made` : `Let them know ${about} is being arranged, and confirm the amount and due date`} />
        </>
      } />
  );
}

function Row({ collect, amount, title, due, today, done, tag, actions }: {
  collect: boolean; amount: number | null; title: string; due: string | null; today: string;
  done?: boolean; tag?: ReactNode; actions?: ReactNode;
}) {
  const overdue = !done && due !== null && due < today;
  const Icon = collect ? ArrowDownLeft : ArrowUpRight;
  return (
    <li className="space-y-2 px-4 py-3.5 sm:px-5">
      <div className="flex items-start gap-3">
        <Icon className={cn('mt-0.5 size-4 shrink-0', collect ? 'text-primary' : 'text-warning')} aria-label={collect ? 'To collect' : 'To pay'} />
        <p className={cn('min-w-0 flex-1 text-sm font-medium', done && 'text-muted-foreground line-through')}>{title}</p>
        <p className={cn('font-mono text-sm font-medium tabular-nums', done && 'text-muted-foreground')}>{amount ? rupees(amount) : 'No amount'}</p>
      </div>
      <div className="flex min-h-8 items-center justify-between gap-2 pl-7">
        <p className="flex flex-wrap gap-x-2 text-[13px] text-muted-foreground">
          <span className={cn(overdue && 'text-destructive')}>
            {done ? (collect ? 'Received' : 'Paid') : due ? `${overdue ? 'Was due' : 'Due'} ${formatDay(due, today)}` : 'No date given'}
          </span>
          {tag}
        </p>
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>
    </li>
  );
}
