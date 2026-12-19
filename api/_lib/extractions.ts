const OUTCOMES = ['ptp_confirmed', 'disputed', 'callback_requested', 'escalate', 'no_answer', 'failed'];

// The category the collections agent's extractions are grouped under in Bolna.
const CATEGORY = 'Collections';

/** The answer to one extraction, or '' when it was skipped, failed or left blank. */
function answer(extractedData: unknown, name: string): string {
  const categories = extractedData as Record<string, Record<string, Record<string, unknown>>> | null | undefined;
  const result = categories?.[CATEGORY]?.[name];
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

function parseAmount(value: string): number | null {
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
  const outcome = answer(extractedData, 'call_outcome').toLowerCase();
  return {
    outcome: OUTCOMES.includes(outcome) ? outcome : null,
    ptpDate: parseDate(answer(extractedData, 'ptp_date')),
    ptpAmount: parseAmount(answer(extractedData, 'ptp_amount')),
  };
}
