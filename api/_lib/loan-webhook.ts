import { advanceLoanCampaign, advanceQuietly, MAX_TRIES, RETRY_AFTER_MS, type LoanCall } from './campaigns.js'
import { check, openDispute } from './cases.js'
import { isUuid } from './assistant.js'
import { readExtractions } from './extractions.js'
import { normalizePhone } from './phone.js'
import { supabase } from './supabase.js'
import type { BolnaExecution } from './assistant-webhook.js'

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

async function findCall(execution: BolnaExecution): Promise<LoanCall | null> {
  const known = check(await supabase.from('calls').select('*').eq('bolna_call_id', execution.id).maybeSingle())
  if (known) return known
  // The report can arrive before the app has saved the call's ID.
  const sent = execution.context_details?.recipient_data
  if (!isUuid(sent?.loan_call_id)) return null
  const [linked] = check(
    await supabase.from('calls').update({ bolna_call_id: execution.id })
      .eq('id', sent.loan_call_id).eq('attempts', Number(sent.loan_call_attempt) || 0).is('bolna_call_id', null)
      .select('*')
  )!
  return linked ?? null
}

/** Saves the result of a loan call, and everything that follows from it. */
export async function saveLoanCall(execution: BolnaExecution): Promise<{ ignored?: boolean }> {
  // Bolna posts the same call several times as it progresses; only the final
  // delivery has the transcript and duration. `id` is the Bolna execution id.
  const reported = FINAL_STATUSES[execution.status ?? '']
  if (!execution.id || !reported) return { ignored: true }
  const call = await findCall(execution)
  if (!call) return { ignored: true }

  const { outcome, ptpDate, ptpAmount, doNotCall } = readExtractions(execution.extracted_data)
  const duration = Math.round(Number(execution.conversation_duration) || 0)
  // A call the borrower rejected can still be reported as completed.
  const status = reported === 'completed' && duration === 0 ? 'no_answer' : reported
  if (status !== 'completed') {
    if (call.call_status === 'completed') return { ignored: true }
    // A repeat of a report that already put this call back in the queue.
    if (call.call_status === 'queued' && call.attempts > 0) return { ignored: true }
  }

  const campaign = call.campaign_id
    ? check(await supabase.from('campaigns').select('status').eq('id', call.campaign_id).maybeSingle())
    : null
  const tryAgain = status === 'no_answer' && call.attempts > 0 && call.attempts < MAX_TRIES &&
    ['running', 'paused'].includes(campaign?.status)

  // Before the call is marked as completed: if any of this fails, Bolna's next report does it again.
  if (status === 'completed' && call.call_status !== 'completed') {
    if (doNotCall) {
      const phone = normalizePhone(call.phone_number)
      if (phone) check(await supabase.from('contacts').update({ do_not_call: true }).eq('phone', phone))
    }
    if (call.loan_id && outcome === 'ptp_confirmed') {
      check(
        await supabase.from('loans').update({ status: 'promised', promised_date: ptpDate, promised_amount: ptpAmount })
          .eq('id', call.loan_id).in('status', ['due', 'promised'])
      )
    }
    if (call.loan_id && outcome === 'disputed') {
      await openDispute(call, call.loan_id, execution.summary || null)
      check(await supabase.from('loans').update({ status: 'disputed' }).eq('id', call.loan_id).in('status', ['due', 'promised']))
    }
  }

  check(
    await supabase.from('calls').update({
      call_status: tryAgain ? 'queued' : status,
      ...(tryAgain ? { next_try_at: new Date(Date.now() + RETRY_AFTER_MS).toISOString() } : {}),
      // Stays empty unless a recognised outcome is sent; never guessed.
      call_outcome: outcome ?? (status === 'completed' ? null : status),
      transcript: execution.transcript || '',
      summary: execution.summary || '',
      ptp_amount: ptpAmount,
      ptp_date: ptpDate,
      duration_seconds: duration,
    }).eq('id', call.id)
  )

  if (call.campaign_id) {
    const campaignId = call.campaign_id
    await advanceQuietly(() => advanceLoanCampaign(campaignId))
  }
  return {}
}
