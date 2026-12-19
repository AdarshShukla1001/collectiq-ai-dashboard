import {
  cleanQuestions,
  cleanText,
  isUuid,
  placeAssistantCall,
  readContact,
  RequestError,
} from './_lib/assistant.js'
import { signedInPost } from './_lib/handler.js'

/**
 * Makes one call for the founder. The browser picks the `id`, so sending the same
 * request twice cannot ring someone twice.
 */
export default signedInPost(async (body) => {
  const goal = cleanText(body.goal, 'Goal', 600)
  if (!goal) throw new RequestError(400, 'What should the assistant find out? Add a goal')
  if (!isUuid(body.id)) throw new RequestError(400, 'Missing call ID')
  const questions = cleanQuestions(body.questions)
  const contact = await readContact(body)
  if (!contact) throw new RequestError(400, 'Who should I call? Choose a contact or add a number')

  const { callId, unsure } = await placeAssistantCall({ id: body.id, contact, goal, questions })
  return { call_id: callId, unsure }
})
