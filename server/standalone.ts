import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import { createHmac } from 'node:crypto'
import { serve } from './api.ts'
import { transport, postgresStore } from './supabase.ts'
const env = process.env
const port = Number(env.PORT || 3000)
const origin = new URL(env.SHARE_ORIGIN || 'http://localhost:' + port).origin
if (!/^https:\/\//.test(origin) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
  throw Error('Для внешнего доступа нужен HTTPS')
if (!env.SHARE_DB_TOKEN) throw Error('Сначала выполните npm run setup')
const rpc = transport(env.SHARE_DB_TOKEN)
const db = postgresStore(rpc)
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
}
const assets = new Map<string, [string, Buffer]>()
for (const name of readdirSync('web', { recursive: true, encoding: 'utf8' })) {
  const mime = types[extname(name)]
  if (mime) assets.set('/' + name.replaceAll('\\', '/'), [mime, readFileSync('web/' + name)])
}
async function ice() {
  const servers: RTCIceServer[] = [{ urls: env.STUN_URL || 'stun:stun.l.google.com:19302' }]
  if (env.TURN_SECRET && env.TURN_URLS) {
    const username = Math.floor(Date.now() / 1000) + 3600 + ':share'
    servers.push({
      username,
      credential: createHmac('sha1', env.TURN_SECRET).update(username).digest('base64'),
      urls: env.TURN_URLS.split(','),
    })
  }
  return servers
}
createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (!req.url || !req.url.startsWith('/') || req.url.startsWith('//')) {
      res.writeHead(400).end()
      return
    }
    const url = new URL(req.url, origin)
    if (url.origin !== origin) {
      res.writeHead(400).end()
      return
    }
    if (!url.pathname.startsWith('/api/')) {
      const asset = assets.get(url.pathname === '/' ? '/index.html' : url.pathname)
      if (!asset || !['GET', 'HEAD'].includes(req.method || '')) {
        res.writeHead(404).end()
        return
      }
      res.setHeader('Content-Type', asset[0])
      res.end(asset[1])
      return
    }
    const chunks: Buffer[] = []
    let size = 0
    for await (const part of req) {
      size += part.length
      if (size > 6300000) {
        res.writeHead(413).end()
        return
      }
      chunks.push(part)
    }
    const headers = new Headers()
    for (const k of ['user-agent', 'origin', 'cookie', 'content-type', 'sec-fetch-site']) {
      const v = req.headers[k]
      if (typeof v === 'string') headers.set(k, v)
    }
    const ip =
      env.TRUST_PROXY === '1' && typeof req.headers['x-real-ip'] === 'string'
        ? req.headers['x-real-ip']
        : req.socket.remoteAddress
    const result = await serve(
      new Request(url, {
        method: req.method,
        headers,
        body: chunks.length ? Buffer.concat(chunks).toString() : undefined,
      }),
      db,
      { storage: 'Supabase', ip, ice },
    )
    res.statusCode = result.status
    result.headers.forEach((v, k) => res.setHeader(k, v))
    res.end(Buffer.from(await result.arrayBuffer()))
  } catch {
    res
      .writeHead(400, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ error: 'Ошибка запроса' }))
  }
}).listen(port, () => console.log('Share · ' + origin))
