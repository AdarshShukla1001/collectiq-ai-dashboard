import { createHash, timingSafeEqual } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

type HeaderBag = Record<string, string | string[] | undefined>

/** True when the request carries the access token of a signed-in Supabase user. */
export async function isSignedIn(
  headers: HeaderBag,
  supabase: SupabaseClient
): Promise<boolean> {
  const header = headers.authorization
  const token =
    typeof header === 'string' && header.startsWith('Bearer ')
      ? header.slice('Bearer '.length)
      : ''
  if (!token) return false

  const { data, error } = await supabase.auth.getUser(token)
  return !error && !!data.user
}

/** Compares two secrets without leaking, through timing, how much of them matched. */
function sameSecret(received: string, expected: string): boolean {
  // Hashing gives equal lengths, which timingSafeEqual requires.
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(received), digest(expected))
}

/**
 * True when the request carries BOLNA_WEBHOOK_SECRET in the x-webhook-secret header.
 * Rejects everything while the secret is not configured.
 */
export function hasWebhookSecret(headers: HeaderBag): boolean {
  const expected = process.env.BOLNA_WEBHOOK_SECRET
  const received = headers['x-webhook-secret']
  if (!expected) {
    console.error('BOLNA_WEBHOOK_SECRET is not set; rejecting webhook')
    return false
  }
  return typeof received === 'string' && sameSecret(received, expected)
}

/** True when the request carries INBOUND_CONTEXT_TOKEN as a bearer token. */
export function hasInboundToken(headers: HeaderBag): boolean {
  const expected = process.env.INBOUND_CONTEXT_TOKEN
  const received = headers.authorization
  if (!expected) {
    console.error('INBOUND_CONTEXT_TOKEN is not set; rejecting caller lookup')
    return false
  }
  return typeof received === 'string' && sameSecret(received, `Bearer ${expected}`)
}

/** True when the request carries CRON_SECRET as a bearer token, as the scheduled check does. */
export function hasCronSecret(headers: HeaderBag): boolean {
  const expected = process.env.CRON_SECRET
  const received = headers.authorization
  if (!expected) {
    console.error('CRON_SECRET is not set; rejecting the scheduled campaign check')
    return false
  }
  return typeof received === 'string' && sameSecret(received, `Bearer ${expected}`)
}
