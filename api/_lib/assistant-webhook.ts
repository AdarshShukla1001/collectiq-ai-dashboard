import { findOrAddContact, isUuid, startMatter } from './assistant.js'
import { readAssistantExtractions } from './extractions.js'
import { normalizePhone } from './phone.js'
import { supabase } from './supabase.js'

/** The parts of Bolna's call report that are used here. */
export interface BolnaExecution {
  id?: string
  agent_id?: string
  status?: string
  conversation_duration?: number | string | null
  transcript?: string | null
  summary?: string | null
  error_message?: string | null
  extracted_data?: unknown
  user_number?: string | null
  initiated_at?: string | null
  telephony_data?: { call_type?: string; from_number?: string; to_number?: string } | null
  context_details?: { recipient_data?: { assistant_call_id?: unknown } | null } | null
}

// Progress reports, with the statuses each may follow. Late ones never move a call backwards.
const PROGRESS: Record<string, { status: string; after: string[] }> = {
  ringing: { status: 'ringing', after: ['queued'] },
  'in-progress': { status: 'in_progress', after: ['queued', 'ringing'] },
  'call-disconnected': { status: 'in_progress', after: ['queued', 'ringing'] },
}
const WAITING = ['scheduled', 'rescheduled', 'queued', 'initiated']

const FINAL: Record<string, string> = {
  completed: 'completed',
  'no-answer': 'no_answer',
  busy: 'no_answer',
  failed: 'failed',
  canceled: 'failed',
  stopped: 'failed',
  error: 'failed',
  'balance-low': 'failed',
}

/** True for webhooks from the front desk or errand agent, rather than collections. */
export function isAssistantAgent(agentId: unknown): boolean {
  return (
    typeof agentId === 'string' &&
    [process.env.BOLNA_FRONT_DESK_AGENT_ID, process.env.BOLNA_ERRAND_AGENT_ID].includes(agentId)
  )
}

/** Throws when a query failed, so Bolna sees an error instead of a lost call. */
function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

/** Finds the saved call, or saves it now: nobody tells the app about an incoming call first. */
async function findOrAddCall(execution: BolnaExecution & { id: string }) {
  const find = async (column: string, value: string) =>
    check(await supabase.from('assistant_calls').select('*').eq(column, value).maybeSingle())

  const known = await find('bolna_call_id', execution.id)
  if (known) return known

  const ownId = execution.context_details?.recipient_data?.assistant_call_id
  if (isUuid(ownId)) {
    check(
      await supabase
        .from('assistant_calls')
        .update({ bolna_call_id: execution.id })
        .eq('id', ownId)
        .is('bolna_call_id', null)
    )
    const linked = await find('bolna_call_id', execution.id)
    if (linked) return linked
  }

  const inbound =
    execution.telephony_data?.call_type === 'inbound' ||
    (execution.telephony_data?.call_type === undefined &&
      execution.agent_id === process.env.BOLNA_FRONT_DESK_AGENT_ID)
  const phone = normalizePhone(
    execution.user_number ??
      (inbound ? execution.telephony_data?.from_number : execution.telephony_data?.to_number)
  )
  check(
    await supabase.from('assistant_calls').upsert(
      {
        bolna_call_id: execution.id,
        direction: inbound ? 'inbound' : 'outbound',
        phone,
        status: 'queued',
        started_at: new Date().toISOString(),
      },
      { onConflict: 'bolna_call_id', ignoreDuplicates: true }
    )
  )
  return find('bolna_call_id', execution.id)
}

/** The contact a suggested step is about. Null when they are not known for certain. */
async function findNextPerson(name: string | null, caller: { id: string; name: string } | null) {
  if (!name) return caller?.id ?? null
  if (caller && caller.name.toLowerCase().split(/\s+/).includes(name.toLowerCase().split(/\s+/)[0])) {
    return caller.id
  }
  const pattern = `%${name.replace(/[\\%_]/g, '\\$&')}%`
  const matches = check(await supabase.from('contacts').select('id').ilike('name', pattern).limit(2))
  // Two people called Rahul: let the founder choose rather than ring the wrong one.
  return matches && matches.length === 1 ? matches[0].id : null
}

/**
 * Gives a call a matter, starting one if it has none. Two reports racing each other
 * agree on one matter: the loser removes its own.
 */
async function claimMatter(callId: string, title: string, contactId: string | null): Promise<string> {
  const matterId = await startMatter(title, contactId)
  const claimed = check(
    await supabase
      .from('assistant_calls')
      .update({ matter_id: matterId })
      .eq('id', callId)
      .is('matter_id', null)
      .select('id')
  )
  if (claimed.length > 0) return matterId
  check(await supabase.from('matters').delete().eq('id', matterId))
  const call = check(await supabase.from('assistant_calls').select('matter_id').eq('id', callId).single())
  return call.matter_id
}

interface LoopBack {
  contactId: string
  task: string
  draftTitle: string
  draft: string
}

/**
 * When the founder approved a call to someone else on behalf of the person the matter is
 * about (Priya's order, so call Rahul), the answer goes back to that person next.
 */
async function loopBack(matterId: string | null, calledId: string | null, answer: string | null) {
  if (!matterId || !answer) return null
  const matter = check(await supabase.from('matters').select('contact_id').eq('id', matterId).maybeSingle())
  if (!matter?.contact_id || matter.contact_id === calledId) return null
  const asker = check(await supabase.from('contacts').select('id, name').eq('id', matter.contact_id).maybeSingle())
  if (!asker) return null
  const first = asker.name.split(/\s+/)[0]
  return {
    contactId: asker.id,
    task: `Call ${first} back with the update: ${answer}`,
    draftTitle: `Update for ${asker.name}`,
    draft: `Hi ${first}, an update for you: ${answer}`,
  } satisfies LoopBack
}

/** Saves one report about an assistant call. Safe to run more than once for the same report. */
export async function saveAssistantCall(execution: BolnaExecution): Promise<{ ignored: boolean }> {
  const status = execution.status ?? ''
  if (!execution.id || !(status in FINAL || status in PROGRESS || WAITING.includes(status))) {
    return { ignored: true }
  }

  const call = await findOrAddCall({ ...execution, id: execution.id })
  if (!call) throw new Error('Could not save the call')

  if (!(status in FINAL)) {
    const progress = PROGRESS[status]
    if (progress) {
      check(
        await supabase
          .from('assistant_calls')
          .update({ status: progress.status })
          .eq('id', call.id)
          .in('status', progress.after)
      )
    }
    return { ignored: false }
  }

  const duration = Math.round(Number(execution.conversation_duration) || 0)
  const transcript = execution.transcript ?? ''
  // Bolna can report a rejected call as completed, so check that someone really spoke.
  const talked = duration > 0 && /^user:/im.test(transcript)
  const finalStatus = FINAL[status] === 'completed' && !talked ? 'no_answer' : FINAL[status]
  if (call.status === 'completed' && finalStatus !== 'completed') return { ignored: true }

  const found = talked ? readAssistantExtractions(execution.extracted_data) : null
  const isSpam = found?.callerType === 'sales_spam'

  let contact: { id: string; name: string } | null = null
  if (call.contact_id) {
    contact = check(
      await supabase.from('contacts').select('id, name').eq('id', call.contact_id).maybeSingle()
    )
  } else if (call.phone) {
    contact = check(
      await supabase.from('contacts').select('id, name').eq('phone', call.phone).maybeSingle()
    )
    if (!contact && found?.callerName && !isSpam) {
      contact = await findOrAddContact({
        name: found.callerName,
        phone: call.phone,
        relationship: found.callerType,
      })
    }
  }
  const who = contact?.name ?? call.caller_name ?? found?.callerName ?? null

  // Every conversation belongs to a matter. A call approved from a step joins that step's
  // matter; an incoming call starts its own. Spam and unanswered calls get none.
  const source = call.source_item_id
    ? check(await supabase.from('items').select('id, kind, matter_id').eq('id', call.source_item_id).maybeSingle())
    : null
  let matterId: string | null = call.matter_id ?? source?.matter_id ?? null
  if (!matterId && found && !isSpam) {
    matterId = await claimMatter(call.id, found.topic ?? call.goal ?? `Call with ${who ?? 'unknown caller'}`, contact?.id ?? null)
  }
  if (matterId && contact) {
    check(await supabase.from('matters').update({ contact_id: contact.id }).eq('id', matterId).is('contact_id', null))
  }

  check(
    await supabase
      .from('assistant_calls')
      .update({
        matter_id: matterId,
        status: finalStatus,
        contact_id: contact?.id ?? null,
        caller_name: who,
        caller_type: found?.callerType ?? null,
        urgency: found?.urgency ?? null,
        result: found?.result ?? null,
        answer: found?.answer ?? null,
        summary: execution.summary || null,
        transcript: transcript || null,
        duration_seconds: duration,
        error_message: finalStatus === 'failed' ? (execution.error_message ?? null) : null,
      })
      .eq('id', call.id)
  )

  if (found && !isSpam) {
    const name = who ?? 'unknown caller'
    const { payment, meeting } = found
    const nextStep =
      found.nextStep ?? (found.urgency === 'urgent' ? `Call ${who ?? 'this caller'} back about their urgent call` : null)
    const base = { call_id: call.id, contact_id: contact?.id ?? null, matter_id: matterId, status: 'open' }
    const answered = found.answer && (found.result === 'done' || found.result === 'partly') ? found.answer : null
    const back = call.source_item_id ? await loopBack(matterId, contact?.id ?? null, answered) : null

    const items = [
      payment.direction && (payment.amount || payment.dueAt)
        ? {
            ...base,
            kind: 'payment',
            title: payment.direction === 'collect' ? `Payment from ${name}` : `Payment to ${name}`,
            direction: payment.direction,
            amount: payment.amount,
            due_at: payment.dueAt,
          }
        : null,
      back
        ? { ...base, kind: 'draft', title: back.draftTitle, body: back.draft, contact_id: back.contactId }
        : found.draftReply
          ? { ...base, kind: 'draft', title: `Reply to ${name}`, body: found.draftReply }
          : null,
      back
        ? { ...base, kind: 'task', title: back.task, contact_id: back.contactId }
        : nextStep
          ? {
              ...base,
              kind: 'task',
              title: nextStep,
              contact_id: await findNextPerson(found.nextStepPerson, contact),
            }
          : null,
      found.promise.text
        ? { ...base, kind: 'promise', title: found.promise.text, due_at: found.promise.dueAt }
        : null,
      meeting.request || meeting.at
        ? { ...base, kind: 'meeting', title: `Meeting with ${name}`, body: meeting.request, due_at: meeting.at }
        : null,
    ]
    // One at a time, as each kind fills different columns. Existing items keep the founder's edits.
    for (const item of items) {
      if (!item) continue
      check(
        await supabase.from('items').upsert(item, { onConflict: 'call_id,kind', ignoreDuplicates: true })
      )
    }

    // The holding reply written before the answer ("I am checking") is now out of date.
    // Only replies nobody has edited or sent are put away.
    if (back && matterId) {
      const stale = check(
        await supabase
          .from('items')
          .select('id, call_id, created_at, updated_at')
          .eq('matter_id', matterId)
          .eq('kind', 'draft')
          .eq('contact_id', back.contactId)
          .eq('status', 'open')
      ) as { id: string; call_id: string | null; created_at: string; updated_at: string }[]
      for (const draft of stale) {
        if (draft.call_id === call.id || Date.parse(draft.updated_at) !== Date.parse(draft.created_at)) continue
        check(await supabase.from('items').update({ status: 'dismissed' }).eq('id', draft.id).eq('status', 'open'))
      }
    }
  }

  // The task this call was approved from is finished, or needs the founder again.
  if (call.source_item_id) {
    const otherCalls = check(
      await supabase
        .from('assistant_calls')
        .select('id')
        .eq('source_item_id', call.source_item_id)
        .in('status', ['queued', 'ringing', 'in_progress'])
    )
    // A repeated report about an old attempt must not disturb a newer one.
    if (finalStatus === 'completed' || otherCalls?.length === 0) {
      // A check on a promise comes back for the founder to say whether it was kept.
      const finished = finalStatus === 'completed' && source?.kind !== 'promise'
      check(
        await supabase
          .from('items')
          .update({
            status: finished ? 'done' : 'open',
            updated_at: new Date().toISOString(),
          })
          .eq('id', call.source_item_id)
          .eq('status', 'approved')
      )
    }
  }
  return { ignored: false }
}
