import { randomUUID } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readAmount, readDay, readLoanRows } from '../api/_lib/loan-rows'
import { createClient, openDatabase } from './database'

const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../api/_lib/supabase.js', () => ({ get supabase() { return state.client } }))
vi.mock('../api/_lib/auth.js', async (original) => ({
  ...(await original<typeof import('../api/_lib/auth')>()), isSignedIn: async () => true,
}))

type Handler = (req: never, res: never) => unknown
const { default: loans } = await import('../api/loans')
const { default: calls } = await import('../api/calls')
const { default: campaigns } = await import('../api/campaigns')
const { default: cases } = await import('../api/cases')
const { default: items } = await import('../api/items')
const { default: webhook } = await import('../api/webhook/bolna')
const { default: cron } = await import('../api/cron/campaigns')
const { default: assistantCalls } = await import('../api/assistant-calls')

const [ERRAND, FRONT_DESK, LOANS] = [randomUUID(), randomUUID(), randomUUID()]
const NOON = new Date('2026-12-19T06:30:00Z')
let db: PGlite
let bolna: ReturnType<typeof vi.fn>

beforeAll(async () => {
  db = await openDatabase()
  state.client = createClient(db)
}, 60_000)
beforeEach(async () => {
  await db.exec('truncate items, assistant_calls, matters, contacts, calls, campaigns, loans, call_campaigns, campaign_contacts cascade')
  for (const [name, value] of Object.entries({
    BOLNA_API_KEY: 'k', BOLNA_AGENT_ID: LOANS, BOLNA_ERRAND_AGENT_ID: ERRAND, BOLNA_FRONT_DESK_AGENT_ID: FRONT_DESK,
    BOLNA_WEBHOOK_SECRET: 'hook', CRON_SECRET: 'tick',
  })) vi.stubEnv(name, value)
  vi.useFakeTimers({ toFake: ['Date'], now: NOON })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  bolna = vi.fn(async () => Response.json({ execution_id: randomUUID() }))
  vi.stubGlobal('fetch', bolna)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function send(handler: Handler, body: unknown, headers: Record<string, string> = {}) {
  const reply = { status: 200, body: {} as Record<string, unknown> }
  const res = {
    status(code: number) { reply.status = code; return res },
    json(value: Record<string, unknown>) { reply.body = value; return res },
  }
  await handler({ method: 'POST', headers, query: {}, body } as never, res as never)
  return reply
}
const report = (body: unknown) => send(webhook, body, { 'x-webhook-secret': 'hook' })
const tick = () => send(cron, undefined, { authorization: 'Bearer tick' })
const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
const one = async (sql: string) => (await rows(sql))[0]
const later = (hours: number) => vi.setSystemTime(new Date(Date.now() + hours * 3_600_000))
const answers = (group: string, values: Record<string, string>) => ({
  [group]: Object.fromEntries(Object.entries(values).map(([name, subjective]) => [name, { subjective }])),
})

const loan = (index: number, over = {}) => ({
  name: `Borrower ${index}`, phone: `98765000${10 + index}`, loan_account: `L${index}`, overdue_amount: '1,25,000', due_date: '15/11/2026', ...over,
})
async function upload(count: number, name = 'December') {
  const reply = await send(loans, { action: 'upload', name, rows: Array.from({ length: count }, (_, index) => loan(index)) })
  expect(reply.status).toBe(200)
  return reply.body.campaign_id as string
}
const start = (id: string, kind = 'loan') => send(campaigns, { kind, id, action: 'start' })
const loanResult = (id: unknown, outcome: string, over = {}) => report({
  id, agent_id: LOANS, status: 'completed', conversation_duration: 30, transcript: 'user: ok', summary: 'He already paid.',
  extracted_data: answers('Collections', { call_outcome: outcome, ptp_date: '2026-12-24', ptp_amount: '5000' }), ...over,
})
const noAnswer = (id: unknown) => report({ id, agent_id: LOANS, status: 'no-answer' })
const heard = (id: string, values: Record<string, string>, over = {}) => report({
  id, agent_id: FRONT_DESK, status: 'completed', conversation_duration: 40, transcript: 'user: hello', summary: 'A call.',
  user_number: '+919876500001', telephony_data: { call_type: 'inbound' }, extracted_data: answers('Assistant', values), ...over,
})
/** Finishes the outgoing assistant call that is under way. */
async function reply(values: Record<string, string>, over = {}) {
  const { bolna_call_id } = await one("select bolna_call_id from assistant_calls where status = 'queued'")
  return heard(bolna_call_id as string, values, { agent_id: ERRAND, user_number: undefined, telephony_data: { call_type: 'outbound' }, ...over })
}
const complaint = { caller_name: 'Priya Nair', caller_type: 'Customer', case_type: 'Complaint', complaint_category: 'Payment', severity: 'Urgent', matter_title: 'Charged twice' }

describe('reading uploaded loans', () => {
  it('reads Indian amounts and refuses to guess', () => {
    expect(['1,25,000', '₹45,000', 'Rs. 4500/-', '125,000.50', '800'].map(readAmount)).toEqual([125000, 45000, 4500, 125000.5, 800])
    expect(['', '1,5', '0', '-5', '45k', 'abc', '1.250.000'].map(readAmount)).toEqual(Array(7).fill(null))
  })
  it('reads days with the day first', () => {
    expect(['2026-11-05', '05/11/2026', '5-11-2026', '5 Nov 2026'].map(readDay)).toEqual(Array(4).fill('2026-11-05'))
    expect(['', '31/02/2026', '11/15/2026', 'soon'].map(readDay)).toEqual(Array(4).fill(null))
  })
  it('keeps good rows and explains the bad ones', () => {
    const { rows: good, errors } = readLoanRows([loan(1), loan(1), loan(2, { phone: '123', due_date: '' })], NOON)
    expect(good).toHaveLength(1)
    expect(good[0]).toMatchObject({ phone: '+919876500011', overdue_amount: 125000, bucket: '31-60' })
    expect(errors).toEqual(['Row 2: loan account L1 appears twice', 'Row 3: "123" is not a mobile number, "" is not a date'])
  })
  it('saves nothing when a row is wrong', async () => {
    const reply = await send(loans, { action: 'upload', name: 'X', rows: [loan(1), loan(2, { overdue_amount: 'lots' })] })
    expect(reply.status).toBe(400)
    expect(await rows('select * from loans')).toEqual([])
  })
})

describe('loan campaigns', () => {
  it('rings each person once when started from two tabs', async () => {
    const id = await upload(3)
    await Promise.all([start(id), start(id), tick(), tick()])
    const rung = bolna.mock.calls.map(([, request]) => JSON.parse(request.body).recipient_phone_number)
    expect(new Set(rung).size).toBe(rung.length)
    expect(rung).toHaveLength(3)
  })

  it('starts the next call when one ends, and finishes by itself', async () => {
    const id = await upload(5)
    expect((await start(id)).body.started).toBe(3)
    for (let done = 0; done < 5; done++) {
      const { bolna_call_id } = await one("select bolna_call_id from calls where call_status = 'initiated'")
      await loanResult(bolna_call_id, 'PTP_Confirmed')
    }
    expect(bolna).toHaveBeenCalledTimes(5)
    expect(await one('select status from campaigns')).toEqual({ status: 'completed' })
    expect(await one('select distinct status, promised_amount::int as amount from loans')).toEqual({ status: 'promised', amount: 5000 })
  })

  it('tries three times, two hours apart, and ignores repeated reports', async () => {
    const id = await upload(1)
    await start(id)
    for (const tries of [1, 2, 3]) {
      const { bolna_call_id } = await one('select bolna_call_id from calls')
      await noAnswer(bolna_call_id)
      await noAnswer(bolna_call_id)
      await tick()
      expect(bolna).toHaveBeenCalledTimes(tries)
      later(2.1)
      await tick()
    }
    expect(bolna).toHaveBeenCalledTimes(3)
    expect(await one('select call_status, attempts from calls')).toEqual({ call_status: 'no_answer', attempts: 3 })
    expect(await one('select status from campaigns')).toEqual({ status: 'completed' })
  })

  it('waits for the morning', async () => {
    const id = await upload(1)
    vi.setSystemTime(new Date('2026-12-19T14:00:00Z'))
    expect((await start(id)).body).toMatchObject({ started: 0, afterHours: true })
    vi.setSystemTime(new Date('2026-12-20T03:35:00Z'))
    await tick()
    expect(bolna).toHaveBeenCalledTimes(1)
  })

  it('pauses when Bolna keeps refusing, and tries those people again later', async () => {
    const id = await upload(5)
    bolna.mockImplementation(async () => Response.json({ message: 'Low balance' }, { status: 400 }))
    expect((await start(id)).body).toMatchObject({ started: 0, error: 'Low balance' })
    expect(bolna).toHaveBeenCalledTimes(3)
    expect(await one('select status, last_error from campaigns')).toEqual({ status: 'paused', last_error: 'Low balance' })
    bolna.mockImplementation(async () => Response.json({ execution_id: randomUUID() }))
    await start(id)
    expect(await one("select count(*)::int as n from calls where call_status = 'failed'")).toEqual({ n: 0 })
  })

  it('does not ring again when Bolna never replied', async () => {
    const id = await upload(1)
    bolna.mockRejectedValue(new Error('timeout'))
    await start(id)
    await tick()
    const call = await one('select id from calls')
    expect((await send(calls, { call_id: call.id })).status).toBe(409)
    expect(bolna).toHaveBeenCalledTimes(1)
    // The report still finds the call, by the ID that was sent with it.
    const recipient_data = JSON.parse(bolna.mock.calls[0][1].body).user_data
    await loanResult('late', 'PTP_Confirmed', { context_details: { recipient_data } })
    expect(await one('select call_status from calls')).toEqual({ call_status: 'completed' })
  })

  it('skips paid loans and people who asked not to be called', async () => {
    const id = await upload(3)
    const { id: paid } = await one("select id from loans where loan_account = 'L0'")
    expect((await send(loans, { id: paid, action: 'paid' })).status).toBe(200)
    await db.exec("update contacts set do_not_call = true where phone = '+919876500011'")
    await start(id)
    expect(bolna).toHaveBeenCalledTimes(1)
    expect(await rows("select loan_account from calls where call_status = 'skipped' order by 1")).toEqual([{ loan_account: 'L0' }, { loan_account: 'L1' }])
  })

  it('remembers when a borrower asks not to be called', async () => {
    await start(await upload(1))
    const { bolna_call_id } = await one('select bolna_call_id from calls')
    await loanResult(bolna_call_id, 'Unclear', { extracted_data: answers('Collections', { do_not_call: 'Yes' }) })
    expect(await one('select do_not_call from contacts')).toEqual({ do_not_call: true })
  })

  it('opens one complaint for a disputed loan, and stops reminders until it is solved', async () => {
    await start(await upload(1))
    const { bolna_call_id } = await one('select bolna_call_id from calls')
    await Promise.all([loanResult(bolna_call_id, 'Disputed'), loanResult(bolna_call_id, 'Disputed')])
    await loanResult(bolna_call_id, 'Disputed')
    const opened = await rows("select id, type, stage, source from matters")
    expect(opened).toMatchObject([{ type: 'complaint', stage: 'new', source: 'loan' }])
    expect(await rows("select title from items")).toHaveLength(1)

    const second = await upload(1, 'Second')
    await start(second)
    expect(bolna).toHaveBeenCalledTimes(1)
    expect(await one('select status from campaigns where campaign_name = \'Second\'')).toEqual({ status: 'completed' })

    expect((await send(cases, { id: opened[0].id, action: 'move', stage: 'solved' })).status).toBe(200)
    expect(await one('select status from loans')).toEqual({ status: 'due' })
    expect(await one('select status from items')).toEqual({ status: 'dismissed' })
    // A repeat of the old report must not open it again.
    await loanResult(bolna_call_id, 'Disputed')
    expect(await rows('select id from matters')).toHaveLength(1)
    expect(await one('select status from loans')).toEqual({ status: 'due' })
  })
})

describe('complaints', () => {
  it('goes from a call to solved only when the customer agrees', async () => {
    await db.exec("insert into contacts (name, phone) values ('Rahul Verma', '+919876500002')")
    await heard('in-1', { ...complaint, next_step: 'Ask Rahul about the double charge', next_step_person: 'Rahul' })
    expect(await one('select type, stage, priority, details from matters')).toMatchObject({
      type: 'complaint', stage: 'new', priority: 'urgent', details: { category: 'payment' },
    })
    const due = (await one('select due_at from matters')).due_at as Date
    expect(due.getTime() - NOON.getTime()).toBe(4 * 3_600_000)

    const approve = async () => {
      const { id } = await one("select id from items where kind = 'task' and status = 'open'")
      expect((await send(items, { id, action: 'approve' })).status).toBe(200)
    }
    const stage = async () => (await one('select stage from matters')).stage

    await approve()
    expect(await stage()).toBe('working')
    await reply({ errand_result: 'Done', errand_answer: 'The second charge was refunded today' })

    const task = await one("select title, purpose from items where kind = 'task' and status = 'open'")
    expect(task).toEqual({ title: 'Call Priya back with the update: The second charge was refunded today', purpose: 'check_solved' })
    await approve()
    expect(await stage()).toBe('checking')
    expect(JSON.parse(bolna.mock.calls[1][1].body)).toMatchObject({ recipient_phone_number: '+919876500001' })
    await reply({ problem_solved: 'No', errand_answer: 'The money has not arrived' })
    expect(await stage()).toBe('working')
    expect((await one('select details from matters')).details).toMatchObject({ reopened: 1 })
    expect(await rows("select title from items where kind = 'task' and status = 'open'")).toHaveLength(1)

    const { id } = await one('select id from matters')
    const asks = await Promise.all([send(cases, { id, action: 'check' }), send(cases, { id, action: 'check' })])
    expect(asks.map(({ status }) => status).sort()).toEqual([200, 409])
    await reply({ problem_solved: 'Yes' })
    expect(await stage()).toBe('solved')
    expect(await rows("select title from items where kind = 'task' and status = 'open'")).toEqual([])
    expect(await rows('select id from matters')).toHaveLength(1)
  })

  it('goes back to working when the customer does not pick up', async () => {
    await heard('in-1', complaint)
    const { id } = await one('select id from matters')
    await send(cases, { id, action: 'check' })
    await reply({}, { status: 'no-answer', conversation_duration: 0, transcript: '' })
    expect(await one('select stage from matters')).toEqual({ stage: 'working' })
  })

  it('joins a second call about the same problem, but not a different one', async () => {
    await heard('in-1', { ...complaint, severity: 'Normal' })
    await heard('in-2', complaint)
    expect(await rows('select priority from matters')).toEqual([{ priority: 'urgent' }])
    await heard('in-3', { ...complaint, complaint_category: 'Staff_Behaviour' })
    expect(await rows('select id from matters')).toHaveLength(2)
  })

  it('agrees on one complaint when the same report arrives twice at once', async () => {
    await Promise.all([heard('in-1', complaint), heard('in-1', complaint)])
    expect(await rows('select id from matters')).toHaveLength(1)
  })

  it('can be added by hand or from a file', async () => {
    expect((await send(cases, { action: 'create', type: 'complaint', name: 'A', phone: '9876500009' })).status).toBe(400)
    expect(await rows('select * from contacts')).toEqual([])
    const { body } = await send(cases, {
      action: 'import', type: 'complaint',
      rows: [{ name: 'A', phone: '9876500009', title: 'No receipt' }, { name: 'B', phone: '12', title: 'x' }, { name: 'C', phone: '9876500008' }],
    })
    expect(body).toMatchObject({ added: 1, errors: ['Row 2: the mobile number is not valid', expect.stringMatching(/^Row 3: What is the problem/)] })
    expect(await rows('select kind from items')).toEqual([{ kind: 'task' }])
  })
})

describe('leads', () => {
  const lead = { caller_name: 'Meera Joshi', case_type: 'Lead' }

  it('keeps one open lead per person and moves it forward only', async () => {
    await heard('in-1', { ...lead, lead_need: 'A loan for a bakery oven', lead_amount: '3 lakh', lead_score: 'Hot' })
    expect(await one('select stage, details from matters')).toMatchObject({ stage: 'qualified', details: { score: 'hot', amount: '3 lakh' } })
    expect(await one("select title from items where kind = 'task'")).toEqual({ title: 'Call Meera Joshi and fix a meeting' })
    await heard('in-2', { ...lead, lead_score: 'Cold' })
    const saved = await rows('select id, stage, details from matters')
    expect(saved).toMatchObject([{ stage: 'qualified', details: { need: 'A loan for a bakery oven', score: 'cold' } }])
    expect(await one('select relationship from contacts')).toEqual({ relationship: 'lead' })

    await send(cases, { id: saved[0].id, action: 'move', stage: 'won' })
    expect(await one('select relationship from contacts')).toEqual({ relationship: 'customer' })
    expect((await send(cases, { id: saved[0].id, action: 'move', stage: 'solved' })).status).toBe(400)
  })

  it('turns a file of leads into a sorted list by calling them', async () => {
    const people = [1, 2, 3, 4].map((n) => ({ name: `Lead ${n}`, phone: `987650002${n}` }))
    expect((await send(cases, { action: 'import', type: 'lead', rows: people })).body).toMatchObject({ added: 4, errors: [] })
    const contact_ids = (await rows('select id from contacts')).map(({ id }) => id)
    const { body } = await send(campaigns, {
      action: 'create', type: 'lead', name: 'New leads', goal: 'Find out what they need', questions: ['How much?'], contact_ids,
    })
    expect((await start(body.id as string, 'people')).body.started).toBe(3)
    await reply({ lead_need: 'Shop loan', lead_score: 'Warm' })
    await reply({ meeting_request: 'Wants to visit on Monday' })
    await reply({ lead_score: 'Cold' })
    await reply({}, { status: 'no-answer', conversation_duration: 0, transcript: '' })
    expect(bolna).toHaveBeenCalledTimes(4)
    expect((await rows('select stage from matters order by stage')).map(({ stage }) => stage)).toEqual(['contacted', 'meeting', 'new', 'qualified'])
    expect(await one('select status from call_campaigns')).toEqual({ status: 'running' })

    later(2.1)
    await tick()
    await reply({ lead_need: 'Scooter loan', lead_score: 'Warm' })
    expect(bolna).toHaveBeenCalledTimes(5)
    expect(await one('select status from call_campaigns')).toEqual({ status: 'completed' })
    expect(await rows('select id from matters')).toHaveLength(4)
  })
})

describe('asking not to be called', () => {
  it('blocks every later call to that person', async () => {
    await heard('in-1', { caller_name: 'Priya Nair', do_not_call: 'Yes' })
    const { id } = await one('select id from contacts')
    const reply = await send(assistantCalls, { id: randomUUID(), goal: 'Hello', contact_id: id })
    expect(reply).toMatchObject({ status: 409, body: { error: 'Priya Nair asked not to be called' } })
    expect(await rows('select id from assistant_calls')).toHaveLength(1)
    expect(bolna).not.toHaveBeenCalled()
  })
})

it('keeps the scheduled check behind its own secret', async () => {
  expect((await send(cron, undefined, { authorization: 'Bearer hook' })).status).toBe(401)
})

describe('calls Bolna never reports on', () => {
  it('do not block the same loan in another campaign', async () => {
    await start(await upload(1, 'First'))
    const second = await upload(1, 'Second')
    later(1)
    await start(second)
    expect(bolna).toHaveBeenCalledTimes(2)
  })
  it('do not block asking again whether a complaint is solved', async () => {
    const { body } = await send(cases, { action: 'create', type: 'complaint', name: 'Priya', phone: '9876500001', title: 'Charged twice' })
    expect((await send(cases, { id: body.id, action: 'check' })).status).toBe(200)
    expect((await send(cases, { id: body.id, action: 'check' })).status).toBe(409)
    later(1)
    expect((await send(cases, { id: body.id, action: 'check' })).status).toBe(200)
  })
  it('give the task back to the founder', async () => {
    await heard('in-1', { ...complaint, next_step: 'Call Priya', next_step_person: 'Priya' })
    const task = await one("select id from items where kind = 'task'")
    expect((await send(items, { id: task.id, action: 'approve' })).status).toBe(200)
    later(1)
    await tick()
    expect(await one(`select status from items where id = '${task.id}'`)).toEqual({ status: 'open' })
  })
})

it('keeps a loan disputed for as long as its complaint is open', async () => {
  await start(await upload(1))
  await loanResult((await one('select bolna_call_id from calls')).bolna_call_id, 'Disputed')
  const { id } = await one('select id from loans')
  const status = async () => (await one('select status from loans')).status
  await send(loans, { id, action: 'paid' })
  expect(await status()).toBe('paid')
  await send(loans, { id, action: 'due' })
  expect(await status()).toBe('disputed')
  await send(loans, { id, action: 'paid' })
  await upload(1, 'Again')
  expect(await status()).toBe('disputed')
})

it('still opens the complaint when the first report of a dispute could not be saved', async () => {
  await start(await upload(1))
  const { bolna_call_id: call } = await one('select bolna_call_id from calls')
  const working = state.client as { from: (table: string) => unknown }
  state.client = { from: (table: string) => { if (table === 'matters') throw new Error('offline'); return working.from(table) } }
  expect((await loanResult(call, 'Disputed')).status).toBe(500)
  state.client = working
  expect((await loanResult(call, 'Disputed')).status).toBe(200)
  expect(await rows('select m.stage, l.status from matters m join loans l on l.id = m.loan_id')).toEqual([{ stage: 'new', status: 'disputed' }])
})

it('gives a reopened complaint a new deadline', async () => {
  const { body } = await send(cases, { action: 'create', type: 'complaint', name: 'Priya', phone: '9876500001', title: 'Charged twice', priority: 'urgent' })
  await send(cases, { id: body.id, action: 'move', stage: 'solved' })
  later(24)
  await send(cases, { id: body.id, action: 'move', stage: 'working' })
  expect((await one('select due_at from matters')).due_at).toEqual(new Date(Date.now() + 4 * 3_600_000))
})

it('does not count a call Bolna refused as one of the three tries', async () => {
  const id = await upload(1)
  bolna.mockImplementationOnce(async () => Response.json({ message: 'No balance' }, { status: 400 }))
  await start(id)
  expect(await one('select call_status, attempts from calls')).toEqual({ call_status: 'failed', attempts: 0 })
})

it('never suggests ringing someone who just asked not to be called', async () => {
  await heard('in-1', { caller_name: 'Kavita', caller_type: 'Customer', case_type: 'Lead', matter_title: 'Loan', lead_score: 'Cold', do_not_call: 'Yes' })
  expect(await one('select do_not_call from contacts')).toEqual({ do_not_call: true })
  expect(await rows("select contact_id from items where kind = 'task' and contact_id is not null")).toEqual([])
})
