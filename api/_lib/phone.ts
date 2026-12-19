/**
 * Turns a phone number into +<country><number>. Ten-digit Indian mobiles get +91.
 * Returns null for anything that cannot be dialled.
 */
export function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\D/g, '')
  if (value.trim().startsWith('+')) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null
  }
  const local = digits.replace(/^(?:0|91(?=\d{10}$))/, '')
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null
}
