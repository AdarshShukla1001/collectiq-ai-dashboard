import { expect, it } from 'vitest'
import { createSampleClient } from '../src/lib/demo'

it('answers like the database when one row is asked for', async () => {
  const client = createSampleClient()
  const found = await client.from('campaigns').select('*').eq('id', 'k-1').single()
  expect(found.error).toBeNull()
  expect(found.data.campaign_name).toBe('December reminders')

  const missing = await client.from('campaigns').select('*').eq('id', 'gone').single()
  expect(missing.data).toBeNull()
  expect(missing.error).not.toBeNull()
})
