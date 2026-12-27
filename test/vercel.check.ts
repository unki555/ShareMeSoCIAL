import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import { createECDH, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gateway } from '../server/vercel.ts'

const pg = new PGlite()
const secret = randomBytes(32).toString('hex')
const env = { SHARE_DB_TOKEN: secret }
const origin = 'https://share.example'
await pg.exec('create role anon;create role authenticated;')
await pg.exec(fs.readFileSync('supabase/Share-Supabase.sql', 'utf8'))
let requests = 0
const rpc: typeof fetch = async (url, init) => {
  requests++
  assert.equal(String(url), 'https://izspwwrtuxdknvyxubwn.supabase.co/rest/v1/rpc/share_db_v1')
  assert.match(new Headers(init?.headers).get('apikey')!, /^sb_publishable_/)
  const { p_request, p_token } = JSON.parse(String(init?.body))
  try {
    const { rows } = await pg.query<{ result: unknown }>(
      'select public.share_db_v1($1,$2::jsonb) as result',
      [p_token, JSON.stringify(p_request)],
    )
    return Response.json(rows[0].result)
  } catch (e: any) {
    if (e.code === '42501') return Response.json({ code: e.code }, { status: 403 })
    throw e
  }
}
function client(ip: string) {
  let cookie = ''
  return async function call(path: string, data?: object, viaRewrite = true) {
    const headers = new Headers({ cookie, origin, 'x-vercel-forwarded-for': ip })
    const link = viaRewrite ? '/api/gateway?share_route=' + encodeURIComponent(path) : '/api/' + path
    if (data && !(data instanceof FormData)) headers.set('content-type', 'application/json')
    const req = new Request(origin + link, {
      method: data ? 'POST' : 'GET',
      headers,
      body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    })
    const out = await gateway(req, env, rpc)
    const sc = out.headers.get('set-cookie')
    if (sc) {
      assert.ok(sc.includes('HttpOnly') && sc.includes('Secure'))
      cookie = sc.split(';')[0]
    }
    assert.equal(out.status, 200, path)
    if (path.startsWith('file/')) return out.arrayBuffer()
    return out.json() as Promise<any>
  }
}
const a = client('192.0.2.1'),
  b = client('192.0.2.2')
const health = () => new Request(origin + '/api/health')
await test('Health distinguishes missing key, missing schema, rejected server, unready and ready', async () => {
  const expect = async (r: Response, code: string) => {
    assert.equal(r.status, 503)
    const raw = await r.text()
    assert.equal(JSON.parse(raw).code, code)
    assert.ok(!raw.includes(secret))
  }
  await expect(await gateway(health(), {}, rpc), 'TOKEN_MISSING')
  await expect(
    await gateway(health(), env, async () => Response.json({ code: 'PGRST202' }, { status: 404 })),
    'SCHEMA_MISSING',
  )
  await expect(await gateway(health(), env, rpc), 'SERVER_DENIED')
  await pg.query(
    "insert into share_data.servers(server_id,fingerprint) values ('test', encode(sha256(convert_to($1,'UTF8')),'hex'))",
    [secret],
  )
  await pg.exec('set role anon')
  await expect(await gateway(health(), env, rpc), 'NOT_READY')
  await pg.query('select public.share_db_v1($1,\'{"mode":"activate"}\')', [secret])
  assert.deepEqual(await a('health'), { ok: true, database: 'Supabase', ready: true })
})
let one: string, two: string
const room = 'vercel_direct'
await test('Direct and rewritten routes both contact Supabase, set cookies and register accounts', async () => {
  const before = requests
  assert.equal(await a('sync', undefined, false), null)
  assert.equal(await b('sync'), null)
  assert.equal(requests - before, 2)
  await a('register', { id: 'firstuser', pass: randomBytes(16).toString('hex'), name: 'Первый' })
  await b('register', { id: 'seconduser', pass: randomBytes(16).toString('hex'), name: 'Второй' })
  one = (await a('sync')).me
  two = (await b('sync')).me
  assert.notEqual(one, two)
  assert.equal((await a('find', { id: 'seconduser' })).user.id, two)
})
await test('Share messages persist between accounts and old sessions refresh', async () => {
  await a('action', { op: 'create', kind: 'dm', users: [two], title: '', room })
  await a('action', { op: 'send', room, msg: { text: 'С Vercel', id: 'msgvercel' } })
  const state = await b('sync')
  assert.equal(state.data.rooms.find((r: any) => r.id === room).msgs[0].text, 'С Vercel')
  const sync = await b('sync?v=' + state.version, undefined, false)
  assert.equal(sync.me, two)
  assert.equal(sync.data, undefined)
})
await test('4 MiB binary attachment fits into Vercel upload and downloads with permissions', async () => {
  const form = new FormData()
  const file = Buffer.alloc(4194304, 87)
  form.set('attachment', new Blob([file], { type: 'application/octet-stream' }), 'binary.bin')
  form.set(
    'command',
    JSON.stringify({
      op: 'send',
      room,
      msg: {
        text: '',
        id: 'largevercel',
        file: { kind: 'file', url: '', name: 'binary.bin', size: file.length },
      },
    }),
  )
  assert.ok((await new Response(form).arrayBuffer()).byteLength < 4500000)
  await a('action', form)
  const msg = (await b('sync')).data.rooms.find((r: any) => r.id === room).msgs.at(-1)
  assert.ok(Buffer.from(await b(msg.file.url.slice(5))).equals(file))
})
await test('Cross-site API writes blocked', async () => {
  const req = new Request(origin + '/api/login', {
    method: 'POST',
    headers: { origin: 'https://other.invalid', 'content-type': 'application/json' },
    body: '{}',
  })
  assert.equal((await gateway(req, env, rpc)).status, 403)
})
await test('Push subscription storage works through the Vercel gateway and private Supabase partition',async()=>{
  const keys=createECDH('prime256v1');keys.generateKeys()
  const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test-only-not-sent',keys:{p256dh:keys.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}}
  const status=await b('push/status',{})
  assert.equal(typeof status.publicKey,'string')
  assert.equal(status.active,false)
  await b('push/subscribe',{subscription})
  assert.equal((await b('push/status',{})).active,true)
  assert.equal((await a('push/status',{})).active,false)
  await b('push/unsubscribe',{})
  assert.equal((await b('push/status',{})).active,false)
  await assert.rejects(pg.query('select * from share_data.push_subscriptions'),{code:'42501'})
})
await pg.close()
