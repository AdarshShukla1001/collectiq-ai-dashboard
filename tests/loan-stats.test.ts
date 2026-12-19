import { expect, it } from 'vitest'
import { loanStats, type CallRow } from '../src/lib/loan-stats'

const call = (call_status: string, call_outcome: string | null = null, over: Partial<CallRow> = {}): CallRow =>
  ({ campaign_id: 'a', call_status, call_outcome, ptp_amount: null, started_at: '2026-12-19T05:00:00Z', ...over })

it('counts only people who were really called', () => {
  const stats = loanStats([
    call('completed', 'ptp_confirmed', { ptp_amount: 500 }),
    call('completed', null, { campaign_id: 'b', started_at: '2026-12-18T19:00:00Z' }),
    call('no_answer', 'no_answer'),
    call('initiated'),
    call('queued', 'no_answer'),
    call('skipped', null, { started_at: null }),
  ], new Date('2026-12-19T12:00:00Z'))

  expect(stats).toMatchObject({
    totalCalls: 4, completedCalls: 2, inProgressCalls: 1, ptpCount: 1, ptpAmount: 500, connectRate: 67, ptpRate: 50,
    // 7 PM in London on the 18th is already the 19th in India.
    callsToday: 4, completedToday: 2,
  })
  expect(stats.outcomes.map(({ name, value }) => [name, value])).toEqual([['PTP Confirmed', 1], ['No Answer', 1], ['Unclear', 1]])
  expect(stats.byHour.find(({ hour }) => hour === '10 AM')?.count).toBe(3)
  expect(stats.byCampaign.get('a')).toEqual({ completed: 1, ptpRate: 100 })
})
