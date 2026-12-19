import { isFinished } from '../../api/_lib/case-rules';
import type { CallCampaign, Loan, Matter } from '@/types/assistant';

export const STAGE_LABELS: Record<string, string> = {
  open: 'Open', closed: 'Closed',
  new: 'New', working: 'Working on it', checking: 'Checking with customer', solved: 'Solved',
  contacted: 'Contacted', qualified: 'Qualified', meeting: 'Meeting', won: 'Won', lost: 'Lost',
};
export const CATEGORY_LABELS: Record<string, string> = {
  payment: 'Payment', loan_terms: 'Loan terms', service: 'Service', staff_behaviour: 'Staff behaviour', fraud: 'Fraud', other: 'Other',
};
export const PRIORITY_LABELS: Record<Matter['priority'], string> = { urgent: 'Urgent', normal: 'Normal', low: 'Low' };
export const SOURCE_LABELS: Record<Matter['source'], string> = {
  call: 'From a call', form: 'Added by hand', csv: 'From a file', loan: 'From a loan call',
};
export const SCORE_LABELS: Record<string, string> = { hot: 'Hot', warm: 'Warm', cold: 'Cold' };
export const CAMPAIGN_TYPES: [CallCampaign['type'], string][] = [
  ['lead', 'Lead follow-up'], ['feedback', 'Feedback'], ['general', 'Something else'],
];

export const isOpen = (matter: Matter) => !isFinished(matter.stage);
export const isLate = (matter: Matter, now: Date) =>
  matter.type === 'complaint' && isOpen(matter) && matter.due_at !== null && Date.parse(matter.due_at) < now.getTime();

/** Open complaints first, the one due soonest at the top. Solved ones follow, newest first. */
export function sortComplaints(matters: Matter[]): Matter[] {
  return [...matters].sort((a, b) =>
    Number(isOpen(b)) - Number(isOpen(a)) ||
    (isOpen(a) ? (a.due_at ?? '9').localeCompare(b.due_at ?? '9') : b.created_at.localeCompare(a.created_at))
  );
}

export type LoanState = Loan['status'] | 'broken';

/** A promise whose day has passed without the loan being marked as paid is broken. */
export const loanState = (loan: Loan, today: string): LoanState =>
  loan.status === 'promised' && loan.promised_date !== null && loan.promised_date < today ? 'broken' : loan.status;

export const LOAN_LABELS: Record<LoanState, string> = {
  due: 'Due', promised: 'Promised', broken: 'Promise broken', disputed: 'Disputed', paid: 'Paid',
};
