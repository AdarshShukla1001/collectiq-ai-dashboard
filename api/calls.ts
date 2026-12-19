import type { VercelRequest, VercelResponse } from '@vercel/node'
import { isSignedIn } from './_lib/auth.js'
import { placeBolnaCall } from './_lib/bolna.js'
import { normalizePhone } from './_lib/phone.js'
import { supabase } from './_lib/supabase.js'

/** Places the collections call for one uploaded borrower. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!(await isSignedIn(req.headers, supabase))) {
    return res.status(401).json({ error: 'Please sign in first' })
  }

  const callId = req.body?.call_id
  if (!callId) return res.status(400).json({ error: 'Missing call_id' })

  try {
    const { data: call, error: callError } = await supabase
      .from('calls')
      .select('*')
      .eq('id', callId)
      .single()
    if (callError || !call) return res.status(404).json({ error: 'Call not found' })

    const placed = await placeBolnaCall(
      process.env.BOLNA_AGENT_ID,
      normalizePhone(call.phone_number) ?? `+91${call.phone_number}`,
      {
        borrower_name: call.borrower_name,
        loan_account: call.loan_account,
        overdue_amount: `₹${Number(call.overdue_amount).toLocaleString('en-IN')}`,
        due_date: call.due_date,
        language: call.language || 'hinglish',
      }
    )
    if (!placed.ok) return res.status(502).json({ error: placed.error })

    const { error: updateError } = await supabase
      .from('calls')
      .update({
        bolna_call_id: placed.callId,
        call_status: 'initiated',
        started_at: new Date().toISOString(),
      })
      .eq('id', call.id)
    if (updateError) {
      console.error('Could not save the Bolna call ID:', updateError.message)
      return res.status(500).json({ error: 'Failed to update call' })
    }

    return res.status(200).json({ success: true, bolnaCallId: placed.callId })
  } catch (error) {
    console.error('Could not place the call:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
