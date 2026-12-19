import { findOrAddContact, isUuid, startMatter, type CaseFields } from './assistant.js'
import { advancePeopleCampaign, advanceQuietly } from './campaigns.js'
import { isFinished, leadStageAfterCall, solveBy } from './case-rules.js'
import { check, findOpenCase, moveCase, readCase, type Case } from './cases.js'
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
  context_details?: {
    recipient_data?: { assistant_call_id?: unknown; loan_call_id?: unknown; loan_call_attempt?: unknown } | null
  } | null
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

type Found = ReturnType<typeof readAssistantExtractions>

/** What kind of case a call is about, from what was learned on it. */
function caseFields(found: Found): CaseFields {
  if (found.caseType === 'complaint') {
    const priority = found.complaint.severity ?? (found.urgency === 'urgent' ? 'urgent' : 'normal')
    return {
      type: 'complaint', stage: 'new', priority, due_at: solveBy(priority),
      details: { category: found.complaint.category ?? 'other' },
    }
  }
  return found.caseType === 'lead' ? { type: 'lead', stage: 'new' } : {}
}

/**
 * Gives a call a matter: one already open about the same thing, or a new one. Two reports
 * racing each other agree on one matter: the loser removes its own.
 */
async function claimMatter(callId: string, title: string, contactId: string | null, found: Found, inbound: boolean): Promise<string> {
  // Only a caller can open a complaint or lead. On our own calls the case is already known.
  const fields = inbound ? caseFields(found) : {}
  const open = contactId && (fields.type === 'complaint' || fields.type === 'lead')
    ? await findOpenCase(contactId, fields.type, found.complaint.category)
    : null
  const matterId = open?.id ?? (await startMatter(title, contactId, fields))
  const claimed = check(
    await supabase
      .from('assistant_calls')
      .update({ matter_id: matterId })
      .eq('id', callId)
      .is('matter_id', null)
      .select('id')
  )!
  if (claimed.length > 0) {
    // Someone calling again because it became urgent moves their complaint up.
    if (open && fields.priority === 'urgent' && open.priority !== 'urgent') {
      check(await supabase.from('matters').update({ priority: 'urgent', due_at: fields.due_at }).eq('id', open.id))
    }
    return matterId
  }
  if (!open) check(await supabase.from('matters').delete().eq('id', matterId))
  return check(await supabase.from('assistant_calls').select('matter_id').eq('id', callId).single())!.matter_id
}

interface Step {
  title: string
  /** Left out when the step is about whoever the AI named. */
  contactId?: string | null
  status?: 'open' | 'approved'
  due_at?: string
  purpose?: 'check_solved'
}

/** Moves a complaint or lead on after a conversation. Returns the next step it needs, if any. */
async function updateCase(matter: Case, found: Found, call: { purpose: string | null }, contact: { id: string; name: string } | null): Promise<Step | null> {
  const who = contact?.name ?? 'them'
  if (matter.type === 'complaint' && call.purpose === 'check_solved' && !isFinished(matter.stage)) {
    if (found.complaint.solved === 'yes') {
      await moveCase(matter, 'solved')
      return null
    }
    if (found.complaint.solved === 'no') {
      await moveCase(matter, 'working', { reopened: Number(matter.details.reopened ?? 0) + 1 })
      return { title: found.nextStep ?? `${who} says it is not solved. Find another answer: ${matter.title}`, contactId: found.nextStep ? undefined : null }
    }
    return { title: `Ask ${who} again whether this is solved: ${matter.title}`, contactId: contact?.id ?? null, purpose: 'check_solved' }
  }

  if (matter.type === 'lead' && !isFinished(matter.stage) && (!matter.contact_id || matter.contact_id === contact?.id)) {
    const { need, amount, timing, score, reason } = found.lead
    const meeting = Boolean(found.meeting.request || found.meeting.at)
    // A call that did not mention something must not erase what is known.
    const learned = Object.fromEntries(Object.entries({ need, amount, timing, score, reason }).filter(([, value]) => value !== null))
    await moveCase(matter, leadStageAfterCall(matter.stage, { need, score, meeting }), learned)
    if (found.doNotCall) return null
    if (score === 'cold') {
      return {
        title: `Check in with ${who} again`, contactId: contact?.id ?? null, status: 'approved',
        due_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      }
    }
    if (score === 'hot' && !meeting && !found.nextStep) return { title: `Call ${who} and fix a meeting`, contactId: contact?.id ?? null }
  }
  return null
}

interface LoopBack {
  contactId: string
  task: string
  draftTitle: string
  draft: string
  purpose: 'check_solved' | null
}

/**
 * When the founder approved a call to someone else on behalf of the person the matter is
 * about (Priya's order, so call Rahul), the answer goes back to that person next.
 */
async function loopBack(matterId: string | null, calledId: string | null, answer: string | null) {
  if (!matterId || !answer) return null
  const matter = await readCase(matterId)
  if (!matter?.contact_id || matter.contact_id === calledId || isFinished(matter.stage)) return null
  const asker = check(await supabase.from('contacts').select('id, name').eq('id', matter.contact_id).maybeSingle())
  if (!asker) return null
  const first = asker.name.split(/\s+/)[0]
  return {
    contactId: asker.id,
    task: `Call ${first} back with the update: ${answer}`,
    draftTitle: `Update for ${asker.name}`,
    draft: `Hi ${first}, an update for you: ${answer}`,
    // For a complaint, the same call also asks whether the answer solves it.
    purpose: matter.type === 'complaint' ? 'check_solved' : null,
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
        relationship: found.caseType === 'lead' ? 'lead' : found.callerType,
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
    matterId = await claimMatter(call.id, found.topic ?? call.goal ?? `Call with ${who ?? 'unknown caller'}`, contact?.id ?? null, found, call.direction === 'inbound')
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

  // Only the first full report moves a case, so a repeat cannot undo the founder's changes.
  const firstReport = call.status !== 'completed'
  if (found?.doNotCall && contact && firstReport) {
    check(await supabase.from('contacts').update({ do_not_call: true }).eq('id', contact.id))
  }
  const matter = matterId ? await readCase(matterId) : null
  if (matter?.type === 'complaint' && matter.stage === 'checking' && call.purpose === 'check_solved' && firstReport && finalStatus !== 'completed') {
    check(await supabase.from('matters').update({ stage: 'working' }).eq('id', matter.id).eq('stage', 'checking'))
  }

  if (found && !isSpam) {
    const step = matter && firstReport ? await updateCase(matter, found, call, contact) : null
    const settled = matter?.type === 'complaint' && call.purpose === 'check_solved' && found.complaint.solved === 'yes'
    const name = who ?? 'unknown caller'
    const { payment, meeting } = found
    const nextStep =
      found.nextStep ?? (found.urgency === 'urgent' ? `Call ${who ?? 'this caller'} back about their urgent call` : null)
    const base = { call_id: call.id, contact_id: contact?.id ?? null, matter_id: matterId, status: 'open' }
    const answered = found.answer && (found.result === 'done' || found.result === 'partly') ? found.answer : null
    const back = call.source_item_id || matter?.type === 'complaint' ? await loopBack(matterId, contact?.id ?? null, answered) : null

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
        ? { ...base, kind: 'task', title: back.task, contact_id: back.contactId, purpose: back.purpose }
        : step
          ? {
              ...base,
              kind: 'task',
              title: step.title,
              status: step.status ?? 'open',
              due_at: step.due_at ?? null,
              purpose: step.purpose ?? null,
              contact_id: step.contactId === undefined ? await findNextPerson(found.nextStepPerson, contact) : step.contactId,
            }
        : nextStep && !settled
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
      // Someone who asked not to be called is never suggested as the person to ring.
      if (found.doNotCall && item.kind === 'task' && item.contact_id === contact?.id) item.contact_id = null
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

  if (call.campaign_id) await advanceQuietly(() => advancePeopleCampaign(call.campaign_id))
  return { ignored: false }
}
