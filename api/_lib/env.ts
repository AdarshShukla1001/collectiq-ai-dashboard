import fs from 'node:fs'
import path from 'node:path'

// Vercel provides the environment itself; locally it comes from .env.local.
if (!process.env.SUPABASE_URL) {
  for (const name of ['.env.local', '.env', 'app/.env.local', 'app/.env']) {
    const file = path.join(process.cwd(), name)
    if (fs.existsSync(file)) process.loadEnvFile(file)
    if (process.env.SUPABASE_URL) break
  }
}
