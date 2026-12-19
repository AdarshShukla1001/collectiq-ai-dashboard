import type { AssistantCall, CallerType, CallResult, Relationship, Urgency } from '@/types/assistant';

export const RELATIONSHIPS: [Relationship, string][] = [
  ['customer', 'Customer'],
  ['lead', 'Lead'],
  ['vendor', 'Vendor'],
  ['investor', 'Investor'],
  ['candidate', 'Candidate'],
  ['personal', 'Personal'],
  ['other', 'Other'],
];
export const relationshipLabel = (value: Relationship) => new Map(RELATIONSHIPS).get(value) ?? 'Other';

export const CALLER_LABELS: Record<CallerType, string> = {
  customer: 'Customer', investor: 'Investor', candidate: 'Candidate', vendor: 'Vendor',
  sales_spam: 'Spam', personal: 'Personal', unclear: 'Not sure who',
};

export const URGENCY_LABELS: Record<Urgency, string> = {
  urgent: 'Urgent', today: 'Today', can_wait: 'Can wait', unclear: 'Urgency unclear',
};

export const RESULT_LABELS: Record<CallResult, string> = {
  done: 'Got an answer', partly: 'Partly answered', refused: 'Refused', call_back_later: 'Asked to call later', unclear: 'No clear answer',
};

/** What happened on a call, in a few words. */
export function callStatusLabel(call: AssistantCall): string {
  switch (call.status) {
    case 'queued': return 'Waiting to dial';
    case 'ringing': return 'Ringing';
    case 'in_progress': return 'On the call';
    case 'no_answer': return call.direction === 'inbound' ? 'Hung up early' : 'No answer';
    case 'failed': return 'Call failed';
    case 'completed': return call.result ? RESULT_LABELS[call.result] : 'Finished';
  }
}

export const callerName = (call: AssistantCall) => call.caller_name ?? (call.phone ? 'Unknown caller' : 'Hidden number');

// A call Bolna never finished reporting stops counting as live after this long.
const LIVE_FOR_MS = 30 * 60_000;

export function isLive(call: AssistantCall, now: Date): boolean {
  return (
    ['queued', 'ringing', 'in_progress'].includes(call.status) &&
    now.getTime() - new Date(call.started_at ?? call.created_at).getTime() < LIVE_FOR_MS
  );
}

export function timeAgo(date: string, now: Date): string {
  const minutes = Math.round((now.getTime() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  const days = Math.round(minutes / (24 * 60));
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
