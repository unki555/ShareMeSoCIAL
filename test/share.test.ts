import test from 'node:test'
import assert from 'node:assert/strict'
import { serve, hash } from '../server/api.ts'
import { uid } from '../server/rooms.ts'
import { localStore } from '../server/local.ts'
const ownerCode = uid(),
  owner = await hash(ownerCode),
  pass = uid(),
  origin = 'https://share.example'
const db = (globalThis as any).shareTestDB || localStore()
function client() {
  let cookie = ''
  const ip = uid()
  return async function call(path: string, body?: object, status = 200) {
    const req = new Request(origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        origin,
        'content-type': 'application/json',
        cookie,
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/137',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const res = await serve(req, db, { owner, ip })
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie')!.split(';')[0]
    if (path.startsWith('file/') && res.ok) return res.text()
    const data = (await res.json()) as any
    assert.equal(res.status, status, path + ' ' + JSON.stringify(data?.error))
    return data
  }
}
const a = client(),
  b = client(),
  c = client(),
  d = client(),
  e = client()
let alice: string, bob: string
const aliceInfo = { id: 'Alice', pass, name: 'Алиса' }
await test('registration, collisions, device limit, service messages', async () => {
  for (const ask of [a, b, c, d, e]) assert.equal(await ask('sync'), null)
  await a('check', { id: '1Bad!' }, 400)
  await a('register', aliceInfo)
  const s = await a('sync')
  alice = s.me
  assert.match(s.data.rooms[0].msgs[0].text, /Chrome · Windows/)
  assert.equal(s.data.rooms.length, 3)
  await a('register', { ...aliceInfo, id: 'other' }, 400)
  await b('register', { ...aliceInfo, id: '@ALICE' }, 400)
  await b('register', { id: 'bob', name: 'Боб', pass })
  bob = (await b('sync')).me
})
await test('messaging, attachments, receipt, rename, permissions', async () => {
  assert.equal((await a('find', { id: 'bob' })).user.id, bob)
  const room = 'private-thread'
  await a('action', { op: 'create', kind: 'dm', users: [bob], title: '', room })
  const msg = {
    text: 'Привет!',
    id: 'message1',
    file: { kind: 'file', url: 'data:application/octet-stream;base64,SGVsbG8=', name: 'a.txt', size: 5 },
  }
  await a('action', { op: 'send', room, msg })
  const read = await b('sync'),
    dm = read.data.rooms.find((r: any) => r.id === room)
  assert.equal(dm.msgs[0].text, msg.text)
  const file = dm.msgs[0].file.url.slice(5)
  assert.equal(await b(file), 'Hello')
  await b('action', { op: 'edit', room, id: msg.id, value: 'no' }, 400)
  await b('action', { op: 'seen', id: msg.id, room })
  await b('action', { op: 'react', value: '🔥', id: msg.id, room })
  await a('action', { op: 'profile', name: 'Al', handle: 'bob' }, 400)
  await a('action', { op: 'profile', name: 'Al', handle: 'alias' })
  assert.equal((await a('check', { id: 'alice' })).type, 'free')
  assert.equal((await b('find', { id: 'alias' })).user.id, alice)
  const after = (await a('sync')).data.rooms.find((r: any) => r.id === room)
  assert.ok(after.seen[bob])
  assert.deepEqual(after.msgs[0].react['🔥'], [bob])
  await c('register', { id: 'alice', pass, name: 'Ева' })
  await c(file, undefined, 400)
  await c('action', { op: 'send', room, msg }, 400)
  assert.ok(!(await c('sync')).data.rooms.some((r: any) => r.id === room))
})
await test('stories and calls', async () => {
  const story = (await a('story', { mode: 'post', caption: 'Моя история' })).data.stories[0]
  await c('story', { mode: 'view', id: story.id, by: alice }, 400)
  await b('story', { mode: 'view', id: story.id, by: alice })
  await b('story', { mode: 'like', id: story.id, by: alice })
  assert.deepEqual((await a('sync')).data.stories[0].likes, [bob])
  assert.deepEqual((await b('sync')).data.stories[0].views, [])
  for (const video of [false, true]) {
    for (const [from, to, id, kind] of [
      [a, b, bob, 'offer'],
      [b, a, alice, 'answer'],
      [a, b, bob, 'end'],
    ] as const) {
      await from('signal', { to: id, kind, id: 'callid', video, sdp: { type: kind, sdp: 'v=0' } })
      assert.equal((await to('signals', {})).signals[0].kind, kind)
      assert.equal((await to('signals', {})).signals.length, 0)
    }
  }
  assert.equal((await b('sync')).data.calls.length, 2)
})
await test('reserved owner, channel ownership, badges and namespace', async () => {
  const details = { id: 'crown', name: 'Owner', pass }
  await d('register', details, 400)
  await d('register', { ...details, code: ownerCode })
  await a('admin', { mode: 'claim' }, 400)
  await b('action', { op: 'send', room: 'share-news', msg: { id: 'abcd1234', text: 'Hi' } }, 400)
  const s = await d('admin', { mode: 'claim' })
  assert.equal(s.data.rooms.find((r: any) => r.id === 'share-news').owner, s.me)
  await d('action', { op: 'send', room: 'share-news', msg: { id: 'abcd1234', text: 'Hi' } })
  await d('admin', { mode: 'badge', handle: 'alias', verified: true })
  assert.equal((await b('find', { id: 'alias' })).user.verified, true)
  const group = { op: 'create', room: 'group-id', title: 'Club', kind: 'group', users: [], handle: 'bob' }
  await a('action', group, 400)
  await a('action', { ...group, handle: 'club' })
  await b('join', { handle: 'club' })
  await a('action', { op: 'room', room: 'group-id', title: 'Group', handle: 'othergroup', about: '' })
  assert.equal((await b('find', { id: 'othergroup' })).room.id, 'group-id')
  await b('action', { ...group, room: 'other-club', kind: 'channel', handle: 'othergroup' }, 400)
})
await test('password, sessions, logout, QR and revocation', async () => {
  await e('login', { id: 'alias', pass: 'bad-pass' }, 400)
  await e('login', { id: 'alias', pass })
  const sessions = (await a('devices')).devices
  assert.equal(sessions.length, 2)
  await a('revoke', { id: sessions.find((s: any) => !s.current).id })
  assert.equal(await e('sync'), null)
  const pair = await e('pair/start', {})
  await a('pair/approve', { id: pair.id })
  await e('pair/poll', pair)
  assert.equal((await e('sync')).me, alice)
  await e('pair/poll', pair, 400)
  await a('password', { old: pass, next: pass + 'x' })
  assert.equal(await e('sync'), null)
  await a('logout', {})
  assert.equal((await a('check', { id: 'newuser' })).limited, true)
  await a('login', { id: 'alias', pass: pass + 'x' })
  assert.equal((await a('sync')).me, alice)
})

await test('archive settings, round video, owner-only moderation and unsafe attachments', async () => {
  await a('prefs', { archived: ['private-thread','private-thread','bad/path'], size:16 })
  assert.deepEqual((await a('sync')).data.preferences.archived, ['private-thread'])
  assert.notDeepEqual((await b('sync')).data.preferences?.archived, ['private-thread'])
  const video = { kind:'video', round:true, url:'data:video/webm;base64,GGVm', name:'circle.webm', size:3, seconds:2 }
  await a('action',{op:'send',room:'private-thread',msg:{id:'roundtest',text:'',file:video}})
  const sent=(await b('sync')).data.rooms.find((r:any)=>r.id==='private-thread').msgs.find((m:any)=>m.id==='roundtest')
  assert.equal(sent.file.round,true)
  await a('action',{op:'send',room:'private-thread',msg:{id:'unsafevideo',text:'',file:{...video,url:'data:text/html;base64,GGVm'}}},400)
  await a('admin',{mode:'overview'},400)
  await a('admin',{mode:'suspend',handle:'bob',suspended:true},400)
  const overview=await d('admin',{mode:'overview',page:0})
  assert.ok(overview.users.some((u:any)=>u.handle==='bob'))
  assert.ok(overview.users.every((u:any)=>!('password' in u)&&!('key' in u)))
  await d('admin',{mode:'suspend',handle:'crown',suspended:true},400)
  await d('admin',{mode:'suspend',handle:'bob',suspended:true})
  assert.equal(await b('sync'),null)
  await b('login',{id:'bob',pass},400)
  await d('admin',{mode:'suspend',handle:'bob',suspended:false})
  await b('login',{id:'bob',pass})
  assert.equal((await b('sync')).me,bob)
})
await test('custom chat folders persist per account, validate IDs and do not move messages', async () => {
  const valid = {id:'folder-friends',title:'Друзья',rooms:['private-thread','private-thread','bad/path']}
  await a('prefs',{size:16,folders:[valid,{...valid,title:'Duplicate'}, {id:'bad/path',title:'Bad',rooms:[]}, {id:'all',title:'Reserved',rooms:[]}, {id:'folder2',title:' Каналы ',rooms:['share-news']}]})
  const snap=await a('sync')
  assert.deepEqual(snap.data.preferences.folders,[{id:'folder-friends',title:'Друзья',rooms:['private-thread']},{id:'folder2',title:'Каналы',rooms:['share-news']}])
  assert.notDeepEqual((await b('sync')).data.preferences?.folders,snap.data.preferences.folders)
  assert.ok(snap.data.rooms.some((r:any)=>r.id==='private-thread'))
  await a('prefs',{size:16,folders:[]})
  const restored=await a('sync')
  assert.deepEqual(restored.data.preferences.folders,[])
  assert.ok(restored.data.rooms.some((r:any)=>r.id==='private-thread'&&r.msgs.length))
})
