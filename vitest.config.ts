import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts, whose development plugins tests do not need.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: { include: ['tests/**/*.test.ts'] },
})
