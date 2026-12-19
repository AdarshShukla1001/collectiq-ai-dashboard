import { expect, it } from 'vitest'
import { isLate, loanState, sortComplaints } from '../src/lib/cases'
import { byRow, matchColumns } from '../src/lib/csv'
import type { Loan, Matter } from '../src/types/assistant'

const complaint = (id: string, stage: string, due_at: string) =>
  ({ id, type: 'complaint', stage, due_at, created_at: '2026-12-01T00:00:00Z' }) as Matter

it('matches exact column names first and never uses a column twice', () => {
  const columns = matchColumns(['Late Payment Date', 'Due Date', 'Contact Number', 'Contact'], {
    due_date: ['due_date', 'date'],
    phone: ['phone', 'contact_number', 'contact'],
    name: ['name', 'contact'],
  })
  expect(columns).toEqual({ due_date: 'Due Date', phone: 'Contact Number', name: 'Contact' })
})

it('lists problems in the order of the file', () => {
  expect(byRow(['Row 10: a', 'Row 2: b', 'Only 1000 loans'])).toEqual(['Only 1000 loans', 'Row 2: b', 'Row 10: a'])
})

it('calls a promise broken only after its day has passed', () => {
  const loan = { status: 'promised', promised_date: '2026-12-19' } as Loan
  expect(loanState(loan, '2026-12-19')).toBe('promised')
  expect(loanState(loan, '2026-12-20')).toBe('broken')
  expect(loanState({ ...loan, status: 'paid' }, '2026-12-20')).toBe('paid')
})

it('puts the complaint due soonest first and solved ones last', () => {
  const now = new Date('2026-12-19T12:00:00Z')
  const solved = complaint('solved', 'solved', '2026-12-18T00:00:00Z')
  const late = complaint('late', 'new', '2026-12-19T00:00:00Z')
  const later = complaint('later', 'working', '2026-12-21T00:00:00Z')
  expect(sortComplaints([solved, later, late]).map(({ id }) => id)).toEqual(['late', 'later', 'solved'])
  expect([solved, late, later].map((matter) => isLate(matter, now))).toEqual([false, true, false])
})
