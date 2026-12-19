import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient, openDatabase } from './database'

const state = vi.hoisted(() => ({ client: null as unknown, signedIn: true }))
vi.mock('../api/_lib/supabase.js', () => ({
  get supabase() {
    return state.client
  },
}))
vi.mock('../api/_lib/auth.js', async (original) => ({
  ...(await original<typeof import('../api/_lib/auth')>()),
  isSignedIn: async () => state.signedIn,
}))

const { default: assistantCalls } = await import('../api/assistant-calls')
const { default: items } = await import('../api/items')
const { default: webhook } = await import('../api/webhook/bolna')
const { default: inboundContext } = await import('../api/inbound-context')

const ERRAND = randomUUID()
const FRONT_DESK = randomUUID()
const COLLECTIONS = randomUUID()

let db: PGlite
let bolna: ReturnType<typeof vi.fn>

beforeAll(async () => {
  db = await openDatabase()
  state.client = createClient(db)
}, 60_000)

beforeEach(async () => {
  await db.exec('truncate items, assistant_calls, contacts, calls, campaigns cascade')
  state.signedIn = true
  vi.stubEnv('BOLNA_API_KEY', 'test-key')
  vi.stubEnv('BOLNA_AGENT_ID', COLLECTIONS)
  vi.stubEnv('BOLNA_ERRAND_AGENT_ID', ERRAND)
  vi.stubEnv('BOLNA_FRONT_DESK_AGENT_ID', FRONT_DESK)
  vi.stubEnv('BOLNA_WEBHOOK_SECRET', 'hook')
  vi.stubEnv('INBOUND_CONTEXT_TOKEN', 'lookup')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  bolna = vi.fn(async () => Response.json({ execution_id: randomUUID() }))
  vi.stubGlobal('fetch', bolna)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Handler = (req: never, res: never) => unknown
async function send(handler: Handler, request: Record<string, unknown>) {
  const reply = { status: 0, body: {} as Record<string, unknown> }
  const res = {
    status(code: number) {
      reply.status = code
      return res
    },
    json(body: Record<string, unknown>) {
      reply.body = body
      return res
    },
  }
  await handler({ method: 'POST', headers: {}, query: {}, ...request } as never, res as never)
  return reply
}
const post = (handler: Handler, body: unknown) => send(handler, { body })
const report = (body: unknown) => send(webhook, { body, headers: { 'x-webhook-secret': 'hook' } })
const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows

const extracted = (answers: Record<string, string>) => ({
  Assistant: Object.fromEntries(
    Object.entries(answers).map(([name, subjective]) => [name, { subjective, objective: null, status: 'completed' }])
  ),
})
const priyaCalls = (over: Record<string, unknown> = {}) => ({
  id: 'exec-priya',
  agent_id: FRONT_DESK,
  status: 'completed',
  conversation_duration: 62.4,
  transcript: 'assistant: Hello\nuser: My order is late',
  summary: 'Priya says her order is four days late.',
  user_number: '+919876500001',
  telephony_data: { call_type: 'inbound' },
  extracted_data: extracted({
    caller_name: 'Priya Nair',
    caller_type: 'Customer',
    urgency: 'Urgent',
    payment_direction: 'Collect',
    payment_amount: '45000',
    payment_due_date: '2026-12-21',
    next_step: 'Call Rahul and get a new delivery date',
    next_step_person: 'Rahul',
    draft_reply: 'Hi Priya, we are checking on this today.',
    meeting_request: 'NA',
  }),
  ...over,
})
const addContact = async (name: string, phone: string) => {
  const id = randomUUID()
  await db.query('insert into contacts (id, name, phone) values ($1, $2, $3)', [id, name, phone])
  return id
}

describe('making a call', () => {
  const call = () => ({ id: randomUUID(), name: 'Rahul', phone: '98765 43210', goal: 'Get the new delivery date', questions: ['Which day?', ' '] })

  it('saves the contact and call, and sends the goal to Bolna', async () => {
    expect((await post(assistantCalls, call())).status).toBe(200)
    const sent = JSON.parse(bolna.mock.calls[0][1].body)
    expect(sent).toMatchObject({
      agent_id: ERRAND,
      recipient_phone_number: '+919876543210',
      user_data: { contact_name: 'Rahul', questions: '1. Which day?' },
    })
    const [saved] = await rows('select * from assistant_calls')
    expect(saved).toMatchObject({ status: 'queued', caller_name: 'Rahul', questions: ['Which day?'] })
    expect(saved.id).toBe(sent.user_data.assistant_call_id)
  })

  it('rings once when the same request is sent twice', async () => {
    const request = call()
    const replies = await Promise.all([post(assistantCalls, request), post(assistantCalls, request)])
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409])
    expect(bolna).toHaveBeenCalledTimes(1)
  })

  it('refuses bad requests without calling anyone', async () => {
    for (const change of [{ phone: '12345' }, { goal: ' ' }, { questions: ['a', 'b', 'c', 'd'] }, { id: 'x' }]) {
      expect((await post(assistantCalls, { ...call(), ...change })).status).toBe(400)
    }
    state.signedIn = false
    expect((await post(assistantCalls, call())).status).toBe(401)
    expect(bolna).not.toHaveBeenCalled()
  })

  it("shows Bolna's reason when the call is refused", async () => {
    bolna.mockResolvedValue(Response.json({ message: 'Number not verified' }, { status: 400 }))
    const reply = await post(assistantCalls, call())
    expect(reply).toMatchObject({ status: 502, body: { error: 'Number not verified' } })
    expect(await rows('select status, error_message from assistant_calls')).toEqual([
      { status: 'failed', error_message: 'Number not verified' },
    ])
  })
})

describe('call reports from Bolna', () => {
  it('rejects a wrong secret', async () => {
    expect((await send(webhook, { body: priyaCalls(), headers: {} })).status).toBe(401)
  })

  it('turns an incoming call into items, once', async () => {
    const rahul = await addContact('Rahul Verma', '+919876500002')
    await report(priyaCalls({ status: 'ringing' }))
    await Promise.all([report(priyaCalls()), report(priyaCalls())])
    expect((await report(priyaCalls())).status).toBe(200)

    const calls = await rows('select * from assistant_calls')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      direction: 'inbound', status: 'completed', caller_name: 'Priya Nair',
      caller_type: 'customer', urgency: 'urgent', duration_seconds: 62,
    })
    expect(await rows("select relationship from contacts where name = 'Priya Nair'")).toEqual([{ relationship: 'customer' }])

    const saved = await rows('select kind, title, amount, contact_id from items order by kind')
    expect(saved.map((item) => item.kind)).toEqual(['draft', 'payment', 'task'])
    expect(Number(saved[1].amount)).toBe(45000)
    // The step is about Rahul, not the caller.
    expect(saved[2].contact_id).toBe(rahul)
  })

  it('asks the founder when the next person is not certain', async () => {
    await addContact('Rahul Verma', '+919876500002')
    await addContact('Rahul Shah', '+919876500003')
    await report(priyaCalls())
    expect(await rows("select contact_id from items where kind = 'task'")).toEqual([{ contact_id: null }])
  })

  it('keeps edits and dismissals when a report is repeated', async () => {
    await report(priyaCalls())
    await db.exec("update items set status = 'dismissed', title = 'Mine' where kind = 'task'")
    await report(priyaCalls())
    expect(await rows("select status, title from items where kind = 'task'")).toEqual([{ status: 'dismissed', title: 'Mine' }])
  })

  it('never moves a finished call backwards', async () => {
    await report(priyaCalls())
    await report(priyaCalls({ status: 'in-progress' }))
    await report(priyaCalls({ status: 'ringing' }))
    expect(await rows('select status from assistant_calls')).toEqual([{ status: 'completed' }])
  })

  it('does not count a rejected call as a conversation', async () => {
    await report(priyaCalls({ conversation_duration: 0, transcript: '' }))
    expect(await rows('select status from assistant_calls')).toEqual([{ status: 'no_answer' }])
    expect(await rows('select * from items')).toEqual([])
  })

  it('leaves nothing to do, and no contact, after a spam call', async () => {
    const spam = priyaCalls()
    spam.extracted_data.Assistant.caller_type.subjective = 'Sales_Spam'
    await report(spam)
    expect(await rows('select caller_type from assistant_calls')).toEqual([{ caller_type: 'sales_spam' }])
    expect(await rows('select * from items')).toEqual([])
    expect(await rows('select * from contacts')).toEqual([])
  })

  it('still saves collections calls, and catches rejected ones', async () => {
    await db.exec(`insert into calls (borrower_name, phone_number, loan_account, overdue_amount, due_date, bolna_call_id)
      values ('A', '9876543210', 'L1', 100, '2026-12-01', 'c1'), ('B', '9876543211', 'L2', 100, '2026-12-01', 'c2')`)
    const Collections = { call_outcome: { objective: 'PTP_Confirmed' }, ptp_amount: { subjective: '100' }, ptp_date: { subjective: '2026-12-24' } }
    const done = { agent_id: COLLECTIONS, status: 'completed', transcript: 'user: yes' }
    await report({ ...done, id: 'c1', conversation_duration: 50, extracted_data: { Collections } })
    await report({ ...done, id: 'c2', conversation_duration: 0 })
    expect(await rows('select call_status, call_outcome from calls order by bolna_call_id')).toEqual([
      { call_status: 'completed', call_outcome: 'ptp_confirmed' },
      { call_status: 'no_answer', call_outcome: 'no_answer' },
    ])
    expect(await rows('select * from assistant_calls')).toEqual([])
  })
})

describe('approving a suggested step', () => {
  async function suggestion() {
    await addContact('Rahul Verma', '+919876500002')
    await report(priyaCalls())
    return (await rows("select id from items where kind = 'task'"))[0].id as string
  }
  const answered = (id: unknown, over = {}) => ({
    id: 'exec-rahul', agent_id: ERRAND, status: 'completed', conversation_duration: 30,
    transcript: 'user: Monday', summary: 'New date is Monday.', user_number: '+919876500002',
    telephony_data: { call_type: 'outbound' }, context_details: { recipient_data: { assistant_call_id: id } },
    extracted_data: extracted({ errand_result: 'Done', errand_answer: 'It arrives on Monday' }), ...over,
  })

  it('places one call however many times it is tapped', async () => {
    const id = await suggestion()
    const replies = await Promise.all([1, 2, 3].map(() => post(items, { id, action: 'approve' })))
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 409, 409])
    expect(bolna).toHaveBeenCalledTimes(1)
    expect(JSON.parse(bolna.mock.calls[0][1].body).recipient_phone_number).toBe('+919876500002')
  })

  it('finishes the task when the answer arrives, even before the call ID is saved', async () => {
    const id = await suggestion()
    bolna.mockImplementation(async (_url, request) => {
      await report(answered(JSON.parse(request.body).user_data.assistant_call_id, { status: 'in-progress' }))
      return Response.json({ execution_id: 'exec-rahul' })
    })
    const { body } = await post(items, { id, action: 'approve' })
    await report(answered(body.call_id))
    expect(await rows("select status, result, answer from assistant_calls where direction = 'outbound'")).toEqual([
      { status: 'completed', result: 'done', answer: 'It arrives on Monday' },
    ])
    expect(await rows(`select status from items where id = '${id}'`)).toEqual([{ status: 'done' }])
  })

  it('brings the task back when nobody answers, and allows another try', async () => {
    const id = await suggestion()
    const { body } = await post(items, { id, action: 'approve' })
    await report(answered(body.call_id, { status: 'no-answer', conversation_duration: 0, transcript: '', id: undefined }))
    const [call] = await rows("select bolna_call_id from assistant_calls where direction = 'outbound'")
    await report(answered(body.call_id, { id: call.bolna_call_id, status: 'no-answer', conversation_duration: 0, transcript: '' }))
    expect(await rows(`select status from items where id = '${id}'`)).toEqual([{ status: 'open' }])

    expect((await post(items, { id, action: 'approve' })).status).toBe(200)
    // A repeat of the first report must not disturb the second call.
    await report(answered(body.call_id, { id: call.bolna_call_id, status: 'no-answer', conversation_duration: 0, transcript: '' }))
    expect(await rows(`select status from items where id = '${id}'`)).toEqual([{ status: 'approved' }])
  })

  it('leaves the task waiting when Bolna refuses', async () => {
    const id = await suggestion()
    bolna.mockResolvedValue(Response.json({ message: 'Low balance' }, { status: 400 }))
    expect((await post(items, { id, action: 'approve' })).body.error).toBe('Low balance')
    expect(await rows(`select status from items where id = '${id}'`)).toEqual([{ status: 'open' }])
  })

  it('does not offer a second call when Bolna never replied', async () => {
    const id = await suggestion()
    bolna.mockRejectedValue(new Error('timeout'))
    expect((await post(items, { id, action: 'approve' })).body).toMatchObject({ unsure: true })
    expect((await post(items, { id, action: 'approve' })).status).toBe(409)
    // Reopening is the founder's way to say "it never rang".
    expect((await post(items, { id, action: 'reopen' })).status).toBe(200)
  })

  it('needs a person to call', async () => {
    await report(priyaCalls())
    const [{ id }] = await rows("select id from items where kind = 'task'")
    expect((await post(items, { id, action: 'approve' })).status).toBe(400)
    expect((await post(items, { id, action: 'approve', name: 'Rahul', phone: '9876500002' })).status).toBe(200)
  })

  it('edits, keeps, completes and dismisses', async () => {
    const id = await suggestion()
    expect((await post(items, { id, action: 'edit', title: 'Ring Rahul', amount: -1 })).status).toBe(400)
    expect((await post(items, { id, action: 'edit', title: 'Ring Rahul' })).status).toBe(200)
    for (const action of ['keep', 'done', 'reopen', 'dismiss']) {
      expect((await post(items, { id, action })).status).toBe(200)
    }
    expect(await rows(`select title, status from items where id = '${id}'`)).toEqual([{ title: 'Ring Rahul', status: 'dismissed' }])
  })
})

describe('recognising a caller', () => {
  const look = (number: string, token = 'lookup') =>
    send(inboundContext, { method: 'GET', query: { contact_number: number }, headers: { authorization: `Bearer ${token}` } })

  it('names a known caller and recalls the last conversation', async () => {
    await report(priyaCalls())
    expect((await look('+919876500001')).body).toMatchObject({
      known_caller: 'yes', caller_name: 'Priya Nair', last_conversation: 'Priya says her order is four days late.',
    })
    expect((await look('+919876599999')).body).toMatchObject({ known_caller: 'no' })
    expect((await look('+919876500001', 'wrong')).status).toBe(401)
  })
})
