import { check } from './check.js'
import { supabase } from './supabase.js'

/** A call Bolna has not reported on for this long is given up, so it cannot block the next one. */
const LOST_AFTER_MS = 30 * 60_000
export const ACTIVE = ['queued', 'ringing', 'in_progress']
export const LOAN_ACTIVE = ['initiated', 'calling']
const cutOff = () => new Date(Date.now() - LOST_AFTER_MS).toISOString()

/** Gives up lost loan calls for one call, loan or campaign. */
export async function giveUpLostLoanCalls(column: 'id' | 'loan_id' | 'campaign_id', id: string) {
  check(
    await supabase.from('calls').update({ call_status: 'failed' })
      .eq(column, id).in('call_status', LOAN_ACTIVE).lt('started_at', cutOff())
  )
}

/** Gives up lost assistant calls, all of them or those for one case, task or campaign. */
export async function giveUpLostAssistantCalls(column?: 'matter_id' | 'source_item_id' | 'campaign_id', id?: string) {
  let query = supabase.from('assistant_calls')
    .update({ status: 'failed', error_message: 'Bolna never reported how this call ended' })
    .in('status', ACTIVE).lt('started_at', cutOff())
  if (column && id) query = query.eq(column, id)
  const lost = check(await query.select('source_item_id, matter_id, purpose')) as
    { source_item_id: string | null; matter_id: string | null; purpose: string | null }[]

  for (const call of lost) {
    // The task and the complaint need the founder again, as after a call nobody answered.
    if (call.source_item_id) {
      check(
        await supabase.from('items').update({ status: 'open', updated_at: new Date().toISOString() })
          .eq('id', call.source_item_id).eq('status', 'approved')
      )
    }
    if (call.matter_id && call.purpose === 'check_solved') {
      check(await supabase.from('matters').update({ stage: 'working' }).eq('id', call.matter_id).eq('stage', 'checking'))
    }
  }
}
