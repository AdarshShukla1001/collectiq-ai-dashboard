import { normalizePhone } from './phone.js'

/** Reading uploaded loans. Used by the upload screen, and again by the server before saving. */
export interface LoanRow {
  name: string
  phone: string
  loan_account: string
  overdue_amount: number
  due_date: string
  language: string
  bucket: string
}

export const MAX_LOANS = 1000
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const BUCKETS = ['0-30', '31-60', '61-90', '90+']

/** Reads "₹1,25,000", "Rs. 45000/-" or "45000.50". Null for anything doubtful, never a guess. */
export function readAmount(value: unknown): number | null {
  const text = String(value ?? '').trim().replace(/^(?:₹|rs\.?|inr)\s*/i, '').replace(/\s*(?:\/-|rs\.?|inr)$/i, '')
  // Either no commas, or commas in groups as in 1,25,000 and 125,000.
  if (!/^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d{1,2})?$/.test(text)) return null
  const amount = Number(text.replace(/,/g, ''))
  return amount > 0 ? amount : null
}

/** Reads 2026-11-15, 15/11/2026, 15-11-2026 or 15 Nov 2026. The day comes first, as in India. */
export function readDay(value: unknown): string | null {
  const text = String(value ?? '').trim()
  let parts: [string, string, string] | null = null
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (match) parts = [match[1], match[2], match[3]]
  match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (match) parts = [match[3], match[2], match[1]]
  match = text.match(/^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})$/i)
  if (match) parts = [match[3], String(MONTHS.indexOf(match[2].toLowerCase()) + 1), match[1]]
  if (!parts) return null
  const iso = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null
}

function bucketFor(dueDate: string, now: Date): string {
  const days = Math.floor((now.getTime() - Date.parse(`${dueDate}T00:00:00+05:30`)) / 86_400_000)
  return days <= 30 ? BUCKETS[0] : days <= 60 ? BUCKETS[1] : days <= 90 ? BUCKETS[2] : BUCKETS[3]
}

/** Checks rows and splits them into those that can be saved and the problems with the rest. */
export function readLoanRows(raw: Record<string, unknown>[], now = new Date()) {
  const rows: LoanRow[] = []
  const errors: string[] = []
  const accounts = new Set<string>()

  raw.forEach((source, index) => {
    const text = (key: string) => String(source[key] ?? '').trim()
    const phone = normalizePhone(text('phone'))
    const amount = readAmount(source.overdue_amount)
    const due = readDay(source.due_date)
    const account = text('loan_account')
    const problems = [
      !text('name') && 'the name is missing',
      !phone && `"${text('phone')}" is not a mobile number`,
      !account && 'the loan account is missing',
      account && accounts.has(account) && `loan account ${account} appears twice`,
      amount === null && `"${text('overdue_amount')}" is not an amount`,
      !due && `"${text('due_date')}" is not a date`,
    ].filter(Boolean)
    if (account) accounts.add(account)
    if (problems.length || !phone || amount === null || !due) {
      // The upload screen numbers rows itself, as it leaves some out.
      errors.push(`Row ${Number(source.row) || index + 1}: ${problems.join(', ')}`)
      return
    }
    rows.push({
      name: text('name').slice(0, 120), phone, loan_account: account, overdue_amount: amount, due_date: due,
      language: text('language').toLowerCase() || 'hindi',
      bucket: BUCKETS.includes(text('bucket')) ? text('bucket') : bucketFor(due, now),
    })
  })
  return { rows, errors }
}
