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
  if (typeof received !== 'string') return false

  // Hashing gives equal lengths, which timingSafeEqual requires.
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(received), digest(expected))
}
