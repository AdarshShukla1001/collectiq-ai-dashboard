import { describe, expect, it } from 'vitest'
import { dayKey, formatDay, formatDayTime } from '@/lib/dates'
import { paymentTotals, summarise, viewDay } from '@/lib/today'
import type { AssistantCall, CollectionsPromise, Item } from '@/types/assistant'

const TODAY = '2026-12-19'
const at = (day: string, time = '10:00') => `${day}T${time}:00+05:30`
const call = (over: Partial<AssistantCall>) =>
  ({ id: 'a', status: 'completed', started_at: at(TODAY), created_at: at(TODAY), caller_type: null, urgency: null, ...over }) as AssistantCall
const item = (over: Partial<Item>) =>
  ({ id: 'i', kind: 'task', status: 'open', call_id: null, direction: null, amount: null, due_at: null, created_at: at(TODAY), updated_at: at(TODAY), ...over }) as Item
const promise = (over: Partial<CollectionsPromise>) =>
  ({ id: 'p', borrower_name: 'A', ptp_amount: 1000, ptp_date: '2026-12-20', started_at: at(TODAY), ...over }) as CollectionsPromise
const say = (data: Parameters<typeof viewDay>[0], day = TODAY) =>
  summarise(viewDay(data, day, TODAY), TODAY).map((part) => part.text).join(' ')

describe('days', () => {
  it('uses the day in India', () => {
    expect(dayKey('2026-12-18T19:00:00Z')).toBe('2026-12-19')
    expect(formatDay('2026-12-21', TODAY)).toBe('Monday')
    expect(formatDay('2026-12-26', TODAY)).toBe('26 Dec')
    expect(formatDayTime(at('2026-12-20', '00:00'), TODAY)).toBe('tomorrow')
    expect(formatDayTime(at('2026-12-21', '16:00'), TODAY)).toMatch(/^Monday, 4:00/)
  })
})

describe('the summary', () => {
  const data = {
    calls: [
      call({ id: '1', urgency: 'can_wait' }), call({ id: '2', urgency: 'urgent' }), call({ id: '3', caller_type: 'sales_spam' }),
      call({ id: '4', status: 'no_answer' }), call({ id: '5', started_at: at('2026-12-18') }),
    ],
    items: [
      item({ id: 'later', call_id: '1' }), item({ id: 'now', call_id: '2' }),
      item({ id: 'in', kind: 'payment', direction: 'collect', amount: 44000, due_at: at('2026-12-21', '23:59') }),
      item({ id: 'out', kind: 'payment', direction: 'pay', amount: 500 }),
      item({ id: 'paid', kind: 'payment', direction: 'collect', amount: 9999, status: 'done' }),
      item({ id: 'd1', kind: 'draft' }), item({ id: 'd2', kind: 'draft', status: 'done' }),
      item({ id: 'gone', status: 'dismissed' }),
      item({ id: 'old', kind: 'task', status: 'done', created_at: at('2026-12-18'), updated_at: at('2026-12-18') }),
    ],
    promises: [promise({}), promise({ id: 'ancient', ptp_date: '2026-11-01' })],
  }

  it('counts exactly what the screen shows', () => {
    const view = viewDay(data, TODAY, TODAY)
    expect(view.needsYou.map(({ id }) => id)).toEqual(['now', 'later'])
    expect(paymentTotals(view)).toEqual({ collect: 45000, pay: 500 })
    expect(view.agenda).toEqual([])
    expect(say(data)).toBe('3 calls handled. ₹45,000 promised by Monday. 1 draft ready. 1 spam call ended for you. 2 things need you.')
  })

  it('shows an earlier day by itself', () => {
    expect(viewDay(data, '2026-12-18', TODAY).agenda.map(({ id }) => id)).toEqual(['old'])
    expect(say(data, '2026-12-18')).toBe('1 call handled.')
  })

  it('does not promise a date it does not know', () => {
    const payment = item({ kind: 'payment', direction: 'collect', amount: 10 })
    expect(say({ calls: [], items: [payment], promises: [] })).toBe('No calls handled yet today. ₹10 promised.')
  })
})
