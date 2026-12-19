import { placeAssistantCall, RequestError, startMatter, type Contact } from './assistant.js'
import { check } from './check.js'
import { isFinished, solveBy, STAGES, type CaseType, type Priority } from './case-rules.js'
import { giveUpLostAssistantCalls } from './lost-calls.js'
import { supabase } from './supabase.js'

export interface Case {
  id: string
  contact_id: string | null
  title: string
  type: CaseType
  stage: string
  priority: Priority
  due_at: string | null
  loan_id: string | null
  details: Record<string, unknown>
}

export { check }
export const SOLVED_QUESTION = 'Is the problem fully solved now? If not, what is still wrong?'

export async function readCase(id: string): Promise<Case | null> {
  return check(await supabase.from('matters').select('*').eq('id', id).maybeSingle())
}

/**
 * The unfinished case a new call belongs to. A person has one open lead at most. Complaints
 * are matched by category, as someone can have two different problems at once.
 */
export async function findOpenCase(
  contactId: string,
  type: 'complaint' | 'lead',
  category: string | null = null
): Promise<Case | null> {
  const cases = check(
    await supabase.from('matters').select('*').eq('contact_id', contactId).eq('type', type)
      .order('created_at', { ascending: false })
  ) as Case[]
  return cases.find((found) =>
    !isFinished(found.stage) &&
    (type === 'lead' || !category || !found.details.category || found.details.category === category)
  ) ?? null
}

/** Moves a case to a stage, with everything that follows from it. */
export async function moveCase(found: Case, stage: string, details: Record<string, unknown> = {}) {
  if (!STAGES[found.type].includes(stage)) throw new RequestError(400, 'A case of this kind has no such stage')
  const finished = isFinished(stage)
  check(
    await supabase.from('matters').update({
      stage,
      closed_at: finished ? new Date().toISOString() : null,
      // A complaint that comes back gets a new deadline; the old one has passed.
      ...(found.type === 'complaint' && isFinished(found.stage) && !finished ? { due_at: solveBy(found.priority) } : {}),
      details: { ...found.details, ...details },
    }).eq('id', found.id)
  )
  if (finished) {
    check(
      await supabase.from('items').update({ status: 'dismissed', updated_at: new Date().toISOString() })
        .eq('matter_id', found.id).eq('kind', 'task').eq('status', 'open')
    )
  }
  if (found.type === 'complaint' && found.loan_id) {
    // Reminder calls wait for as long as the loan is disputed.
    const loan = supabase.from('loans')
    check(
      finished
        ? await loan.update({ status: 'due' }).eq('id', found.loan_id).eq('status', 'disputed')
        : await loan.update({ status: 'disputed' }).eq('id', found.loan_id).in('status', ['due', 'promised'])
    )
  }
  if (stage === 'won' && found.contact_id) {
    check(
      await supabase.from('contacts').update({ relationship: 'customer' })
        .eq('id', found.contact_id).in('relationship', ['lead', 'other'])
    )
  }
}

/** Loans with an unsolved complaint stay disputed, so marking one as due cannot restart its reminder calls. */
export async function holdDisputed(loanIds: string[]) {
  const about = check(
    await supabase.from('matters').select('loan_id, stage').eq('type', 'complaint').in('loan_id', loanIds)
  ) as { loan_id: string; stage: string }[]
  const disputed = about.filter((found) => !isFinished(found.stage)).map((found) => found.loan_id)
  if (disputed.length) {
    check(await supabase.from('loans').update({ status: 'disputed' }).in('id', disputed).in('status', ['due', 'promised']))
  }
}

/** Moves a complaint on when a call about it goes out. */
export async function noteCallAbout(matterId: string, checkingIfSolved: boolean) {
  const { error } = await supabase
    .from('matters')
    .update({ stage: checkingIfSolved ? 'checking' : 'working' })
    .eq('id', matterId)
    .eq('type', 'complaint')
    .in('stage', checkingIfSolved ? ['new', 'working'] : ['new'])
  // The phone is already ringing, so this must not look like a failed call.
  if (error) console.error('Could not move the complaint on:', error.message)
}

/** Calls the customer to ask whether their complaint is solved. */
export async function askIfSolved(id: string) {
  const found = await readCase(id)
  if (!found || found.type !== 'complaint') throw new RequestError(404, 'Complaint not found')
  if (isFinished(found.stage)) throw new RequestError(409, 'This complaint is already solved')
  if (!found.contact_id) throw new RequestError(400, 'This complaint has no customer to call')
  await giveUpLostAssistantCalls('matter_id', id)
  const contact: Contact = check(await supabase.from('contacts').select('*').eq('id', found.contact_id).single())!
  const placed = await placeAssistantCall({
    contact,
    goal: `Ask whether this problem is solved: ${found.title}`,
    questions: [SOLVED_QUESTION],
    matterId: found.id,
    purpose: 'check_solved',
  })
  await noteCallAbout(found.id, true)
  return placed
}

/** A step for the founder to decide on, which no assistant call suggested. */
export async function suggestStep(matterId: string, title: string, body: string | null = null) {
  check(
    await supabase.from('items')
      .insert({ matter_id: matterId, kind: 'task', title: title.slice(0, 600), body, status: 'open' })
  )
}

/** Opens a complaint when a borrower disputes a loan, unless one is already open for it. */
export async function openDispute(
  call: { id: string; contact_id: string | null; borrower_name: string; loan_account: string },
  loanId: string,
  summary: string | null
) {
  const about = check(
    await supabase.from('matters').select('id, stage, loan_call_id').eq('loan_id', loanId).eq('type', 'complaint')
  ) as { id: string; stage: string; loan_call_id: string | null }[]
  if (about.some((found) => !isFinished(found.stage) || found.loan_call_id === call.id)) return

  let matterId: string
  try {
    matterId = await startMatter(`${call.borrower_name} disputes loan ${call.loan_account}`, call.contact_id, {
      type: 'complaint', stage: 'new', priority: 'normal', due_at: solveBy('normal'), source: 'loan',
      loan_id: loanId, loan_call_id: call.id, details: { category: 'payment', wants: summary || null },
    })
  } catch (error) {
    // The same report arriving twice at once: the other one opened it.
    const [opened] = check(await supabase.from('matters').select('id').eq('loan_call_id', call.id))!
    if (opened) return
    throw error
  }
  await suggestStep(matterId, `Check the records for loan ${call.loan_account} and find out why ${call.borrower_name} disputes it`, summary || null)
}
