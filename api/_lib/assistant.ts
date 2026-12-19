import { placeBolnaCall } from './bolna.js'
import type { CaseType, Priority } from './case-rules.js'
import { normalizePhone } from './phone.js'
import { supabase } from './supabase.js'

export interface Contact {
  id: string
  name: string
  phone: string
  company: string | null
  relationship: string
  do_not_call: boolean
}

const RELATIONSHIPS = ['customer', 'lead', 'investor', 'candidate', 'vendor', 'personal', 'other']
export const UNIQUE_VIOLATION = '23505'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value)

/** A message that is safe to show the founder, with the HTTP status to send it under. */
export class RequestError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Trims text from a request. Empty becomes null; too long is refused. */
export function cleanText(value: unknown, label: string, max: number): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new RequestError(400, `${label} must be text`)
  const text = value.trim()
  if (text.length > max) throw new RequestError(400, `${label} is too long (${max} characters at most)`)
  return text || null
}

export function cleanQuestions(value: unknown): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new RequestError(400, 'Questions must be a list')
  const questions = value
    .map((question) => cleanText(question, 'Question', 200))
    .filter((question): question is string => question !== null)
  if (questions.length > 3) throw new RequestError(400, 'Ask three questions at most')
  return questions
}

/** Finds the contact with this phone number, or adds one. A saved name is never replaced. */
export async function findOrAddContact(details: {
  name: string
  phone: string
  company?: string | null
  relationship?: string | null
}): Promise<Contact> {
  const { error } = await supabase.from('contacts').upsert(
    {
      name: details.name,
      phone: details.phone,
      company: details.company ?? null,
      relationship: RELATIONSHIPS.includes(details.relationship ?? '') ? details.relationship : 'other',
    },
    { onConflict: 'phone', ignoreDuplicates: true }
  )
  if (error) throw new Error(error.message)

  const { data, error: readError } = await supabase
    .from('contacts')
    .select('*')
    .eq('phone', details.phone)
    .single()
  if (readError) throw new Error(readError.message)
  return data
}

/**
 * Works out who a request wants to call: a saved contact by `contact_id`, or
 * `name` and `phone` for someone new. Returns null when it names nobody.
 */
export async function readContact(body: Record<string, unknown>): Promise<Contact | null> {
  if (body.contact_id) {
    if (!isUuid(body.contact_id)) throw new RequestError(400, 'Unknown contact')
    const { data, error } = await supabase
      .from('contacts')
      .select('*')
      .eq('id', body.contact_id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) throw new RequestError(404, 'Contact not found')
    return data
  }

  const name = cleanText(body.name, 'Name', 120)
  if (!name && !body.phone) return null
  if (!name) throw new RequestError(400, 'Who should I call? Add a name')
  const phone = normalizePhone(body.phone)
  if (!phone) throw new RequestError(400, 'Enter a 10-digit Indian mobile number, or start with + and the country code')
  return findOrAddContact({
    name,
    phone,
    company: cleanText(body.company, 'Company', 120),
    relationship: cleanText(body.relationship, 'Relationship', 20),
  })
}

/** What makes a matter a complaint or a lead. Left out, it is something general. */
export interface CaseFields {
  type?: CaseType
  stage?: string
  priority?: Priority
  due_at?: string | null
  source?: 'call' | 'form' | 'csv' | 'loan'
  loan_id?: string | null
  loan_call_id?: string | null
  details?: Record<string, unknown>
}

/** Starts a matter: one thing in progress with one person. Returns its ID. */
export async function startMatter(title: string, contactId: string | null, fields: CaseFields = {}): Promise<string> {
  const { data, error } = await supabase
    .from('matters')
    .insert({ ...fields, title: title.trim().slice(0, 200) || 'Call', contact_id: contactId })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return data.id
}

/**
 * Saves a call, then asks Bolna to place it. Throws a RequestError when the call was
 * refused; `unsure` is true when Bolna never answered, so it may still go through.
 */
export async function placeAssistantCall(call: {
  id?: string
  contact: Contact
  goal: string
  questions: string[]
  sourceItemId?: string
  /** The matter this call belongs to. A new one is started when left out. */
  matterId?: string | null
  campaignId?: string
  /** Title for a new matter. The goal when left out. */
  matterTitle?: string
  purpose?: 'check_solved' | null
}): Promise<{ callId: string; unsure: boolean }> {
  if (call.contact.do_not_call) {
    throw new RequestError(409, `${call.contact.name} asked not to be called`)
  }
  const matterId =
    call.matterId ?? (await startMatter(call.matterTitle ?? call.goal, call.contact.id))
  const { data: row, error } = await supabase
    .from('assistant_calls')
    .insert({
      ...(call.id ? { id: call.id } : {}),
      contact_id: call.contact.id,
      source_item_id: call.sourceItemId ?? null,
      matter_id: matterId,
      campaign_id: call.campaignId ?? null,
      purpose: call.purpose ?? null,
      direction: 'outbound',
      phone: call.contact.phone,
      caller_name: call.contact.name,
      goal: call.goal,
      questions: call.questions,
      status: 'queued',
      started_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error) {
    // The matter was only started for this call, so it must not be left behind empty.
    if (!call.matterId) await supabase.from('matters').delete().eq('id', matterId)
    if (error.code === UNIQUE_VIOLATION) {
      throw new RequestError(409, call.campaignId ? 'This person was already called' : 'This call is already under way')
    }
    throw new Error(error.message)
  }

  const placed = await placeBolnaCall(process.env.BOLNA_ERRAND_AGENT_ID, call.contact.phone, {
    contact_name: call.contact.name,
    goal: call.goal,
    questions: call.questions.map((question, index) => `${index + 1}. ${question}`).join('\n'),
    timezone: 'Asia/Kolkata',
    // Lets the webhook find this row even if it arrives before the ID below is saved.
    assistant_call_id: row.id,
  })

  if (placed.ok) {
    const { error: linkError } = await supabase
      .from('assistant_calls')
      .update({ bolna_call_id: placed.callId })
      .eq('id', row.id)
    // The phone is already ringing, so this must not look like a failed call.
    if (linkError) console.error('Could not save the Bolna call ID:', linkError.message)
    return { callId: row.id, unsure: false }
  }

  if (placed.unsure) {
    await supabase.from('assistant_calls').update({ error_message: placed.error }).eq('id', row.id)
    return { callId: row.id, unsure: true }
  }

  await supabase
    .from('assistant_calls')
    .update({ status: 'failed', error_message: placed.error })
    .eq('id', row.id)
  throw new RequestError(502, placed.error)
}
