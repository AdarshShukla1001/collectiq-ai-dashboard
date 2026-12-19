import type { VercelRequest, VercelResponse } from '@vercel/node'
import { isAssistantAgent, saveAssistantCall } from '../_lib/assistant-webhook.js'
import { hasWebhookSecret } from '../_lib/auth.js'
import { saveLoanCall } from '../_lib/loan-webhook.js'

/** Receives call reports from Bolna for all three agents. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!hasWebhookSecret(req.headers)) {
    return res.status(401).json({ error: 'Invalid webhook secret' })
  }

  try {
    const body = req.body ?? {}
    const saved = await (isAssistantAgent(body.agent_id) ? saveAssistantCall(body) : saveLoanCall(body))
    return res.status(200).json({ success: true, ...saved })
  } catch (error) {
    console.error('Webhook error:', error)
    return res.status(500).json({ error: 'Could not save the call' })
  }
}
