import { defineConfig, loadEnv } from 'vite'
import { gateway } from './server/vercel.ts'
export default defineConfig(({ mode }) => ({
  plugins: [
    {
      name: 'share-supabase',
      configureServer(server) {
        const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/api/')) return next()
          try {
            const data: Buffer[] = []
            for await (const part of req) data.push(part)
            const response = await gateway(
              new Request(new URL(req.url, 'http://' + req.headers.host), {
                method: req.method,
                headers: req.headers as HeadersInit,
                body: data.length ? new Uint8Array(Buffer.concat(data)) : undefined,
              }),
              env,
            )
            res.statusCode = response.status
            response.headers.forEach((v, k) => res.setHeader(k, v))
            res.end(Buffer.from(await response.arrayBuffer()))
          } catch {
            res.statusCode = 500
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ error: 'Ошибка Share' }))
          }
        })
      },
    },
  ],
}))
