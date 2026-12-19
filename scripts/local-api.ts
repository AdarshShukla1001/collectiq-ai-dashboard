import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

/** Serves the Vercel functions in api/ from the Vite dev server, so `npm run dev` is enough. */
export function localApi(): Plugin {
  return {
    name: 'local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const route = url.pathname.match(/^\/api\/([a-z][a-z-]*(?:\/[a-z][a-z-]*)*)$/)?.[1]
        const file = route && path.join(server.config.root, 'api', `${route}.ts`)
        if (!file || !fs.existsSync(file)) return next()

        let raw = ''
        for await (const chunk of req) raw += chunk
        let body: unknown
        try {
          body = raw ? JSON.parse(raw) : undefined
        } catch {
          res.statusCode = 400
          return res.end('Invalid JSON')
        }

        const request = Object.assign(req, { body, query: Object.fromEntries(url.searchParams) })
        const response = Object.assign(res, {
          status(code: number) {
            res.statusCode = code
            return response
          },
          json(value: unknown) {
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify(value))
            return response
          },
        })
        try {
          const { default: handler } = await server.ssrLoadModule(`/api/${route}.ts`)
          await handler(request, response)
        } catch (error) {
          console.error(error)
          if (!res.writableEnded) response.status(500).json({ error: 'The endpoint crashed' })
        }
      })
    },
  }
}
