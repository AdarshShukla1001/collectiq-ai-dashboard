import type { VercelRequest, VercelResponse } from '@vercel/node'
import { RequestError } from './assistant.js'
import { isSignedIn } from './auth.js'
import { supabase } from './supabase.js'

/** Wraps a POST endpoint for signed-in users and turns thrown errors into JSON replies. */
export function signedInPost(
  run: (body: Record<string, unknown>) => Promise<Record<string, unknown>>
) {
  return async (req: VercelRequest, res: VercelResponse) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    if (!(await isSignedIn(req.headers, supabase))) {
      return res.status(401).json({ error: 'Please sign in first' })
    }
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {}
      return res.status(200).json({ success: true, ...(await run(body)) })
    } catch (error) {
      if (error instanceof RequestError) return res.status(error.status).json({ error: error.message })
      console.error('Request failed:', error)
      return res.status(500).json({ error: 'Something went wrong. Please try again' })
    }
  }
}
