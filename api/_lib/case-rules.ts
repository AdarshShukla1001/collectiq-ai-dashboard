// The rules for complaints and leads. No database here, so the screens use them too.

export type CaseType = 'general' | 'complaint' | 'lead'
export type Priority = 'urgent' | 'normal' | 'low'

export const STAGES: Record<CaseType, string[]> = {
  general: ['open', 'closed'],
  complaint: ['new', 'working', 'checking', 'solved'],
  lead: ['new', 'contacted', 'qualified', 'meeting', 'won', 'lost'],
}
const FINISHED = ['closed', 'solved', 'won', 'lost']
export const isFinished = (stage: string) => FINISHED.includes(stage)

export const COMPLAINT_CATEGORIES = ['payment', 'loan_terms', 'service', 'staff_behaviour', 'fraud', 'other']
export const PRIORITIES: Priority[] = ['urgent', 'normal', 'low']

const HOURS_TO_SOLVE: Record<Priority, number> = { urgent: 4, normal: 48, low: 120 }

/** When a complaint should be solved by. */
export const solveBy = (priority: Priority, from = new Date()) =>
  new Date(from.getTime() + HOURS_TO_SOLVE[priority] * 3_600_000).toISOString()

/** Where a lead stands after a conversation. It never moves backwards by itself. */
export function leadStageAfterCall(
  stage: string,
  learned: { need: string | null; score: string | null; meeting: boolean }
): string {
  if (isFinished(stage)) return stage
  const reached = learned.meeting
    ? 'meeting'
    : learned.need && (learned.score === 'hot' || learned.score === 'warm') ? 'qualified' : 'contacted'
  const order = STAGES.lead
  return order.indexOf(reached) > order.indexOf(stage) ? reached : stage
}

// Loan and campaign calls only go out in these hours, in India.
export const FIRST_HOUR = 9
export const LAST_HOUR = 19
export function inCallingHours(now = new Date()): boolean {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(now))
  return hour >= FIRST_HOUR && hour < LAST_HOUR
}
