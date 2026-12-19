import type { VercelRequest, VercelResponse } from '@vercel/node'
import { hasInboundToken } from './_lib/auth.js'
import { normalizePhone } from './_lib/phone.js'
import { supabase } from './_lib/supabase.js'

/**
 * Tells Bolna who is calling, before the front desk answers. Each key fills a variable
 * in its prompt. Never replies with nothing: Bolna rejects the call when the result is empty.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  if (!hasInboundToken(req.headers)) return res.status(401).json({ error: 'Invalid token' })

  const stranger = { known_caller: 'no', caller_name: '', company: '', relationship: '', last_conversation: '', open_complaint: '' }
  const phone = normalizePhone(req.query.contact_number)
  if (!phone) return res.status(200).json(stranger)

  const { data: contact, error } = await supabase
    .from('contacts')
    .select('id, name, company, relationship')
    .eq('phone', phone)
    .maybeSingle()
  if (error) console.error('Caller lookup failed:', error.message)
  if (!contact) return res.status(200).json(stranger)

  const { data: calls } = await supabase
    .from('assistant_calls')
    .select('summary')
    .eq('contact_id', contact.id)
    .not('summary', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)

  const { data: complaints } = await supabase
    .from('matters')
    .select('title')
    .eq('contact_id', contact.id)
    .eq('type', 'complaint')
    .neq('stage', 'solved')
    .order('created_at', { ascending: false })
    .limit(1)

  return res.status(200).json({
    known_caller: 'yes',
    caller_name: contact.name,
    company: contact.company ?? '',
    relationship: contact.relationship,
    last_conversation: calls?.[0]?.summary ?? '',
    open_complaint: complaints?.[0]?.title ?? '',
  })
}
