import { cleanText, isUuid, RequestError } from './_lib/assistant.js'
import { check, holdDisputed } from './_lib/cases.js'
import { signedInPost } from './_lib/handler.js'
import { MAX_LOANS, readLoanRows } from './_lib/loan-rows.js'
import { supabase } from './_lib/supabase.js'

function inParts<T>(values: T[]): T[][] {
  return Array.from({ length: Math.ceil(values.length / 100) }, (_, index) => values.slice(index * 100, index * 100 + 100))
}

/** Saves uploaded loans with their borrowers, and a draft campaign to call them. */
async function upload(body: Record<string, unknown>) {
  const name = cleanText(body.name, 'Campaign name', 200)
  if (!name) throw new RequestError(400, 'Give the campaign a name')
  if (!Array.isArray(body.rows) || body.rows.length === 0) throw new RequestError(400, 'There are no loans to save')
  if (body.rows.length > MAX_LOANS) throw new RequestError(400, `Upload ${MAX_LOANS} loans at most at a time`)
  const { rows, errors } = readLoanRows(body.rows.map((row) => (row && typeof row === 'object' ? row : {})))
  if (errors.length) throw new RequestError(400, errors[0])

  const contactIds = new Map<string, string>()
  const loanIds = new Map<string, string>()
  const people = [...new Map(rows.map((row) => [row.phone, row])).values()]
  for (const part of inParts(people)) {
    check(
      await supabase.from('contacts').upsert(
        part.map((row) => ({ name: row.name, phone: row.phone, relationship: 'customer' })),
        { onConflict: 'phone', ignoreDuplicates: true }
      )
    )
    const saved = check(await supabase.from('contacts').select('id, phone').in('phone', part.map((row) => row.phone))) as { id: string; phone: string }[]
    saved.forEach((contact) => contactIds.set(contact.phone, contact.id))
  }
  for (const part of inParts(rows)) {
    const accounts = part.map((row) => row.loan_account)
    const saved = check(
      await supabase.from('loans').upsert(
        part.map((row) => ({
          contact_id: contactIds.get(row.phone) ?? null, loan_account: row.loan_account, borrower_name: row.name,
          overdue_amount: row.overdue_amount, due_date: row.due_date, language: row.language, bucket: row.bucket,
        })),
        { onConflict: 'loan_account' }
      ).select('id, loan_account')
    ) as { id: string; loan_account: string }[]
    saved.forEach((loan) => loanIds.set(loan.loan_account, loan.id))
    // A paid loan that is uploaded again is overdue again. A disputed one stays disputed.
    check(await supabase.from('loans').update({ status: 'due', paid_at: null }).in('loan_account', accounts).eq('status', 'paid'))
    await holdDisputed(saved.map((loan) => loan.id))
  }

  const campaign = check(
    await supabase.from('campaigns').insert({ campaign_name: name, total_customers: rows.length, status: 'draft' }).select('id').single()
  )!
  for (const part of inParts(rows)) {
    const { error } = await supabase.from('calls').insert(
      part.map((row) => ({
        campaign_id: campaign.id, loan_id: loanIds.get(row.loan_account) ?? null, contact_id: contactIds.get(row.phone) ?? null,
        borrower_name: row.name, phone_number: row.phone, loan_account: row.loan_account, overdue_amount: row.overdue_amount,
        due_date: row.due_date, language: row.language, bucket: row.bucket, call_status: 'queued',
      }))
    )
    if (error) {
      // Half a campaign is worse than none. Its calls go with it.
      await supabase.from('campaigns').delete().eq('id', campaign.id)
      throw new Error(error.message)
    }
  }
  return { campaign_id: campaign.id }
}

/** Uploads loans, or marks one as paid or due again. */
export default signedInPost(async (body) => {
  if (body.action === 'upload') return upload(body)
  if (!isUuid(body.id)) throw new RequestError(400, 'Missing loan ID')
  const changes = {
    paid: { status: 'paid', paid_at: new Date().toISOString() },
    due: { status: 'due', paid_at: null, promised_date: null, promised_amount: null },
  }[body.action as string]
  if (!changes) throw new RequestError(400, 'Unknown action')
  // A disputed loan goes back to due when its complaint is solved.
  const from = body.action === 'paid' ? ['due', 'promised', 'disputed'] : ['paid', 'promised']
  const changed = check(await supabase.from('loans').update(changes).eq('id', body.id).in('status', from).select('id'))!
  if (changed.length === 0) throw new RequestError(409, 'This loan was already changed')
  if (body.action === 'due') await holdDisputed([body.id])
  return {}
})
