import { addDays, dayKey, formatDay } from '@/lib/dates';
import type { AssistantCall, CollectionsPromise, Item } from '@/types/assistant';

export interface DayData {
  calls: AssistantCall[];
  items: Item[];
  promises: CollectionsPromise[];
}

export interface DayView {
  isToday: boolean;
  calls: AssistantCall[];
  needsYou: Item[];
  payments: Item[];
  promises: CollectionsPromise[];
  drafts: Item[];
  agenda: Item[];
  /** What other people said they would do. */
  agreed: Item[];
}

export const callTime = (call: AssistantCall) => call.started_at ?? call.created_at;

const URGENCY_ORDER = ['urgent', 'today', 'can_wait'];

/**
 * Picks what the Today screen shows for one day. Today also carries over anything
 * unfinished from before; an earlier day shows what that day's calls left behind.
 */
export function viewDay({ calls, items, promises }: DayData, day: string, today: string): DayView {
  const isToday = day === today;
  const shown = items.filter((item) => {
    if (item.status === 'dismissed') return false;
    if (!isToday) return dayKey(item.created_at) === day;
    return !['done', 'broken'].includes(item.status) || dayKey(item.updated_at) === day;
  });
  const callById = new Map(calls.map((call) => [call.id, call]));
  const urgency = (item: Item) => {
    const rank = URGENCY_ORDER.indexOf(callById.get(item.call_id ?? '')?.urgency ?? '');
    return rank === -1 ? URGENCY_ORDER.length : rank;
  };
  const doneLast = (a: Item, b: Item) => Number(['done', 'broken'].includes(a.status)) - Number(['done', 'broken'].includes(b.status));
  const byDue = (a: Item, b: Item) => doneLast(a, b) || (a.due_at ?? '9').localeCompare(b.due_at ?? '9');

  return {
    isToday,
    calls: calls
      .filter((call) => dayKey(callTime(call)) === day)
      .sort((a, b) => callTime(b).localeCompare(callTime(a))),
    needsYou: shown
      .filter((item) => item.kind === 'task' && item.status === 'open')
      .sort((a, b) => urgency(a) - urgency(b) || b.created_at.localeCompare(a.created_at)),
    payments: shown.filter((item) => item.kind === 'payment').sort(byDue),
    // Collections promises cannot be ticked off here, so old ones drop away by themselves.
    promises: promises
      .filter((promise) =>
        isToday
          ? promise.ptp_date !== null && promise.ptp_date >= addDays(today, -7)
          : promise.started_at !== null && dayKey(promise.started_at) === day
      )
      .sort((a, b) => (a.ptp_date ?? '9').localeCompare(b.ptp_date ?? '9')),
    drafts: shown.filter((item) => item.kind === 'draft').sort(doneLast),
    agenda: shown
      .filter((item) => item.kind === 'meeting' || (item.kind === 'task' && item.status !== 'open'))
      .sort(byDue),
    agreed: shown.filter((item) => item.kind === 'promise').sort(byDue),
  };
}

/** Money still to come in and go out, from the same rows the Payments list shows. */
export function paymentTotals(view: DayView) {
  const open = view.payments.filter((item) => item.status !== 'done');
  const sum = (direction: Item['direction']) =>
    open.reduce((total, item) => total + (item.direction === direction ? Number(item.amount ?? 0) : 0), 0);
  return {
    collect: sum('collect') + view.promises.reduce((total, promise) => total + Number(promise.ptp_amount ?? 0), 0),
    pay: sum('pay'),
  };
}

export interface SummaryPart {
  text: string;
  /** Marks the one sentence that asks the founder to act. */
  important?: boolean;
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

/** The short summary at the top. Every number is counted from what the screen shows. */
export function summarise(view: DayView, today: string): SummaryPart[] {
  const parts: SummaryPart[] = [];
  const handled = view.calls.filter((call) => call.status === 'completed');
  const spam = handled.filter((call) => call.caller_type === 'sales_spam').length;

  parts.push({
    text: handled.length
      ? `${plural(handled.length, 'call')} handled.`
      : view.isToday ? 'No calls handled yet today.' : 'No calls were handled.',
  });

  const { collect } = paymentTotals(view);
  if (collect > 0) {
    const days = [
      ...view.payments
        .filter((item) => item.status !== 'done' && item.direction === 'collect' && item.amount)
        .map((item) => item.due_at && dayKey(item.due_at)),
      ...view.promises.filter((promise) => promise.ptp_amount).map((promise) => promise.ptp_date),
    ];
    const last = days.every(Boolean) ? (days as string[]).sort().at(-1) : undefined;
    const when = last && last >= today ? ` by ${formatDay(last, today)}` : '';
    parts.push({ text: `${rupees(collect)} promised${when}.` });
  }

  const drafts = view.drafts.filter((item) => item.status !== 'done').length;
  if (drafts) parts.push({ text: `${plural(drafts, 'draft')} ready.` });
  if (spam) parts.push({ text: `${plural(spam, 'spam call')} ended for you.` });
  if (view.needsYou.length) {
    parts.push({ text: `${plural(view.needsYou.length, 'thing needs', 'things need')} you.`, important: true });
  } else if (view.isToday && handled.length) {
    parts.push({ text: 'Nothing needs you right now.' });
  }
  return parts;
}
