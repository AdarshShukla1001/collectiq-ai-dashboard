import { dayKey } from '@/lib/dates';

/** The columns of a loan call that the totals are counted from. */
export interface CallRow {
  campaign_id: string | null;
  call_status: string;
  call_outcome: string | null;
  ptp_amount: number | null;
  started_at: string | null;
}

const OUTCOMES: [string, string, string][] = [
  ['ptp_confirmed', 'PTP Confirmed', '#00E5A0'],
  ['callback_requested', 'Callback', '#F5A623'],
  ['escalate', 'Escalated', '#A78BFA'],
  ['disputed', 'Disputed', '#FF4757'],
  ['no_answer', 'No Answer', '#4E5464'],
  ['failed', 'Failed', '#C2410C'],
  ['unclear', 'Unclear', '#8A8F9E'],
];

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const hourInIndia = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });
const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

function count(rows: CallRow[]) {
  // Waiting and skipped borrowers have not been called.
  const calls = rows.filter((row) => !['queued', 'skipped'].includes(row.call_status));
  const completed = calls.filter((row) => row.call_status === 'completed');
  const promised = completed.filter((row) => row.call_outcome === 'ptp_confirmed');
  return { calls, completed, promised };
}

/** Everything the dashboard and analytics screens show, counted from every loan call. */
export function loanStats(rows: CallRow[], now = new Date()) {
  const { calls, completed, promised } = count(rows);
  const today = calls.filter((row) => row.started_at && dayKey(row.started_at) === dayKey(now));

  const hours = new Map(Array.from({ length: 12 }, (_, index) => [index + 9, 0]));
  for (const { started_at } of calls) {
    const hour = started_at ? Number(hourInIndia.format(new Date(started_at))) : -1;
    if (hours.has(hour)) hours.set(hour, hours.get(hour)! + 1);
  }

  const finished = calls.filter((row) => !['initiated', 'calling'].includes(row.call_status));
  const outcomeOf = (row: CallRow) => row.call_outcome ?? (row.call_status === 'completed' ? 'unclear' : row.call_status);

  const campaigns = new Map<string, CallRow[]>();
  for (const row of rows) {
    if (row.campaign_id) campaigns.set(row.campaign_id, [...(campaigns.get(row.campaign_id) ?? []), row]);
  }

  return {
    totalCalls: calls.length,
    callsToday: today.length,
    completedToday: today.filter((row) => row.call_status === 'completed').length,
    completedCalls: completed.length,
    inProgressCalls: calls.length - finished.length,
    ptpCount: promised.length,
    ptpAmount: promised.reduce((sum, row) => sum + Number(row.ptp_amount ?? 0), 0),
    connectRate: percent(completed.length, finished.length),
    ptpRate: percent(promised.length, completed.length),
    byHour: [...hours].map(([hour, total]) => ({ hour: hourLabel(hour), count: total })),
    outcomes: OUTCOMES.flatMap(([outcome, name, color]) => {
      const value = finished.filter((row) => outcomeOf(row) === outcome).length;
      return value ? [{ name, value, color }] : [];
    }),
    byCampaign: new Map([...campaigns].map(([id, own]) => {
      const { completed: done, promised: kept } = count(own);
      return [id, { completed: done.length, ptpRate: percent(kept.length, done.length) }];
    })),
  };
}

export type LoanStats = ReturnType<typeof loanStats>;
