import test from 'node:test'
import assert from 'node:assert/strict'
import { createECDH } from 'node:crypto'
import { serve } from '../server/api.ts'
import { localStore } from '../server/local.ts'
import { configurePush } from '../server/push.ts'
import type { PushSubscription } from 'web-push'

await test('authenticated push subscriptions, delivery, mute, errors and logout', async () => {
  const db = localStore()
  const sent: PushSubscription[] = []
  const push = {publicKey: 'key', send: async (s: PushSubscription) => { sent.push(s) }}
  function client() {
    let cookie = ''
    return async (path: string, body?: object, status = 200) => {
      const origin = 'https://share.example'
      const r = await serve(new Request(origin + '/api/' + path, { method: body ? 'POST' : 'GET', headers: {cookie, origin, 'content-type': 'application/json'}, body: body && JSON.stringify(body) }), db, {push, ip: crypto.randomUUID()})
      if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie')!.split(';')[0]
      assert.equal(r.status, status, path)
      return r.json()
    }
  }
  const a = client(), b = client(), c = client()
  const pass = crypto.randomUUID()
  await a('sync'); await b('sync')
  await a('register', {id:'alice', name:'Alice', pass})
  await b('register', {id:'bob', name:'Bob', pass})
  const bob = (await b('sync')).me
  const ec = createECDH('prime256v1'); ec.generateKeys()
  const subscription = {endpoint:'https://fcm.googleapis.com/fcm/send/random-token', keys: {p256dh: ec.getPublicKey().toString('base64url'), auth: Buffer.alloc(16, 5).toString('base64url')}}
  await c('push/subscribe', {subscription}, 401)
  await b('push/subscribe', {subscription: {...subscription, endpoint:'https://127.0.0.1/push'}}, 400)
  await b('push/subscribe', {subscription})
  assert.equal((await b('push/status', {})).active, true)
  const room = 'push-testing-room'
  await a('action',{op:'create', kind:'dm', users:[bob], title:'', room})
  const send = async (id: string) => a('action',{op:'send', room,msg:{id,text:'Private message'}})
  await send('one-msg'); assert.equal(sent.length, 1); assert.equal(sent[0].endpoint, subscription.endpoint)
  await b('prefs', {notify:true, muted:[room]})
  await send('two-msg'); assert.equal(sent.length, 1)
  await b('prefs', {notify:true, muted:[]})
  await b('push/unsubscribe', {})
  assert.equal((await b('push/status', {})).active, false)
  await send('three-msg'); assert.equal(sent.length, 1)
  await b('push/subscribe', {subscription})
  await b('logout', {})
  await send('four-msg'); assert.equal(sent.length, 1)
})
await test('VAPID key stable across deployments and not equal to database key', () => {
  const token = 'ab'.repeat(32)
  const a = configurePush({SHARE_DB_TOKEN: token}, 'https://share.example')
  const b = configurePush({SHARE_DB_TOKEN: token}, 'https://share-preview.example')
  assert.ok(a && b)
  assert.equal(a.publicKey,b.publicKey)
  assert.equal(Buffer.from(a.publicKey,'base64url').length,65)
  assert.notEqual(a.publicKey, token)
})
