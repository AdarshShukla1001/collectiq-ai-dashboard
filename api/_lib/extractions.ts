import { COMPLAINT_CATEGORIES, type Priority } from './case-rules.js';

const OUTCOMES = ['ptp_confirmed', 'disputed', 'callback_requested', 'escalate', 'no_answer', 'failed'];

// How each agent's extractions are grouped in Bolna.
const COLLECTIONS = 'Collections';
const ASSISTANT = 'Assistant';

/** The answer to one extraction, or '' when it was skipped, failed or left blank. */
function answer(extractedData: unknown, category: string, name: string): string {
  const categories = extractedData as Record<string, Record<string, Record<string, unknown>>> | null | undefined;
  const result = categories?.[category]?.[name];
  // Bolna: a missing status means completed; any other status means not answered.
  if (!result || (result.status ?? 'completed') !== 'completed') return '';
  return String(result.objective ?? result.subjective ?? '').trim();
}

// Bolna is asked for a bare date or number but sometimes answers in a sentence, so
// the value is searched for. Two different values are ambiguous and give null.
function onlyValue<T>(values: T[]): T | null {
  return new Set(values).size === 1 ? values[0] : null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';

function parseDate(value: string): string | null {
  const toIso = (year: string, month: string, day: string) =>
    `${year}-${String(MONTHS.indexOf(month.toLowerCase()) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;

  const found = [
    ...[...value.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map((m) => m[0]),
    // 28th December 2026
    ...[...value.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH},?\\s+(\\d{4})\\b`, 'gi'))]
      .map((m) => toIso(m[3], m[2], m[1])),
    // December 28, 2026
    ...[...value.matchAll(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'))]
      .map((m) => toIso(m[3], m[1], m[2])),
  ];
  const iso = onlyValue(found);
  if (!iso) return null;

  const date = new Date(`${iso}T00:00:00Z`);
  // The round trip rejects impossible dates such as 2026-02-31.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** The one rupee amount in some text. Null when there is none, or more than one. */
export function parseAmount(value: string): number | null {
  const number = '(\\d[\\d,]*(?:\\.\\d+)?)';
  // Trailing words such as "45 thousand rupees" do not match, rather than being read as 45.
  const found = new RegExp(`^${number}$`).test(value)
    ? [value]
    : [...value.matchAll(new RegExp(`(?:₹|\\brs\\.?|\\binr)\\s*${number}(?![\\d,.]*\\d|\\s*(?:k\\b|thousand|lakh|crore))|${number}\\s*(?:rupees|rs\\b|inr\\b)`, 'gi'))]
        .map((m) => m[1] ?? m[2]);
  return onlyValue(found.map((n) => Number(n.replace(/,/g, '')))) || null;
}

/**
 * Reads the call outcome and promise-to-pay details from Bolna's extracted_data.
 * Anything unrecognised ("Unclear", "NA", a malformed date) becomes null.
 */
export function readExtractions(extractedData: unknown) {
  const outcome = answer(extractedData, COLLECTIONS, 'call_outcome').toLowerCase();
  return {
    outcome: OUTCOMES.includes(outcome) ? outcome : null,
    ptpDate: parseDate(answer(extractedData, COLLECTIONS, 'ptp_date')),
    ptpAmount: parseAmount(answer(extractedData, COLLECTIONS, 'ptp_amount')),
    doNotCall: answer(extractedData, COLLECTIONS, 'do_not_call').toLowerCase() === 'yes',
  };
}

const CALLER_TYPES = ['customer', 'investor', 'candidate', 'vendor', 'sales_spam', 'personal', 'unclear'];
const URGENCIES = ['urgent', 'today', 'can_wait', 'unclear'];
const CASE_TYPES = ['complaint', 'lead', 'other'];
const SEVERITIES = ['urgent', 'normal', 'low'];
const SCORES = ['hot', 'warm', 'cold'];
const RESULTS = ['done', 'partly', 'refused', 'call_back_later', 'unclear'];

/** A meeting time given in India time. Midnight stands for "a day was given, but no time". */
function parseMeetingTime(value: string): string | null {
  const date = parseDate(value);
  if (!date) return null;
  const time = value.match(/(?:T|\s)([01]\d|2[0-3]):([0-5]\d)/);
  return `${date}T${time ? `${time[1]}:${time[2]}` : '00:00'}:00+05:30`;
}

/** Reads what the front desk and errand agents learned. Missing answers become null. */
export function readAssistantExtractions(extractedData: unknown) {
  const text = (name: string) => {
    const value = answer(extractedData, ASSISTANT, name);
    return /^(?:na|n\/a|none|null|unknown|unclear|not[_ ]specified)?\.?$/i.test(value) ? null : value;
  };
  const choice = (name: string, options: string[]) => {
    const value = answer(extractedData, ASSISTANT, name).toLowerCase();
    return options.includes(value) ? value : null;
  };
  const dueDate = parseDate(text('payment_due_date') ?? '');
  const promiseDate = parseDate(text('promise_date') ?? '');

  return {
    callerName: text('caller_name'),
    callerType: choice('caller_type', CALLER_TYPES),
    urgency: choice('urgency', URGENCIES),
    result: choice('errand_result', RESULTS),
    answer: text('errand_answer'),
    payment: {
      direction: choice('payment_direction', ['collect', 'pay']),
      amount: parseAmount(text('payment_amount') ?? ''),
      // Due until the end of that day in India.
      dueAt: dueDate && `${dueDate}T23:59:00+05:30`,
    },
    // A short name for what the call is about, used as the matter's title.
    topic: text('matter_title'),
    // Something the person said they would do, with the day they gave.
    promise: {
      text: text('promise'),
      dueAt: promiseDate && `${promiseDate}T23:59:00+05:30`,
    },
    nextStep: text('next_step'),
    nextStepPerson: text('next_step_person'),
    draftReply: text('draft_reply'),
    meeting: {
      request: text('meeting_request'),
      at: parseMeetingTime(text('meeting_time') ?? ''),
    },
    caseType: choice('case_type', CASE_TYPES),
    complaint: {
      category: choice('complaint_category', COMPLAINT_CATEGORIES),
      severity: choice('severity', SEVERITIES) as Priority | null,
      /** What the customer said when asked whether it is solved. */
      solved: choice('problem_solved', ['yes', 'no']),
    },
    lead: {
      need: text('lead_need'),
      amount: text('lead_amount'),
      timing: text('lead_timing'),
      score: choice('lead_score', SCORES),
      reason: text('lead_score_reason'),
    },
    doNotCall: choice('do_not_call', ['yes']) === 'yes',
  };
}
