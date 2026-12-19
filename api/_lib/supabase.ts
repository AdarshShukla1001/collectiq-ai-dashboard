import './env.js'
import { createClient } from '@supabase/supabase-js'

/** Server-side client. Bypasses row-level security, so check who is asking first. */
export const supabase = createClient(
  process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
)
