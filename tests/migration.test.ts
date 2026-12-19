import fs from 'node:fs'
import { expect, it } from 'vitest'
import { openDatabase } from './database'

it('brings in borrowers uploaded before loans existed', async () => {
  const db = await openDatabase('20261219150000')
  await db.exec(`
    insert into contacts (name, phone, relationship) values ('Saved Name', '+919876543210', 'vendor');
    insert into calls (borrower_name, phone_number, loan_account, overdue_amount, due_date, call_status, call_outcome, ptp_date, ptp_amount, created_at) values
      ('Old', '9876543210', 'L1', 100, '2026-11-01', 'completed', 'disputed', null, null, '2026-12-01'),
      ('New', '09876543210', 'L1 ', 250, '2026-11-01', 'completed', 'ptp_confirmed', '2026-12-24', 250, '2026-12-10'),
      ('Stuck', '98765 43211', 'L2', 100, '2026-11-01', 'initiated', null, null, null, '2026-12-01'),
      ('Stuck', '98765 43211', 'L2', 100, '2026-11-01', 'initiated', null, null, null, '2026-12-02'),
      ('Landline', '0221234', 'L3', 100, '2026-11-01', 'queued', null, null, null, '2026-12-01'),
      ('Blank', '9876543212', ' ', 100, '2026-11-01', 'queued', null, null, null, '2026-12-01');
    insert into matters (title) values ('Earlier matter');`)
  await db.exec(`begin; ${fs.readFileSync('supabase/migrations/20261219150000_add_crm.sql', 'utf8')} commit;`)
  const rows = async (sql: string) => (await db.query(sql)).rows

  expect(await rows(`select l.loan_account, l.borrower_name, l.status, l.overdue_amount::int as amount, c.name
    from loans l left join contacts c on c.id = l.contact_id order by 1`)).toEqual([
    { loan_account: 'L1', borrower_name: 'New', status: 'promised', amount: 250, name: 'Saved Name' },
    { loan_account: 'L2', borrower_name: 'Stuck', status: 'due', amount: 100, name: 'Stuck' },
    { loan_account: 'L3', borrower_name: 'Landline', status: 'due', amount: 100, name: null },
  ])
  expect(await rows('select count(*)::int as n from calls where loan_id is not null')).toEqual([{ n: 5 }])
  expect(await rows('select type, stage from matters')).toEqual([{ type: 'general', stage: 'open' }])
}, 60_000)

it('keeps old disputes, and gives each a complaint that can be solved', async () => {
  const db = await openDatabase('20261219150000')
  await db.exec(`
    insert into calls (borrower_name, phone_number, loan_account, overdue_amount, due_date, call_status, call_outcome, ptp_date, ptp_amount, summary, created_at) values
      ('Asha', '9876543210', 'L1', 100, '2026-11-01', 'completed', 'disputed', null, null, 'Already paid', '2026-12-01'),
      ('Asha', '9876543210', 'L1', 100, '2026-11-01', 'queued', null, null, null, null, '2026-12-10'),
      ('Ravi', '9876543211', 'L2', 100, '2026-11-01', 'completed', 'ptp_confirmed', '2026-12-24', 100, null, '2026-12-01'),
      ('Ravi', '9876543211', 'L2', 100, '2026-11-01', 'no_answer', 'no_answer', null, null, null, '2026-12-05'),
      ('Uma', '9876543212', 'L3', 100, '2026-11-01', 'queued', null, null, null, null, '2026-12-01');`)
  for (const name of ['20261219150000_add_crm', '20261219160000_reopen_old_disputes']) {
    await db.exec(`begin; ${fs.readFileSync(`supabase/migrations/${name}.sql`, 'utf8')} commit;`)
  }
  const rows = async (sql: string) => (await db.query(sql)).rows
  expect(await rows('select loan_account, status, promised_date::text as day from loans order by 1')).toEqual([
    { loan_account: 'L1', status: 'disputed', day: null },
    { loan_account: 'L2', status: 'promised', day: '2026-12-24' },
    { loan_account: 'L3', status: 'due', day: null },
  ])
  expect(await rows(`select m.title, m.stage, m.details->>'wants' as wants, i.kind, i.status from matters m join items i on i.matter_id = m.id`)).toEqual([
    { title: 'Asha disputes loan L1', stage: 'new', wants: 'Already paid', kind: 'task', status: 'open' },
  ])
}, 60_000)
