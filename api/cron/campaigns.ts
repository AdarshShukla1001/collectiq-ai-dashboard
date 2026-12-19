import type { VercelRequest, VercelResponse } from '@vercel/node'
import { hasCronSecret } from '../_lib/auth.js'
import { advanceLoanCampaign, advancePeopleCampaign, advanceQuietly } from '../_lib/campaigns.js'
import { check } from '../_lib/cases.js'
import { giveUpLostAssistantCalls } from '../_lib/lost-calls.js'
import { supabase } from '../_lib/supabase.js'

/**
 * Keeps running campaigns moving: retries that are due, the start of a new day, and calls
 * Bolna never reported on. Meant to be requested every few minutes by a scheduler.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!hasCronSecret(req.headers)) return res.status(401).json({ error: 'Invalid token' })
  try {
    await giveUpLostAssistantCalls()
    const loans = check(await supabase.from('campaigns').select('id').eq('status', 'running')) as { id: string }[]
    const people = check(await supabase.from('call_campaigns').select('id').eq('status', 'running')) as { id: string }[]
    for (const { id } of loans) await advanceQuietly(() => advanceLoanCampaign(id))
    for (const { id } of people) await advanceQuietly(() => advancePeopleCampaign(id))
    return res.status(200).json({ success: true, campaigns: loans.length + people.length })
  } catch (error) {
    console.error('The campaign check failed:', error)
    return res.status(500).json({ error: 'The campaign check failed' })
  }
}
