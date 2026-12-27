import { clean, mutate, verify, validHandle, normalize, intro, tip } from '../src/model.ts'
import type { Data, Room, Command, Msg, Story, Person } from '../src/model.ts'
import type { Tx } from './db.ts'
export const official = 'share-news'
export const uid = () => crypto.randomUUID().replaceAll('-', '')
export function handle(v: unknown) {
  const s = normalize(clean(v, 26))
  verify(validHandle(s), 'Проверьте имя пользователя')
  return s
}
export const user = async (tx: Tx, id: string) => {
  const p = await tx.get<Person>('user-' + id)
  verify(p, 'Пользователь не найден')
  return p
}
export const ids = async (tx: Tx, id: string) => (await tx.get<string[]>('list-' + id)) || []
export async function membership(tx: Tx, id: string, room: string, add = true) {
  const rooms = await ids(tx, id)
  tx.put('list-' + id, add ? [...new Set([...rooms, room])] : rooms.filter((k) => k !== room))
}
export async function shared(tx: Tx, a: string, b: string) {
  const [x, y] = await Promise.all([ids(tx, a), ids(tx, b)])
  return x.some((k) => k !== official && y.includes(k))
}
async function rename(tx: Tx, obj: Person | Room, type: string, v: string) {
  const key = handle(v)
  if (key === obj.handle) return
  verify(!['share', 'security', 'crown'].includes(key) && !(await tx.get('handle-' + key)), 'Имя уже занято')
  if (obj.handle) tx.del('handle-' + obj.handle)
  obj.handle = key
  tx.put('handle-' + key, { type, id: obj.id })
}
export async function saveRoom(tx: Tx, r: Room) {
  const prev = await tx.get('room-' + r.id)
  const pages = Math.ceil(r.msgs.length / 40)
  for (let i = 0; i < pages; i++) {
    const key = 'page-' + r.id + '-' + i,
      page = r.msgs.slice(i * 40, i * 40 + 40)
    if (JSON.stringify(page) !== JSON.stringify(await tx.get(key))) tx.put(key, page)
  }
  for (let i = pages; i < (prev?.pages || 0); i++) tx.del('page-' + r.id + '-' + i)
  const stored = { ...r, msgs: [], pages }
  if (JSON.stringify(stored) !== JSON.stringify(prev)) tx.put('room-' + r.id, stored)
}
export async function readRoom(tx: Tx, id: string): Promise<Room | undefined> {
  const r = await tx.get<Room & { pages: number }>('room-' + id)
  if (!r) return
  r.msgs = (
    await Promise.all(
      Array.from({ length: r.pages }, async (_, i) => (await tx.get<Msg[]>('page-' + id + '-' + i)) || []),
    )
  ).flat()
  return r
}
async function roomsFor(tx: Tx, me: string) {
  return (await Promise.all((await ids(tx, me)).map((id) => readRoom(tx, id)))).filter(
    (r): r is Room => !!r && r.members.includes(me),
  )
}
export async function initRooms(tx: Tx, me: string, now: number) {
  const base = { created: now, seen: {}, members: [me], msgs: [], owner: me }
  const saved: Room = { ...base, id: 'saved-' + me, kind: 'saved', title: 'Избранное', photo: 'saved' }
  const security: Room = {
    ...base,
    id: 'security-' + me,
    kind: 'service',
    title: 'Безопасность',
    photo: 'lock',
    owner: 'share',
  }
  let news = await readRoom(tx, official)
  if (!news) {
    news = {
      ...base,
      id: official,
      title: 'Share',
      about: 'Официальный канал Share',
      kind: 'channel',
      handle: 'share',
      verified: true,
      owner: 'share',
      photo: 'bird',
      members: [],
      msgs: [
        { id: 'share-welcome', by: 'share', text: intro, at: now - 60000 },
        { id: 'share-tips', by: 'share', text: tip, at: now - 30000 },
      ],
    }
    tx.put('handle-share', { type: 'room', id: official })
  }
  news.members.push(me)
  await Promise.all([saved, security, news].map((r) => saveRoom(tx, r)))
  tx.put('list-' + me, [security.id, news.id, saved.id])
}
export async function notice(tx: Tx, me: string, title: string, device: string, at: number) {
  const room = await readRoom(tx, 'security-' + me)
  verify(room)
  const p = await user(tx, me)
  const when = new Date(at).toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  room.msgs.push({
    id: uid(),
    at,
    by: 'share',
    text:
      title +
      '\n\n@' +
      p.handle +
      ' · ' +
      device +
      '\n' +
      when +
      ' МСК\n\nЕсли вы не узнаёте устройство, завершите сеанс в настройках и измените пароль.',
  })
  await saveRoom(tx, room)
}
export async function snapshot(tx: Tx, me: string, version: number, now: number) {
  const [rooms, calls, ownerId, preferences] = await Promise.all([
    roomsFor(tx, me),
    tx.get('calls-' + me).then((x) => x || []),
    tx.get('owner'),
    tx.get('prefs-' + me),
  ])
  const users = new Set([me]),
    contacts = new Set([me])
  for (const r of rooms) {
    if (r.id === official && r.owner !== me) {
      r.count = r.members.length
      r.members = r.members.filter((x) => x === me || x === r.owner)
      r.seen = { [me]: r.seen[me] || 0 }
      for (const m of r.msgs)
        for (const [emoji, reactors] of Object.entries(m.react || {}))
          m.react![emoji] = reactors.map((v) => (v === me ? me : 'share'))
    }
    for (const x of r.members) {
      users.add(x)
      if (r.id !== official) contacts.add(x)
    }
    if (r.id !== official) for (const m of r.msgs) if (m.by !== 'share') users.add(m.by)
  }
  const stories: Story[] = []
  await Promise.all(
    [...contacts].map(async (id) => {
      const story = await tx.get<Story>('story-' + id)
      if (!story) return
      if (now - story.at >= 86400000) {
        tx.del('story-' + id)
        return
      }
      if (id === me) for (const x of story.views) users.add(x)
      else {
        story.liked = story.likes.includes(me)
        story.viewed = story.views.includes(me)
        story.views = []
        story.likes = []
      }
      stories.push(story)
    }),
  )
  for (const c of calls) users.add(c.person)
  const people = await Promise.all(
    [...users].map(async (id) => {
      const [p, last] = await Promise.all([user(tx, id), tx.get<number>('presence-' + id)])
      return { ...p, online: (!p.hide || me === p.id) && !!last && last > now - 50000 }
    }),
  )
  const data: Data = {
    rooms,
    people,
    stories: stories.sort((a, b) => b.at - a.at),
    admin: ownerId === me,
    preferences,
    calls,
  }
  return { data, me, version }
}
export async function storyAction(tx: Tx, me: string, b: any, now: number) {
  if (b.mode === 'post') {
    const image = clean(b.image || '', 520000),
      caption = clean(b.caption || '', 240)
    verify(
      (image || caption) && (!image || /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(image)),
      'Добавьте фото или текст',
    )
    tx.put('story-' + me, {
      id: uid(),
      by: me,
      image,
      caption,
      at: now,
      until: now + 86400000,
      views: [],
      likes: [],
    })
    return
  }
  const by = clean(b.by, 64),
    story = await tx.get<Story>('story-' + by)
  verify(story && story.id === b.id && story.at > now - 86400000, 'История недоступна')
  if (b.mode === 'delete') {
    verify(by === me)
    tx.del('story-' + me)
    return
  }
  verify(by !== me && (await shared(tx, me, by)), 'История недоступна')
  if (!story.views.includes(me)) story.views.push(me)
  if (b.mode === 'like')
    story.likes = story.likes.includes(me) ? story.likes.filter((id) => id !== me) : [...story.likes, me]
  tx.put('story-' + by, story)
}
export async function admin(tx: Tx, me: string, b: any) {
  verify((await tx.get('owner')) === me, 'Нет доступа')
  if (b.mode === 'overview') {
    const officialRoom = await tx.get<Room>('room-' + official)
    const members = [...new Set(officialRoom?.members || [])]
    const page = Math.max(0, Math.min(10000, Math.floor(Number(b.page) || 0)))
    const users = await Promise.all(members.slice(page * 30, (page + 1) * 30).map(async (id) => {
      const [p, suspended] = await Promise.all([tx.get<Person>('user-' + id), tx.get('suspended-' + id)])
      return p ? { id, name:p.name, handle:p.handle, verified:!!p.verified, suspended:!!suspended, owner:id===me } : null
    }))
    return { total: members.length, page, users: users.filter(Boolean), officialOwner: officialRoom?.owner === me }
  }
  if (b.mode === 'lookup') {
    const name = await tx.get('handle-' + handle(b.handle))
    verify(name, 'Имя не найдено')
    if (name.type === 'user') {
      const p = await user(tx,name.id)
      return { user:{ id:p.id, name:p.name, handle:p.handle, verified:!!p.verified, suspended:!!(await tx.get('suspended-'+p.id)), owner:p.id===me } }
    }
    const r = await tx.get<Room>('room-' + name.id)
    verify(r && ['channel','group'].includes(r.kind))
    return { room:{ id:r.id,title:r.title,handle:r.handle,kind:r.kind,verified:!!r.verified,members:r.members.length } }
  }
  if (b.mode === 'suspend') {
    verify(typeof b.suspended === 'boolean')
    const name = await tx.get('handle-' + handle(b.handle))
    verify(name?.type === 'user' && name.id !== me, 'Нельзя ограничить владельца')
    await user(tx,name.id)
    if (b.suspended) {
      tx.put('suspended-'+name.id, true)
      const sessions = (await tx.get<any[]>('sessions-'+name.id)) || []
      for (const s of sessions) tx.del(s.secret)
      tx.put('sessions-'+name.id,[])
      tx.del('presence-'+name.id)
    } else tx.del('suspended-'+name.id)
    return
  }
  if (b.mode === 'claim') {
    const r = await readRoom(tx, official)
    verify(r)
    r.owner = me
    if (!r.members.includes(me)) r.members.push(me)
    await membership(tx, me, official)
    await saveRoom(tx, r)
    return
  }
  verify(b.mode === 'badge' && typeof b.verified === 'boolean')
  const name = await tx.get('handle-' + handle(b.handle))
  verify(name && name.id !== official, 'Имя не найдено')
  if (name.type === 'user') {
    const p = await user(tx, name.id)
    p.verified = b.verified
    tx.put('user-' + name.id, p)
  } else {
    const r = await readRoom(tx, name.id)
    verify(r)
    r.verified = b.verified
    await saveRoom(tx, r)
  }
}
export async function readFile(tx: Tx, me: string, id: string) {
  verify(/^[a-f0-9]{32}$/.test(id))
  const f = await tx.get('file-' + id)
  verify(f && (await tx.get('room-' + f.room))?.members.includes(me), 'Файл недоступен')
  const parts = await Promise.all(
    Array.from({ length: f.length }, (_, i) => tx.get<string>('blob-' + id + '-' + i)),
  )
  return parts.join('')
}
export async function change(tx: Tx, me: string, c: Command, now: number) {
  verify(c && typeof c.op === 'string')
  const profile = await user(tx, me)
  if (c.op === 'profile') {
    mutate({ rooms: [], people: [profile] }, me, c, now)
    if (c.handle !== undefined) await rename(tx, profile, 'user', c.handle)
    tx.put('user-' + me, profile)
    return
  }
  verify(typeof c.room === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(c.room))
  const full = c.op === 'create' || c.op === 'add'
  const room = await readRoom(tx, c.room)
  if (c.op === 'create') verify(!room, 'Чат уже существует')
  const rooms = full ? await roomsFor(tx, me) : room ? [room] : []
  const people = [profile]
  if (full) {
    verify(Array.isArray(c.users) && c.users.length <= 99)
    for (const id of new Set(c.users)) {
      verify(typeof id === 'string' && /^[a-f0-9]{32}$/.test(id))
      if (id !== me) people.push(await user(tx, id))
    }
  }
  if (c.op === 'send' && c.msg?.file?.url?.startsWith('/api/file/'))
    c.msg.file.url = await readFile(tx, me, c.msg.file.url.slice(10))
  const attached = c.op === 'delete' ? room?.msgs.find((m) => m.id === c.id)?.file : undefined
  const id = mutate({ rooms, people }, me, c, now)
  const r = rooms.find((x) => x.id === (id || c.room))
  verify(r)
  if (c.op === 'send') {
    const f = r.msgs.at(-1)?.file
    if (f) {
      const file = uid(),
        length = Math.ceil(f.url.length / 480000)
      tx.put('file-' + file, { length, room: r.id })
      for (let i = 0; i < length; i++)
        tx.put('blob-' + file + '-' + i, f.url.slice(i * 480000, (i + 1) * 480000))
      f.url = '/api/file/' + file
    }
  }
  if (c.op === 'delete' && attached) {
    const file = attached.url.slice(10),
      meta = await tx.get('file-' + file)
    if (meta?.room === r.id) {
      for (let i = 0; i < meta.length; i++) tx.del('blob-' + file + '-' + i)
      tx.del('file-' + file)
    }
  }
  if ((c.op === 'room' || c.op === 'create') && ['group', 'channel'].includes(r.kind)) {
    if (r.id === official) verify(c.handle === 'share' && r.title === 'Share')
    else if (c.handle || r.handle) await rename(tx, r, 'room', c.handle || '')
  }
  if (full) for (const u of r.members) if (!room?.members.includes(u)) await membership(tx, u, r.id)
  if (c.op === 'leave') await membership(tx, me, r.id, false)
  await saveRoom(tx, r)
  return id
}
