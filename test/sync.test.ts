import test from 'node:test'
import assert from 'node:assert/strict'
import { createSyncLoop, syncDelay } from '../src/sync.ts'
import { serve } from '../server/api.ts'
import { localStore } from '../server/local.ts'

test('foreground polling has bounded cadence and exponential failure backoff', () => {
  assert.equal(syncDelay(0, true, 0), 400)
  assert.equal(syncDelay(100, false, 0), 650)
  assert.equal(syncDelay(800, true, 0), 240)
  assert.equal(syncDelay(0, true, 1), 750)
  assert.equal(syncDelay(0, true, 4), 6000)
  assert.equal(syncDelay(0, true, 20), 15000)
})

test('sync coalesces invalidations, has no overlapping requests, suspends hidden or offline, and stops', async () => {
  let visible = true, online = true, calls = 0, stamp = 0
  let next: { fn: () => void; delay: number } | undefined
  let finish: (ok: boolean) => void = () => {}
  const nextDelay = () => next?.delay
  const loop = createSyncLoop({
    visible: () => visible,
    online: () => online,
    now: () => stamp,
    setTimer(fn, delay) {
      next = { fn, delay }
      return 1 as unknown as ReturnType<typeof setTimeout>
    },
    clearTimer() { next = undefined },
    run: () => {
      calls++
      return new Promise<boolean>((resolve) => { finish = resolve })
    },
  })
  const advance = async () => {
    assert.ok(next)
    const { delay, fn } = next
    next = undefined
    stamp += delay
    fn()
    await Promise.resolve()
  }
  loop.wake()
  assert.equal(nextDelay(), 0)
  await advance()
  assert.equal(calls, 1)
  loop.wake()
  loop.wake()
  assert.equal(calls, 1)
  assert.equal(next, undefined)
  finish(true)
  await Promise.resolve()
  assert.equal(nextDelay(), 0)
  await advance()
  assert.equal(calls, 2)
  visible = false
  loop.wake()
  finish(true)
  await Promise.resolve()
  assert.equal(next, undefined)
  visible = true
  loop.wake()
  await advance()
  finish(false)
  await Promise.resolve()
  assert.equal(nextDelay(), 750)
  await advance()
  finish(false)
  await Promise.resolve()
  assert.equal(nextDelay(), 1500)
  online = false
  loop.wake()
  assert.equal(next, undefined)
  online = true
  loop.wake()
  await advance()
  loop.stop()
  finish(true)
  await Promise.resolve()
  assert.equal(next, undefined)
})

test('authenticated incremental sync observes messages, reactions and receipts, not other users’ private rooms', async () => {
  const db = localStore()
  function client() {
    let cookie = ''
    return async (path: string, body?: object) => {
      const result = await serve(new Request('https://share.example/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { origin: 'https://share.example', 'content-type': 'application/json', cookie },
        body: body && JSON.stringify(body),
      }), db)
      const set = result.headers.get('set-cookie')
      if (set) cookie = set.split(';')[0]
      assert.equal(result.status, 200, path + ' ' + await result.clone().text())
      return result.json() as Promise<any>
    }
  }
  const a = client(), b = client(), c = client()
  await Promise.all([a('sync'), b('sync'), c('sync')])
  await a('register', { id: 'alice', name: 'Alice', pass: 'password-a123' })
  await b('register', { id: 'bob', name: 'Bob', pass: 'password-b123' })
  await c('register', { id: 'carol', name: 'Carol', pass: 'password-c123' })
  const bob = (await b('sync')).me
  const room = 'sync-room'
  await a('action', { op: 'create', kind: 'dm', users: [bob], title: '', room })
  const before = await b('sync')
  assert.equal((await b('sync?v=' + before.version)).data, undefined)
  const msg = { id: 'syncmessage', text: 'private' }
  const sent = await a('action', { op: 'send', room, msg })
  const received = await b('sync?v=' + before.version)
  assert.equal(received.data.rooms.find((r: any) => r.id === room).msgs[0].text, 'private')
  await b('action', { op: 'react', room, id: msg.id, value: '🔥' })
  await b('action', { op: 'seen', room, id: msg.id })
  const updated = await a('sync?v=' + sent.version)
  const updatedRoom = updated.data.rooms.find((r: any) => r.id === room)
  assert.deepEqual(updatedRoom.msgs[0].react['🔥'], [bob])
  assert.ok(updatedRoom.seen[bob])
  assert.ok(!(await c('sync')).data.rooms.some((r: any) => r.id === room))
})
