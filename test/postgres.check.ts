import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transport, postgresStore } from '../server/supabase.ts'
import { localD1 } from '../server/local.ts'
import { connect } from '../server/transition.ts'
import { siteStore } from '../server/db.ts'
import { serve } from '../server/api.ts'
const pg = new PGlite()
const secret = randomBytes(32).toString('hex')
const sql = fs.readFileSync('supabase/Share-Supabase.sql', 'utf8')
await pg.exec('create role anon;create role authenticated;')
await pg.exec(sql)
await pg.exec(sql)
await pg.query(
  "insert into share_data.servers(server_id,fingerprint) values ('test', encode(sha256(convert_to($1,'UTF8')),'hex'))",
  [secret],
)
await pg.exec('set role anon')
const rpc = transport(secret, async (url, options) => {
  assert.ok(String(url).endsWith('/rest/v1/rpc/share_db_v1'))
  assert.match(new Headers(options?.headers).get('apikey') || '', /^sb_publishable_/)
  const { p_request, p_token } = JSON.parse(String(options?.body))
  const { rows } = await pg.query<{ result: unknown }>('select public.share_db_v1($1,$2::jsonb) as result', [
    p_token,
    JSON.stringify(p_request),
  ])
  return Response.json(rows[0].result)
})
await test('Server token is required and direct table access is blocked', async () => {
  for (const role of ['anon', 'authenticated']) {
    await pg.exec('set role ' + role)
    await assert.rejects(pg.query('SELECT * FROM share_data.messages'), { code: '42501' })
    await assert.rejects(pg.query('SELECT public.share_db_v1(repeat(\'0\',64),\'{"mode":"status"}\')'), {
      code: '42501',
    })
  }
  await pg.exec('set role anon')
  assert.equal((await rpc({ mode: 'status' })).ready, false)
})
const d1 = localD1()
const old = siteStore(d1)
let c = ''
let activeStore = old
async function api(path: string, body?: object) {
  const res = await serve(
    new Request('https://share.local/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie: c, origin: 'https://share.local', 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }),
    activeStore,
    { identity: 'test' },
  )
  assert.equal(res.status, 200)
  if (res.headers.get('set-cookie')) c = res.headers.get('set-cookie')!.split(';')[0]
  return (await res.json()) as any
}
await test('Existing account, messages and session survive an interrupted D1 transfer', async () => {
  assert.equal((await connect(d1, async () => ({ pending: true }))).name, 'D1')
  await api('sync')
  await api('register', { id: 'already_here', pass: randomBytes(16).toString('hex'), name: 'First' })
  const saved = await api('sync')
  const id = 'saved-' + saved.me
  await api('action', { op: 'send', room: id, msg: { id: 'saved-item', text: 'Исходное сообщение' } })
  let seeded = false
  await assert.rejects(
    connect(d1, async (q) => {
      if (q.mode === 'seed' && seeded) throw Error('interrupted')
      if (q.mode === 'seed') seeded = true
      return rpc(q)
    }),
    /interrupted/,
  )
  await assert.rejects(old.run(async (tx) => tx.put('user-overwrite', {})))
  const store = await connect(d1, rpc)
  assert.equal(store.name, 'Supabase')
  activeStore = store.store
  const after = await api('sync')
  assert.equal(after.me, saved.me)
  assert.equal(after.data.rooms.find((r: any) => r.id === id).msgs[0].text, 'Исходное сообщение')
  assert.equal(
    (
      await connect(d1, async () => {
        throw Error('offline')
      })
    ).name,
    'Supabase',
  )
})
const database = postgresStore(rpc)
await test('Stale concurrent writes do not replace newer messages', async () => {
  await Promise.all(
    [1, 2, 3].map(() =>
      database.run(async (tx) => {
        const v = await tx.get('revision')
        tx.put('revision', (v || 0) + 1)
      }),
    ),
  )
  assert.equal(await database.run((tx) => tx.get('revision')), 5)
})
;(globalThis as any).shareTestDB = database
await test('Parallel sends persist both chat messages',async () => {
  const saved = await api('sync')
  const room = 'saved-' + saved.me
  await Promise.all(['parallel_one','parallel_two'].map(id=>api('action',{op:'send',room,msg:{id,text:id}})))
  const msgs=(await api('sync')).data.rooms.find((r:any)=>r.id===room).msgs
  assert.ok(msgs.some((v:any)=>v.id==='parallel_one') && msgs.some((v:any)=>v.id==='parallel_two'))
})
await import('./share.test.ts')
await test('Message rows, participants and story views in PostgreSQL', async () => {
  await pg.exec('reset role')
  for (const name of ['profiles', 'messages', 'chat_members', 'story_views', 'call_history']) {
    const count = (await pg.query<{ n: string }>('select count(*) as n from share_data.' + name)).rows[0].n
    assert.ok(Number(count) > 0, name)
  }
})
await pg.close()
