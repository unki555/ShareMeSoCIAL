import { defineConfig } from 'vite'
import { localStore } from './server/local.ts'
import { serve } from './server/api.ts'
import { mkdirSync } from 'node:fs'
export default defineConfig({
  plugins: [
    {
      name: 'share-local',
      configureServer(server) {
        mkdirSync('.data', { recursive: true })
        const db = localStore('.data/preview.sqlite')
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/api/')) return next()
          try {
            const chunks: Buffer[] = []
            for await (const p of req) chunks.push(p)
            const base = 'http://' + req.headers.host
            const response = await serve(
              new Request(new URL(req.url, base), {
                method: req.method,
                headers: req.headers as HeadersInit,
                body: chunks.length ? Buffer.concat(chunks).toString() : undefined,
              }),
              db,
            )
            res.statusCode = response.status
            response.headers.forEach((v, k) => res.setHeader(k, v))
            res.end(Buffer.from(await response.arrayBuffer()))
          } catch {
            res.statusCode = 500
            res.end('{}')
          }
        })
      },
    },
  ],
})
