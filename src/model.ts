export const onlineMode = true
export const validHandle = (s: string) =>
  /^[a-z][a-z0-9_]{2,23}$/.test(s) && !Object.hasOwn(Object.prototype, s)
export const normalize = (s: string) => s.trim().replace(/^@/, '').toLowerCase()
export type Story = {
  id: string
  by: string
  image: string
  caption: string
  at: number
  views: string[]
  likes: string[]
  viewed?: boolean
  liked?: boolean
}
export const intro =
  'Добро пожаловать в Share! 👋\n\nЗдесь будем рассказывать о новых функциях и делиться советами.'
export const tip =
  'Реакции в чатах 💙\n\nДважды нажмите на сообщение, чтобы поставить сердечко. Удерживайте его или нажмите правой кнопкой мыши, чтобы выбрать другую реакцию.'
export type Kind = 'dm' | 'group' | 'channel' | 'saved' | 'service'
export type Person = {
  handle?: string
  verified?: boolean
  id: string
  name: string
  photo?: string
  bio?: string
  online?: boolean
  hide?: boolean
  closed?: boolean
}
export type Attachment = {
  kind: 'image' | 'file' | 'voice' | 'video'
  url: string
  name: string
  size: number
  seconds?: number
  round?: boolean
}
export type Msg = {
  id: string
  by: string
  at: number
  text: string
  file?: Attachment
  reply?: string
  updated?: boolean
  react?: Record<string, string[]>
}
export type Room = {
  handle?: string
  verified?: boolean
  count?: number
  id: string
  kind: Kind
  title: string
  photo?: string
  about?: string
  members: string[]
  owner: string
  msgs: Msg[]
  pin?: string
  seen: Record<string, number>
  created: number
}
export type ChatFolder = { id: string; title: string; rooms: string[] }
export function normalizeFolders(input: unknown): ChatFolder[] {
  if (!Array.isArray(input)) return []
  const result: ChatFolder[] = [], ids = new Set<string>()
  for (const raw of input.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue
    const { id, title, rooms } = raw as Record<string, unknown>
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(id) || ids.has(id) || ['all','new','channels'].includes(id)) continue
    if (typeof title !== 'string' || !title.trim() || title.length > 32 || !Array.isArray(rooms)) continue
    ids.add(id)
    result.push({id,title:title.trim(),rooms:[...new Set(rooms.filter((r):r is string=>typeof r==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(r)))].slice(0,500)})
    if(result.length>=12)break
  }
  return result
}
export type Data = {
  admin?: boolean
  stories?: Story[]
  calls?: { person: string; at: number; incoming: boolean; video: boolean }[]
  preferences?: Record<string, unknown>
  rooms: Room[]
  people: Person[]
}
export type Command =
  | { op: 'send'; room: string; msg: Msg }
  | { op: 'seen' | 'pin' | 'delete' | 'leave'; room: string; id?: string }
  | { op: 'edit' | 'react'; room: string; id: string; value: string }
  | { op: 'add'; room: string; users: string[] }
  | {
      op: 'create'
      handle?: string
      room: string
      kind: Kind
      title: string
      about?: string
      photo?: string
      users: string[]
    }
  | { op: 'room'; handle?: string; room: string; title: string; about: string; photo?: string }
  | {
      op: 'profile'
      handle?: string
      name: string
      bio?: string
      photo?: string
      hide?: boolean
      closed?: boolean
    }
export const reactions = ['❤️', '👍', '🔥', '😂', '😍', '👏', '😢', '🤝']
export const uid = () =>
  globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)
export const who = (d: Data, id: string) =>
  d.people.find((p) => p.id === id) || ({ id, name: id === 'share' ? 'Share' : id } as Person)
export const peer = (r: Room, me: string) => r.members.find((i) => i !== me) || me
export const label = (d: Data, r: Room, me: string) => (r.kind === 'dm' ? who(d, peer(r, me)).name : r.title)
export const preview = (m?: Msg) =>
  !m
    ? 'Нет сообщений'
    : m.text ||
      { image: 'Фотография', file: m.file?.name, voice: 'Голосовое сообщение', video: m.file?.round ? 'Видеокружок' : 'Видео' }[
        m.file?.kind || 'file'
      ] ||
      'Сообщение'
export const unread = (r: Room, me: string) =>
  r.msgs.filter((m) => m.by !== me && m.at > (r.seen[me] || 0)).length
export const last = (r: Room) => r.msgs.at(-1)?.at ?? r.created
export const time = (ts: number) =>
  new Date(ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
export const clock = (secs: number) =>
  [Math.floor(secs / 60), Math.floor(secs % 60)].map((n) => String(n).padStart(2, '0')).join(':')
export function day(ts: number) {
  const now = new Date(),
    date = new Date(ts)
  if (date.toDateString() === now.toDateString()) return 'Сегодня'
  now.setDate(now.getDate() - 1)
  return date.toDateString() === now.toDateString()
    ? 'Вчера'
    : date.toLocaleDateString('ru', { day: 'numeric', month: 'long' })
}
export const count = (n: number, s: string[]) =>
  n + ' ' + s[n % 100 > 10 && n % 100 < 15 ? 2 : n % 10 === 1 ? 0 : n % 10 > 1 && n % 10 < 5 ? 1 : 2]
export const isMember = (r: Room, id: string) => r.members.includes(id)
export function allowed(r: Room, me: string) {
  return r.kind !== 'service' && (r.kind !== 'channel' || r.owner === me)
}
export function verify(b: unknown, msg = 'Это действие недоступно'): asserts b {
  if (!b) throw Error(msg)
}
export const clean = (v: unknown, n = 4000) => {
  verify(typeof v === 'string' && v.length <= n, 'Проверьте длину текста')
  return v.trim()
}
function photoUrl(v?: string) {
  if (v)
    verify(
      typeof v === 'string' &&
        v.length < 280000 &&
        /^data:image\/(?:png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(v),
      'Не удалось загрузить фото',
    )
  return v || undefined
}
export function mutate(data: Data, me: string, c: Command, now = Date.now()) {
  const { people, rooms } = data
  const self = people.find((p) => p.id === me)
  verify(self)
  if (c.op === 'profile') {
    const name = clean(c.name, 48)
    verify(name)
    Object.assign(self, {
      name,
      bio: clean(c.bio || '', 220),
      photo: c.photo === self.photo ? self.photo : photoUrl(c.photo),
      hide: !!c.hide,
      closed: !!c.closed,
    })
    return
  }
  const ids = (users: string[]) => {
    verify(Array.isArray(users) && users.length < 100)
    const result = [...new Set([me, ...users])]
    for (const id of result) {
      const user = people.find((p) => p.id === id)
      verify(user && id !== 'share', 'Такого пользователя нет в Share')
      verify(
        id === me ||
          !user.closed ||
          rooms.some((r) => r.kind === 'dm' && r.members.includes(me) && r.members.includes(id)),
        'Пользователь ограничил приглашения',
      )
    }
    return result
  }
  if (c.op === 'create') {
    const members = ids(c.users)
    verify(
      ['dm', 'channel', 'group'].includes(c.kind) &&
        !rooms.some((r) => r.id === c.room) &&
        /^[a-zA-Z0-9_-]{6,80}$/.test(c.room),
    )
    if (c.kind === 'dm') {
      verify(members.length === 2)
      const exists = rooms.find((r) => r.kind === 'dm' && members.every((id) => r.members.includes(id)))
      if (exists) return exists.id
    }
    const title = clean(c.title, 200)
    verify(title || c.kind === 'dm', 'Введите название')
    rooms.push({
      id: c.room,
      kind: c.kind,
      title,
      photo: photoUrl(c.photo),
      about: clean(c.about || '', 400),
      members,
      owner: me,
      msgs: [],
      seen: {},
      created: now,
    })
    return c.room
  }
  const r = rooms.find((r) => r.id === c.room)
  verify(r && isMember(r, me), 'Чат недоступен')
  const owner = r.owner === me
  if (c.op === 'seen') {
    r.seen[me] = Math.min(now, r.msgs.find((m) => m.id === c.id)?.at ?? now)
    return
  }
  if (c.op === 'add' || c.op === 'room') {
    verify(owner && ['group', 'channel'].includes(r.kind))
    if (c.op === 'add') r.members = [...new Set([...r.members, ...ids(c.users)])]
    else {
      const title = clean(c.title, 200)
      verify(title)
      Object.assign(r, {
        title,
        about: clean(c.about, 400),
        photo: c.photo === r.photo ? r.photo : photoUrl(c.photo),
      })
    }
    return
  }
  if (c.op === 'leave') {
    verify(!owner && ['channel', 'group'].includes(r.kind))
    r.members = r.members.filter((id) => id !== me)
    return
  }
  if (c.op === 'send') {
    verify(allowed(r, me))
    const { id, text, reply, file } = c.msg
    verify(typeof id === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(id) && !r.msgs.some((m) => m.id === id))
    verify(clean(text) || file, 'Пустое сообщение')
    if (reply !== undefined)
      verify(
        typeof reply === 'string' && r.msgs.some((m) => m.id === reply),
        'Цитируемое сообщение уже удалено',
      )
    if (file) {
      verify(
        typeof file.url === 'string' &&
          file.url.length < 5700000 &&
          typeof file.name === 'string' &&
          file.name.length <= 255 &&
          Number.isFinite(file.size) &&
          file.size > 0 && file.size <= 4194304,
        'Файл слишком большой',
      )
      verify(['image', 'file', 'voice', 'video'].includes(file.kind))
      verify(file.round === undefined || (file.kind === 'video' && typeof file.round === 'boolean'))
      if (file.round) verify(typeof file.seconds === 'number' && Number.isFinite(file.seconds) && file.seconds > 0 && file.seconds <= 65, 'Некорректная длительность видео')
      const prefix =
        file.kind === 'file' ? 'application/octet-stream' : file.kind === 'voice' ? 'audio' : file.kind
      verify(
        file.url.startsWith('data:' + prefix + (file.kind === 'file' ? ';' : '/')) &&
          /^data:(?:application\/octet-stream|image\/(?:png|jpeg|gif|webp)|audio\/(?:webm|mp4|wav|ogg)|video\/(?:webm|mp4));base64,[a-zA-Z0-9+/=]+$/.test(
            file.url,
          ),
        'Неподдерживаемый тип файла',
      )
    }
    r.msgs.push({
      id,
      by: me,
      text: text.trim(),
      reply,
      at: now,
      file: file
        ? {
            kind: file.kind,
            url: file.url,
            name: file.name,
            size: file.size,
            seconds: Number(file.seconds) || 0,
            ...(file.kind === 'video' && file.round ? { round: true } : {}),
          }
        : undefined,
    })
    r.seen[me] = now
    return
  }
  const m = r.msgs.find((m) => m.id === c.id)
  if (c.op === 'pin') {
    verify(allowed(r, me))
    r.pin = m?.id
    return
  }
  verify(m && r.kind !== 'service', 'Сообщение недоступно')
  if (c.op === 'react') {
    verify(reactions.includes(c.value))
    const react = (m.react ??= {})
    const list = react[c.value] || []
    if (list.includes(me)) react[c.value] = list.filter((x) => x !== me)
    else react[c.value] = [...list, me]
    if (!react[c.value].length) delete react[c.value]
  } else if (c.op === 'edit') {
    const text = clean(c.value)
    verify(m.by === me && text)
    m.text = text
    m.updated = true
  } else if (c.op === 'delete') {
    verify(m.by === me || (owner && ['channel', 'group'].includes(r.kind)))
    r.msgs = r.msgs.filter((a) => a !== m)
    if (r.pin === c.id) r.pin = undefined
  } else throw Error('Неизвестное действие')
}
