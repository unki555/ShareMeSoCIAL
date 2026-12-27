import { configurePush } from './push.ts'
import { createHmac } from 'node:crypto'
import { serve } from './api.ts'
import { postgresStore, transport } from './supabase.ts'
import type { DBRequest } from './supabase.ts'

type Env = Record<string, string | undefined>
const messages = {
  TOKEN_MISSING: 'В настройках Vercel отсутствует ключ сервера SHARE_DB_TOKEN.',
  SERVER_DENIED: 'Supabase не разрешила доступ этому серверу. Проверьте регистрацию сервера Share.',
  PUBLIC_KEY: 'Supabase отклонила публичный ключ проекта.',
  SCHEMA_MISSING: 'В базе не найдена функция Share. Проверьте установку SQL.',
  NOT_READY: 'Перенос данных в Supabase не завершён. Откройте исходный Share.',
  NETWORK: 'Сервер Share не получил ответ от Supabase. Повторите попытку.',
  DATABASE: 'Supabase не выполнила запрос. Повторите попытку.',
}
function failure(code: keyof typeof messages) {
  return Response.json(
    { ok: false, database: 'Supabase', code, error: messages[code] },
    { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
  )
}
function errorCode(e: unknown): keyof typeof messages {
  const err = e instanceof Error ? e.message : ''
  if (err === 'SUPABASE_DENIED') return 'SERVER_DENIED'
  if (err === 'SUPABASE_KEY') return 'PUBLIC_KEY'
  if (err === 'SUPABASE_SCHEMA') return 'SCHEMA_MISSING'
  if (e instanceof TypeError || (e instanceof Error && ['AbortError', 'TimeoutError'].includes(e.name)))
    return 'NETWORK'
  return 'DATABASE'
}
async function ice(env: Env) {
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
async function normalize(req: Request, url: URL) {
  const headers = new Headers(req.headers)
  const method = req.method
  if (method !== 'POST') return new Request(url, { method, headers })
  if (headers.get('origin') !== url.origin || headers.get('sec-fetch-site') === 'cross-site') return null
  const length = Number(headers.get('content-length') || 0)
  if (!Number.isFinite(length) || length < 0 || length > 6000000) return null
  let body: BodyInit
  if (url.pathname === '/api/action' && headers.get('content-type')?.startsWith('multipart/form-data;')) {
    const form = await req.formData()
    const file = form.get('attachment'),
      command = form.get('command')
    if (
      !(file instanceof Blob) ||
      file.size > 4194304 ||
      !file.size ||
      typeof command !== 'string' ||
      command.length > 48000
    )
      return null
    const action = JSON.parse(command)
    if (action.op !== 'send' || !action.msg?.file || action.msg.file.size !== file.size) return null
    action.msg.file.url =
      'data:' + file.type + ';base64,' + Buffer.from(await file.arrayBuffer()).toString('base64')
    headers.set('content-type', 'application/json')
    body = JSON.stringify(action)
  } else {
    const raw = await req.arrayBuffer()
    if (raw.byteLength > 6000000) return null
    body = raw
  }
  headers.delete('content-length')
  return new Request(url, { method, headers, body })
}
export async function gateway(req: Request, env: Env = process.env, send: typeof fetch = fetch, defer?: (task: Promise<void>) => void) {
  const url = new URL(req.url)
  const routed =
    url.pathname === '/api/gateway' || url.pathname === '/api/gateway.js' || url.pathname === '/api/gateway/'
  const path = routed ? url.searchParams.get('share_route') || '' : url.pathname.replace(/^\/api\//, '')
  if (!url.pathname.startsWith('/api/') || !/^[a-z][a-z0-9_-]*(?:\/[a-z0-9_-]+)?$/.test(path))
    return Response.json({ error: 'Маршрут не найден' }, { status: 404 })
  url.pathname = '/api/' + path
  url.searchParams.delete('share_route')
  if (!['GET', 'POST'].includes(req.method))
    return Response.json({ error: 'Неверный метод' }, { status: 405 })
  const token = env.SHARE_DB_TOKEN?.trim() || ''
  if (!/^[a-f0-9]{64}$/.test(token)) return failure('TOKEN_MISSING')
  const call = transport(token, send)
  let fault: keyof typeof messages | undefined
  const rpc = async (q: DBRequest) => {
    try {
      return await call(q)
    } catch (e) {
      fault = errorCode(e)
      throw e
    }
  }
  if (path === 'health' || (path === 'sync' && !url.searchParams.has('v'))) {
    try {
      const meta = await rpc({ mode: 'status' })
      if (meta.pending) return failure('SCHEMA_MISSING')
      if (meta.ready !== true) return failure('NOT_READY')
      if (path === 'health')
        return Response.json(
          { ok: true, database: 'Supabase', ready: true },
          { headers: { 'cache-control': 'no-store' } },
        )
    } catch (e) {
      return failure(errorCode(e))
    }
  }
  const normalized = await normalize(req, url).catch(() => null)
  if (!normalized) return Response.json({ error: 'Некорректный запрос или источник' }, { status: 403 })
  const ip = (req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-real-ip') || 'local')
    .split(',')[0]
    .trim()
  const response = await serve(normalized, postgresStore(rpc), {
    ip,
    storage: 'Supabase',
    ice: () => ice(env),
    push: configurePush(env, url.origin),
    defer,
  })
  if (fault) return failure(fault)
  return response
}
export default {
  fetch(request: Request, defer?: (task: Promise<void>) => void) {
    return gateway(request, process.env, fetch, defer)
  },
}
