import { placeAssistantCall, RequestError, startMatter, type Contact } from './assistant.js'
import { placeBolnaCall } from './bolna.js'
import { inCallingHours } from './case-rules.js'
import { check, findOpenCase } from './cases.js'
import { ACTIVE, giveUpLostAssistantCalls, giveUpLostLoanCalls, LOAN_ACTIVE } from './lost-calls.js'
import { normalizePhone } from './phone.js'
import { supabase } from './supabase.js'

/** How many calls one campaign has under way at once. */
const AT_ONCE = 3
/** How often someone who does not answer is called, the first call included. */
export const MAX_TRIES = 3
export const RETRY_AFTER_MS = 2 * 3_600_000
/** Refusals in a row before a campaign pauses itself, for example when the balance ran out. */
const MAX_REFUSALS = 3

const UNIQUE_VIOLATION = '23505'

export interface Progress {
  started: number
  /** True when calls are waiting for the next morning. */
  afterHours: boolean
  error?: string
}

export interface LoanCall {
  id: string
  campaign_id: string | null
  loan_id: string | null
  contact_id: string | null
  borrower_name: string
  phone_number: string
  loan_account: string
  overdue_amount: number
  due_date: string
  language: string | null
  call_status: string
  attempts: number
  started_at: string | null
}

type Placed = { result: 'started' | 'unsure' | 'skipped' | 'busy' } | { result: 'refused'; error: string }

/** The reason a borrower must not be called now, if there is one. */
async function whyNotCall(call: LoanCall): Promise<string | null> {
  if (call.loan_id) {
    const loan = check(await supabase.from('loans').select('status').eq('id', call.loan_id).maybeSingle())
    if (loan?.status === 'paid') return 'This loan is already paid'
    if (loan?.status === 'disputed') return 'This loan is disputed. Solve the complaint first'
  }
  const phone = normalizePhone(call.phone_number)
  if (!phone) return 'This is not a number that can be called'
  // By number, so it also covers someone who asked during a different kind of call.
  const contact = check(await supabase.from('contacts').select('do_not_call').eq('phone', phone).maybeSingle())
  return contact?.do_not_call ? `${call.borrower_name} asked not to be called` : null
}

/**
 * Places one loan call. The row is claimed in the database first, so two tabs, or a tab and
 * the scheduled check, can never ring the same person twice.
 */
export async function placeLoanCall(call: LoanCall): Promise<Placed & { reason?: string }> {
  const reason = await whyNotCall(call)
  if (reason) {
    if (call.call_status === 'queued') {
      check(await supabase.from('calls').update({ call_status: 'skipped', error_message: reason })
        .eq('id', call.id).eq('call_status', 'queued'))
    }
    return { result: 'skipped', reason }
  }

  // Otherwise a call Bolna lost, in this campaign or another, would block this loan for good.
  if (call.loan_id) await giveUpLostLoanCalls('loan_id', call.loan_id)

  const attempt = call.attempts + 1
  const claimed = await supabase
    .from('calls')
    .update({
      call_status: 'initiated', attempts: attempt, started_at: new Date().toISOString(),
      bolna_call_id: null, call_outcome: null, error_message: null,
    })
    .eq('id', call.id).eq('call_status', call.call_status).eq('attempts', call.attempts)
    .select('id')
  if (claimed.error?.code === UNIQUE_VIOLATION) {
    // Another campaign is ringing them about this loan right now.
    check(await supabase.from('calls').update({ next_try_at: new Date(Date.now() + RETRY_AFTER_MS).toISOString() }).eq('id', call.id))
    return { result: 'busy', reason: 'This borrower is already being called' }
  }
  if (check(claimed)!.length === 0) return { result: 'busy', reason: 'This call was already started' }

  const placed = await placeBolnaCall(process.env.BOLNA_AGENT_ID, normalizePhone(call.phone_number)!, {
    borrower_name: call.borrower_name,
    loan_account: call.loan_account,
    overdue_amount: `₹${Number(call.overdue_amount).toLocaleString('en-IN')}`,
    due_date: call.due_date,
    language: call.language || 'hinglish',
    // Lets the webhook find this row even if it arrives before the ID below is saved.
    loan_call_id: call.id,
    loan_call_attempt: attempt,
  })
  const row = () => supabase.from('calls')
  if (placed.ok) {
    const { error } = await row().update({ bolna_call_id: placed.callId }).eq('id', call.id).eq('attempts', attempt)
    if (error) console.error('Could not save the Bolna call ID:', error.message)
    return { result: 'started' }
  }
  // No reply from Bolna: the phone may still ring, so leave the call claimed.
  if (placed.unsure) return { result: 'unsure', reason: placed.error }
  // The phone never rang, so this does not use up one of the tries.
  check(await row().update({ call_status: 'failed', error_message: placed.error, attempts: call.attempts }).eq('id', call.id).eq('attempts', attempt))
  return { result: 'refused', error: placed.error }
}

async function pauseAfterRefusals(table: 'campaigns' | 'call_campaigns', id: string, error: string) {
  check(await supabase.from(table).update({ status: 'paused', last_error: error }).eq('id', id).eq('status', 'running'))
}

/** Starts as many loan calls as there is room for, and finishes the campaign when none are left. */
export async function advanceLoanCampaign(id: string): Promise<Progress> {
  const progress: Progress = { started: 0, afterHours: !inCallingHours() }
  const isRunning = async () =>
    check(await supabase.from('campaigns').select('status').eq('id', id).maybeSingle())?.status === 'running'
  if (!(await isRunning())) return progress

  await giveUpLostLoanCalls('campaign_id', id)

  let refusals = 0
  while (!progress.afterHours) {
    const active = check(await supabase.from('calls').select('id').eq('campaign_id', id).in('call_status', LOAN_ACTIVE))!
    if (active.length >= AT_ONCE) break
    const [next] = check(
      await supabase.from('calls').select('*').eq('campaign_id', id).eq('call_status', 'queued')
        .lte('next_try_at', new Date().toISOString()).order('created_at', { ascending: true }).limit(1)
    ) as LoanCall[]
    // Read the status each time, so Pause takes effect straight away.
    if (!next || !(await isRunning())) break

    const placed = await placeLoanCall(next)
    if (placed.result === 'started' || placed.result === 'unsure') progress.started += 1
    if (placed.result === 'unsure') break
    if (placed.result === 'refused') {
      progress.error = placed.error
      refusals += 1
      if (refusals >= MAX_REFUSALS) {
        await pauseAfterRefusals('campaigns', id, placed.error)
        return progress
      }
    } else if (placed.result === 'started') refusals = 0
  }

  const left = check(await supabase.from('calls').select('id').eq('campaign_id', id).in('call_status', ['queued', ...LOAN_ACTIVE]).limit(1))!
  if (left.length === 0) check(await supabase.from('campaigns').update({ status: 'completed' }).eq('id', id).eq('status', 'running'))
  return progress
}

interface PeopleCampaign {
  id: string
  name: string
  goal: string
  questions: string[]
  type: 'general' | 'lead' | 'feedback'
  status: string
  started_at: string | null
}
interface Try {
  contact_id: string
  status: string
  bolna_call_id: string | null
  created_at: string
}

/** Who to call next, and whether anyone is left to call later. */
function nextPeople(contacts: Contact[], tries: Try[], campaign: PeopleCampaign) {
  const ready: Contact[] = []
  let waiting = false
  for (const contact of contacts) {
    if (contact.do_not_call) continue
    // Bolna refusing to dial is not a try, and is forgotten when the campaign is started again.
    const own = tries.filter((call) => call.contact_id === contact.id)
      .filter((call) => call.status !== 'failed' || call.bolna_call_id || call.created_at >= (campaign.started_at ?? ''))
    if (own.some((call) => call.status === 'completed' || call.status === 'failed')) continue
    if (own.some((call) => ACTIVE.includes(call.status))) { waiting = true; continue }
    if (own.length >= MAX_TRIES) continue
    waiting = true
    if (own.every((call) => Date.parse(call.created_at) <= Date.now() - RETRY_AFTER_MS)) ready.push(contact)
  }
  return { ready, waiting }
}

/** The same as advanceLoanCampaign, for campaigns that put questions to contacts. */
export async function advancePeopleCampaign(id: string): Promise<Progress> {
  const progress: Progress = { started: 0, afterHours: !inCallingHours() }
  const read = async (): Promise<PeopleCampaign | null> =>
    check(await supabase.from('call_campaigns').select('*').eq('id', id).maybeSingle())
  const campaign = await read()
  if (campaign?.status !== 'running') return progress

  await giveUpLostAssistantCalls('campaign_id', id)

  const members = check(await supabase.from('campaign_contacts').select('contact_id').eq('campaign_id', id)) as { contact_id: string }[]
  const contacts: Contact[] = []
  for (let from = 0; from < members.length; from += 100) {
    const ids = members.slice(from, from + 100).map((member) => member.contact_id)
    contacts.push(...(check(await supabase.from('contacts').select('*').in('id', ids)) as Contact[]))
  }
  const tries = async () =>
    nextPeople(contacts, check(await supabase.from('assistant_calls').select('contact_id, status, bolna_call_id, created_at').eq('campaign_id', id)) as Try[], campaign)

  let refusals = 0
  const { ready } = await tries()
  for (const contact of progress.afterHours ? [] : ready) {
    const active = check(await supabase.from('assistant_calls').select('id').eq('campaign_id', id).in('status', ACTIVE))!
    if (active.length >= AT_ONCE || (await read())?.status !== 'running') break
    try {
      const lead = campaign.type === 'lead'
        ? (await findOpenCase(contact.id, 'lead'))?.id ?? (await startMatter(`Lead: ${contact.name}`, contact.id, { type: 'lead', stage: 'new' }))
        : null
      const { unsure } = await placeAssistantCall({
        contact, goal: campaign.goal, questions: campaign.questions, campaignId: id,
        matterId: lead, matterTitle: campaign.name,
      })
      progress.started += 1
      refusals = 0
      if (unsure) break
    } catch (error) {
      if (!(error instanceof RequestError)) throw error
      if (error.status === 409) continue
      progress.error = error.message
      refusals += 1
      if (refusals >= MAX_REFUSALS) {
        await pauseAfterRefusals('call_campaigns', id, error.message)
        return progress
      }
    }
  }

  if (!(await tries()).waiting) {
    check(await supabase.from('call_campaigns').update({ status: 'completed' }).eq('id', id).eq('status', 'running'))
  }
  return progress
}

/** Starts the next calls after one ends. The finished call is already saved, so a problem is only logged. */
export async function advanceQuietly(advance: () => Promise<unknown>) {
  try {
    await advance()
  } catch (error) {
    console.error('Could not continue the campaign:', error)
  }
}
