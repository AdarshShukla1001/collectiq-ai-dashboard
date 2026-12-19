import {
  cleanQuestions,
  cleanText,
  isUuid,
  placeAssistantCall,
  readContact,
  RequestError,
} from './_lib/assistant.js'
import { noteCallAbout, SOLVED_QUESTION } from './_lib/cases.js'
import { signedInPost } from './_lib/handler.js'
import { ACTIVE as UNDER_WAY, giveUpLostAssistantCalls } from './_lib/lost-calls.js'
import { supabase } from './_lib/supabase.js'

const ACTIVE = ['open', 'approved']

/** Moves an item to a new status, but only from one of `from`. False if it had already moved. */
async function move(id: string, from: string[], to: string, fields: Record<string, unknown> = {}) {
  const { data, error } = await supabase
    .from('items')
    .update({ ...fields, status: to, updated_at: new Date().toISOString() })
    .eq('id', id)
    .in('status', from)
    .select('id')
  if (error) throw new Error(error.message)
  return data.length > 0
}

/** Like move, but only for one kind of item. */
async function moveKind(id: string, kind: string, from: string[], to: string) {
  const { data, error } = await supabase.from('items').select('kind').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new RequestError(404, 'This item no longer exists')
  if (data.kind !== kind) throw new RequestError(400, 'Only a promise can be marked as not kept')
  return move(id, from, to)
}

/** Reads the edited fields from a request, leaving out any that were not sent. */
function readEdits(body: Record<string, unknown>) {
  const edits: Record<string, unknown> = {}
  if ('title' in body) {
    edits.title = cleanText(body.title, 'Title', 600)
    if (!edits.title) throw new RequestError(400, 'The title cannot be empty')
  }
  if ('body' in body) edits.body = cleanText(body.body, 'Text', 4000)
  if ('amount' in body) {
    const amount = body.amount
    if (amount !== null && !(typeof amount === 'number' && Number.isFinite(amount) && amount > 0)) {
      throw new RequestError(400, 'Enter an amount above zero')
    }
    edits.amount = amount
  }
  if ('due_at' in body) {
    const due = body.due_at
    if (due !== null && (typeof due !== 'string' || Number.isNaN(Date.parse(due)))) {
      throw new RequestError(400, 'Enter a valid date')
    }
    edits.due_at = due
  }
  return edits
}

async function approve(id: string, body: Record<string, unknown>) {
  const { data: item, error } = await supabase.from('items').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!item) throw new RequestError(404, 'This item no longer exists')
  if (item.kind !== 'task' && item.kind !== 'promise') {
    throw new RequestError(400, 'Only a suggested step or a promise can be approved')
  }

  // Check everything before claiming the item, so a mistake here leaves it waiting.
  // A promise keeps its own wording; the call checks whether it happened.
  const goal =
    cleanText(body.title, 'Goal', 600) ??
    (item.kind === 'promise' ? `Check whether this happened as promised: ${item.title}` : item.title)
  let questions = cleanQuestions(body.questions)
  if (item.purpose === 'check_solved' && questions.length === 0) questions = [SOLVED_QUESTION]
  const contact = await readContact(
    body.contact_id || body.name || body.phone ? body : { contact_id: item.contact_id }
  )
  if (!contact) throw new RequestError(400, 'Who should I call? Choose a contact or add a number')

  // Only one of two simultaneous approvals gets past this line.
  const claimed = item.kind === 'promise'
    ? await move(id, ['open'], 'approved', { contact_id: contact.id })
    : await move(id, ['open'], 'approved', { title: goal, contact_id: contact.id })
  if (!claimed) throw new RequestError(409, 'This was already handled')

  try {
    const { callId, unsure } = await placeAssistantCall({
      contact,
      goal,
      questions,
      sourceItemId: id,
      matterId: item.matter_id,
      purpose: item.purpose,
    })
    if (item.matter_id) await noteCallAbout(item.matter_id, item.purpose === 'check_solved')
    return { call_id: callId, unsure }
  } catch (failure) {
    await move(id, ['approved'], 'open')
    throw failure
  }
}

async function reopen(id: string) {
  await giveUpLostAssistantCalls('source_item_id', id)
  const { data: calls, error } = await supabase
    .from('assistant_calls')
    .select('id, bolna_call_id')
    .eq('source_item_id', id)
    .in('status', UNDER_WAY)
  if (error) throw new Error(error.message)
  if (calls.some((call) => call.bolna_call_id)) {
    throw new RequestError(409, 'The assistant is on this call now')
  }
  // Bolna never confirmed these, so stop waiting for them.
  for (const call of calls) {
    await supabase.from('assistant_calls').update({ status: 'failed' }).eq('id', call.id)
  }
  // Already open again when its only call was lost.
  return move(id, ['open', 'approved', 'done', 'dismissed', 'broken'], 'open')
}

/** Approve, keep, edit, dismiss, complete, mark as not kept (promises) or reopen one item. */
export default signedInPost(async (body) => {
  const { id, action } = body
  if (!isUuid(id)) throw new RequestError(400, 'Missing item ID')

  if (action === 'approve') return approve(id, body)

  if (action === 'edit') {
    const { data, error } = await supabase
      .from('items')
      .update({ ...readEdits(body), updated_at: new Date().toISOString() })
      .eq('id', id)
      .in('status', ACTIVE)
      .select('id')
    if (error) throw new Error(error.message)
    if (data.length === 0) throw new RequestError(409, 'This was already handled')
    return {}
  }

  let moved: boolean
  if (action === 'keep') moved = await move(id, ['open'], 'approved')
  else if (action === 'done') moved = await move(id, ACTIVE, 'done')
  else if (action === 'dismiss') moved = await move(id, ACTIVE, 'dismissed')
  else if (action === 'broken') moved = await moveKind(id, 'promise', ACTIVE, 'broken')
  else if (action === 'reopen') moved = await reopen(id)
  else throw new RequestError(400, 'Unknown action')

  if (!moved) throw new RequestError(409, 'This was already handled')
  return {}
})
