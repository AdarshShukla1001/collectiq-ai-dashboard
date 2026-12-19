import { cleanQuestions, cleanText, isUuid, RequestError } from './_lib/assistant.js'
import { advanceLoanCampaign, advancePeopleCampaign } from './_lib/campaigns.js'
import { check } from './_lib/cases.js'
import { signedInPost } from './_lib/handler.js'
import { supabase } from './_lib/supabase.js'

const MAX_PEOPLE = 200
const TYPES = ['general', 'lead', 'feedback']

async function create(body: Record<string, unknown>) {
  const name = cleanText(body.name, 'Name', 120)
  const goal = cleanText(body.goal, 'Goal', 600)
  if (!name) throw new RequestError(400, 'Give the campaign a name')
  if (!goal) throw new RequestError(400, 'What should the assistant find out? Add a goal')
  if (!TYPES.includes(body.type as string)) throw new RequestError(400, 'Choose a kind of campaign')
  const people = Array.isArray(body.contact_ids) ? [...new Set(body.contact_ids)] : []
  if (people.length === 0 || !people.every(isUuid)) throw new RequestError(400, 'Choose who to call')
  if (people.length > MAX_PEOPLE) throw new RequestError(400, `Choose ${MAX_PEOPLE} people at most`)

  const { id } = check(
    await supabase.from('call_campaigns').insert({ name, goal, type: body.type, questions: cleanQuestions(body.questions) }).select('id').single()
  )!
  const { error } = await supabase.from('campaign_contacts').insert(people.map((contact_id) => ({ campaign_id: id, contact_id })))
  if (error) {
    await supabase.from('call_campaigns').delete().eq('id', id)
    throw new Error(error.message)
  }
  return { id }
}

/** Creates, starts or pauses a campaign. `kind` is "loan" for payment reminders, or "people". */
export default signedInPost(async (body) => {
  if (body.action === 'create') return create(body)

  const { id } = body
  if (!isUuid(id)) throw new RequestError(400, 'Missing campaign ID')
  const loans = body.kind === 'loan'
  const table = loans ? 'campaigns' : 'call_campaigns'

  if (body.action === 'pause') {
    const paused = check(await supabase.from(table).update({ status: 'paused' }).eq('id', id).eq('status', 'running').select('id'))!
    if (paused.length === 0) throw new RequestError(409, 'This campaign is not running')
    return {}
  }
  if (body.action !== 'start') throw new RequestError(400, 'Unknown action')

  const started = check(
    await supabase.from(table)
      .update({ status: 'running', last_error: null, ...(loans ? {} : { started_at: new Date().toISOString() }) })
      .eq('id', id).in('status', ['draft', 'paused']).select('id')
  )!
  if (started.length === 0) throw new RequestError(409, 'This campaign is already running or finished')
  if (!loans) return { ...(await advancePeopleCampaign(id)) }

  // Calls Bolna refused never rang, so starting again gives them another chance.
  check(
    await supabase.from('calls').update({ call_status: 'queued' })
      .eq('campaign_id', id).eq('call_status', 'failed').is('bolna_call_id', null).not('error_message', 'is', null)
  )
  return { ...(await advanceLoanCampaign(id)) }
})
