import { cleanText, isUuid, readContact, RequestError, startMatter, type Contact } from './_lib/assistant.js'
import { COMPLAINT_CATEGORIES, PRIORITIES, solveBy, type Priority } from './_lib/case-rules.js'
import { askIfSolved, check, findOpenCase, moveCase, readCase, suggestStep } from './_lib/cases.js'
import { signedInPost } from './_lib/handler.js'
import { normalizePhone } from './_lib/phone.js'
import { supabase } from './_lib/supabase.js'

const MAX_ROWS = 200

async function addComplaint(contact: Contact, row: Record<string, unknown>, source: 'form' | 'csv') {
  const title = cleanText(row.title, 'The problem', 200)
  if (!title) throw new RequestError(400, 'What is the problem? Describe it in a few words')
  const priority = (PRIORITIES.includes(row.priority as Priority) ? row.priority : 'normal') as Priority
  const category = COMPLAINT_CATEGORIES.includes(row.category as string) ? row.category : 'other'
  const id = await startMatter(title, contact.id, {
    type: 'complaint', stage: 'new', priority, due_at: solveBy(priority), source,
    details: { category, wants: cleanText(row.wants, 'What they want', 600) },
  })
  await suggestStep(id, `Find an answer for ${contact.name}: ${title}`)
  return { id, joined: false }
}

async function addLead(contact: Contact, row: Record<string, unknown>, source: 'form' | 'csv') {
  const open = await findOpenCase(contact.id, 'lead')
  if (open) return { id: open.id, joined: true }
  const need = cleanText(row.need, 'What they need', 600)
  const id = await startMatter(need ?? `Lead: ${contact.name}`, contact.id, {
    type: 'lead', stage: 'new', source,
    details: { need, amount: cleanText(row.amount, 'Amount', 120) },
  })
  return { id, joined: false }
}

async function addOne(type: unknown, row: Record<string, unknown>, source: 'form' | 'csv') {
  const add = type === 'complaint' ? addComplaint : type === 'lead' ? addLead : null
  if (!add) throw new RequestError(400, 'Choose a complaint or a lead')
  // Checked before the contact is saved, so a mistake leaves nothing behind.
  if (type === 'complaint' && !cleanText(row.title, 'The problem', 200)) {
    throw new RequestError(400, 'What is the problem? Describe it in a few words')
  }
  const contact = await readContact({ relationship: type === 'lead' ? 'lead' : 'customer', ...row })
  if (!contact) throw new RequestError(400, 'Who is this about? Choose a contact or add a number')
  return add(contact, row, source)
}

async function importRows(body: Record<string, unknown>) {
  const rows = Array.isArray(body.rows) ? body.rows as Record<string, unknown>[] : []
  if (rows.length === 0) throw new RequestError(400, 'There are no rows to add')
  if (rows.length > MAX_ROWS) throw new RequestError(400, `Add ${MAX_ROWS} rows at most at a time`)
  const errors: string[] = []
  let added = 0
  let joined = 0
  // People first, one at a time per number, so two rows for one person agree on a contact.
  for (const [index, row] of rows.entries()) {
    const name = cleanText(row?.name, 'Name', 120)
    const phone = normalizePhone(row?.phone)
    if (!name || !phone) {
      errors.push(`Row ${Number(row?.row) || index + 1}: ${name ? 'the mobile number is not valid' : 'the name is missing'}`)
      continue
    }
    try {
      const result = await addOne(body.type, { ...row, name, phone, contact_id: undefined }, 'csv')
      if (result.joined) joined += 1
      else added += 1
    } catch (error) {
      if (!(error instanceof RequestError)) throw error
      errors.push(`Row ${Number(row?.row) || index + 1}: ${error.message}`)
    }
  }
  return { added, joined, errors }
}

/** Adds complaints and leads, moves them between stages, and asks customers if they are solved. */
export default signedInPost(async (body) => {
  if (body.action === 'create') return addOne(body.type, body, 'form')
  if (body.action === 'import') return importRows(body)

  if (!isUuid(body.id)) throw new RequestError(400, 'Missing case ID')
  if (body.action === 'check') {
    const { callId, unsure } = await askIfSolved(body.id)
    return { call_id: callId, unsure }
  }

  const found = await readCase(body.id)
  if (!found) throw new RequestError(404, 'This case no longer exists')
  if (body.action === 'move') {
    await moveCase(found, String(body.stage))
    return {}
  }
  if (body.action === 'edit') {
    const title = cleanText(body.title, 'Title', 200)
    if (!title) throw new RequestError(400, 'The title cannot be empty')
    if (!PRIORITIES.includes(body.priority as Priority)) throw new RequestError(400, 'Choose how urgent it is')
    const priority = body.priority as Priority
    check(
      await supabase.from('matters').update({
        title, priority,
        ...(found.type === 'complaint' && priority !== found.priority ? { due_at: solveBy(priority) } : {}),
      }).eq('id', found.id)
    )
    return {}
  }
  throw new RequestError(400, 'Unknown action')
})
