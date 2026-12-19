import type { VercelRequest, VercelResponse } from '@vercel/node'
import { isAssistantAgent, saveAssistantCall } from '../_lib/assistant-webhook.js'
import { hasWebhookSecret } from '../_lib/auth.js'
import { readExtractions } from '../_lib/extractions.js'
import { supabase } from '../_lib/supabase.js'

const FINAL_STATUSES: Record<string, 'completed' | 'no_answer' | 'failed'> = {
  completed: 'completed',
  'no-answer': 'no_answer',
  busy: 'no_answer',
  failed: 'failed',
  canceled: 'failed',
  stopped: 'failed',
  error: 'failed',
  'balance-low': 'failed',
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!hasWebhookSecret(req.headers)) {
    return res.status(401).json({ error: 'Invalid webhook secret' })
  }

  try {
    const body = req.body ?? {}

    if (isAssistantAgent(body.agent_id)) {
      return res.status(200).json({ success: true, ...(await saveAssistantCall(body)) })
    }

    // Bolna posts the same call several times as it progresses; only the final
    // delivery has the transcript and duration. `id` is the Bolna execution id.
    const reported = FINAL_STATUSES[body.status]
    if (!body.id || !reported) {
      return res.status(200).json({ success: true, ignored: true })
    }

    const { outcome, ptpDate, ptpAmount } = readExtractions(body.extracted_data)
    const duration = Math.round(Number(body.conversation_duration) || 0)
    // A call the borrower rejected can still be reported as completed.
    const callStatus = reported === 'completed' && duration === 0 ? 'no_answer' : reported

    const { error } = await supabase
      .from('calls')
      .update({
        call_status: callStatus,
        // Stays empty unless a recognised outcome is sent; never guessed.
        call_outcome: outcome ?? (callStatus === 'completed' ? null : callStatus),
        transcript: body.transcript || '',
        summary: body.summary || '',
        ptp_amount: ptpAmount,
        ptp_date: ptpDate,
        duration_seconds: duration,
      })
      .eq('bolna_call_id', body.id)
    if (error) throw new Error(error.message)

    return res.status(200).json({ success: true })
  } catch (error) {
    console.error('Webhook error:', error)
    return res.status(500).json({ error: 'Could not save the call' })
  }
}
