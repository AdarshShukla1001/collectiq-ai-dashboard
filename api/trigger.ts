import type { VercelRequest, VercelResponse } from '@vercel/node'
import { isSignedIn } from './_lib/auth.js'
import { placeBolnaCall } from './_lib/bolna.js'
import { normalizePhone } from './_lib/phone.js'
import { supabase } from './_lib/supabase.js'

/** Places one collections call from details in the request, without reading the borrower row. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!(await isSignedIn(req.headers, supabase))) {
    return res.status(401).json({ error: 'Please sign in first' })
  }

  try {
    const { borrower_name, phone_number, overdue_amount, due_date, loan_account, language, call_id } =
      req.body ?? {}

    const placed = await placeBolnaCall(
      process.env.BOLNA_AGENT_ID,
      normalizePhone(phone_number) ?? `+91${phone_number}`,
      {
        borrower_name,
        overdue_amount: `₹${Number(overdue_amount).toLocaleString('en-IN')}`,
        due_date,
        loan_account,
        language: language || 'hinglish',
      }
    )
    if (!placed.ok) return res.status(502).json({ error: placed.error })

    await supabase
      .from('calls')
      .update({
        call_status: 'initiated',
        started_at: new Date().toISOString(),
        bolna_call_id: placed.callId,
      })
      .eq('id', call_id)

    return res.status(200).json({ success: true, bolnaCallId: placed.callId })
  } catch (error) {
    console.error('Could not place the call:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
