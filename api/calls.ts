import { isUuid, RequestError } from './_lib/assistant.js'
import { placeLoanCall } from './_lib/campaigns.js'
import { FIRST_HOUR, inCallingHours, LAST_HOUR } from './_lib/case-rules.js'
import { signedInPost } from './_lib/handler.js'
import { giveUpLostLoanCalls, LOAN_ACTIVE } from './_lib/lost-calls.js'
import { supabase } from './_lib/supabase.js'

/** Places the loan call for one borrower, outside a campaign run. */
export default signedInPost(async (body) => {
  if (!isUuid(body.call_id)) throw new RequestError(400, 'Missing call_id')
  if (!inCallingHours()) {
    throw new RequestError(409, `Loan calls go out from ${FIRST_HOUR} AM to ${LAST_HOUR - 12} PM`)
  }
  await giveUpLostLoanCalls('id', body.call_id)
  const { data: call, error } = await supabase.from('calls').select('*').eq('id', body.call_id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!call) throw new RequestError(404, 'Call not found')
  if (LOAN_ACTIVE.includes(call.call_status)) {
    throw new RequestError(409, 'This borrower is already being called')
  }

  const placed = await placeLoanCall(call)
  if (placed.result === 'refused') throw new RequestError(502, placed.error)
  if (placed.result === 'skipped' || placed.result === 'busy') throw new RequestError(409, placed.reason ?? 'This call cannot be made')
  return { unsure: placed.result === 'unsure' }
})
