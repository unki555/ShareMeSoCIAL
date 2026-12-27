import { notifyRoom, registerPush, unregisterPush, pushStatus } from './push.ts'
import type { PushService } from './push.ts'
import { normalizeFolders } from '../src/model.ts'
import { clean, verify, allowed } from '../src/model.ts'
import type { Person, Room } from '../src/model.ts'
import type { Tx, Store } from './db.ts'
import {
  admin,
  change,
  initRooms,
  membership,
  notice,
  official,
  readFile,
  readRoom,
  saveRoom,
  shared,
  snapshot,
  storyAction,
  user,
  uid,
  handle,
} from './rooms.ts'
import { ownerDigest } from './bootstrap.ts'

const enc = new TextEncoder()
const hex = (ab: ArrayBuffer) =>
  Array.from(new Uint8Array(ab), (x) => x.toString(16).padStart(2, '0')).join('')
export const hash = async (v: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(v)))
const equal = (x: string, y: string) => {
  let diff = x.length ^ y.length
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return diff === 0
}
function validPass(v: unknown): asserts v is string {
  verify(
    typeof v === 'string' && v.length >= 8 && v.length <= 128,
    'Пароль должен содержать от 8 до 128 символов',
  )
}
async function siteKey(p: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(p), 'PBKDF2', false, ['deriveBits'])
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 },
      key,
      256,
    ),
  )
}
function deviceName(ua: string) {
  const os = /android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Web'
  const app = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /Chrome|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari/.test(ua)
            ? 'Safari'
            : 'Браузер'
  return app + ' · ' + os
}
type Session = { uid: string; id: string; secret: string; device: string; at: number; until: number }
type Options = {
  push?: PushService
  defer?: (task: Promise<void>) => void
  storage?: string
  ip?: string
  identity?: string
  derive?: typeof siteKey
  owner?: string
  translate?: (text: string, lang: string) => Promise<string>
  ice?: () => Promise<RTCIceServer[]>
}
const age = 2592000000
const json = (v: unknown, status = 200, cookie?: string) =>
  new Response(JSON.stringify(v), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(cookie ? { 'Set-Cookie': cookie } : {}),
    },
  })
async function bump(tx: Tx) {
  const next = ((await tx.get<number>('revision')) || 0) + 1
  tx.put('revision', next)
  return next
}
async function rate(db: Store, id: string, max: number) {
  const k = 'limit-' + (await hash(id))
  await db.run(async (tx) => {
    let rec = await tx.get(k)
    if (!rec || rec.until < Date.now()) rec = { until: Date.now() + 60000, count: 0 }
    verify(rec.count < max, 'Слишком много попыток. Попробуйте через минуту.')
    rec.count++
    tx.put(k, rec)
  })
}
function prefs(raw: any) {
  const settings: any = {}
  for (const k of ['motion', 'wallpaper', 'light', 'notify', 'sound', 'enter']) settings[k] = !!raw[k]
  settings.size = Math.min(22, Math.max(14, Number(raw.size) || 16))
  settings.muted = Array.isArray(raw.muted)
    ? raw.muted.filter((s: any) => typeof s === 'string' && s.length <= 80).slice(0, 500)
    : []
  settings.archived = Array.isArray(raw.archived)
    ? [...new Set(raw.archived.filter((s: any) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s)))].slice(0, 500)
    : []
  settings.folders = normalizeFolders(raw.folders)
  return settings
}
export async function serve(req: Request, db: Store, opts: Options = {}) {
  try {
    const url = new URL(req.url),
      path = url.pathname.slice(5),
      read = ['sync', 'devices', 'database'].includes(path) || path.startsWith('file/')
    if (req.method !== (read ? 'GET' : 'POST')) return json({ error: 'Неверный метод' }, 405)
    if (
      req.headers.get('sec-fetch-site') === 'cross-site' ||
      (!read &&
        (req.headers.get('origin') !== url.origin ||
          req.headers.get('content-type')?.split(';')[0] !== 'application/json'))
    )
      return json({ error: 'Недопустимый источник' }, 403)
    const now = Date.now()
    const b = read ? {} : ((await req.json()) as any)
    verify(b && typeof b === 'object' && !Array.isArray(b))
    if (!read) verify(JSON.stringify(b).length < 6000000, 'Файл слишком большой')
    const cookie = req.headers
      .get('cookie')
      ?.match(/(?:^|;\s*)__session=([a-f0-9]{32})\.([a-f0-9]{64}|-)(?:;|$)/)
    const device = cookie?.[1] || uid(),
      secret = cookie?.[2]
    const cookieFor = (s: string) =>
      '__session=' +
      device +
      '.' +
      s +
      '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax' +
      (url.protocol === 'https:' ? '; Secure' : '')
    const deviceKey = 'device-' + (await hash(device))
    const context = opts.identity || ''
    const key = 'session-' + (await hash((secret || '-') + ':' + context))
    const browser = deviceName(req.headers.get('user-agent') || '')
    const derive = opts.derive || siteKey
    const origin = opts.ip || 'dev'
    if (path === 'sync' && (!secret || secret === '-'))
      return json(null, 200, cookie ? undefined : cookieFor('-'))
    async function establish(tx: Tx, id: string, created = false) {
      verify(!(await tx.get('suspended-' + id)), 'Аккаунт ограничен')
      const raw = uid() + uid(),
        digest = 'session-' + (await hash(raw + ':' + context))
      const s = { uid: id, id: uid(), secret: digest, device: browser, at: now, until: now + age }
      const list = (await tx.get<Session[]>('sessions-' + id)) || []
      const keep = list.filter((a) => a.until > now && a.secret !== key)
      for (const old of list) if (!keep.includes(old)) tx.del(old.secret)
      tx.put('sessions-' + id, [s, ...keep])
      tx.put(digest, s)
      tx.put('presence-' + id, now)
      await notice(tx, id, created ? 'Аккаунт создан' : 'Новый вход', browser, now)
      await bump(tx)
      return json({ done: true }, 200, cookieFor(raw))
    }
    if (path === 'check') {
      const h = handle(b.id)
      return await db.run(async (tx) => {
        const [used, limited] = await Promise.all([tx.get('handle-' + h), tx.get(deviceKey)])
        return json({
          type: used?.type || (h === 'security' || h === 'share' ? 'room' : 'free'),
          limited: !!limited,
          owner: h === 'crown',
        })
      })
    }
    if (path === 'login' || path === 'register') {
      await rate(db, 'auth-' + origin, 24)
      const h = handle(b.id)
      validPass(b.pass)
      if (path === 'register') {
        verify(cookie, 'Включите cookie и перезагрузите страницу')
        verify(h !== 'share' && h !== 'security', 'Имя уже занято')
        if (h === 'crown')
          verify(
            equal(opts.owner || ownerDigest, await hash(clean(b.code || '', 128))),
            'Неверный код владельца',
          )
        const id = uid(),
          salt = uid(),
          derived = await derive(b.pass, salt)
        const p: Person = { id, name: clean(b.name, 48), handle: h, bio: clean(b.bio || '', 220) }
        verify(p.name, 'Укажите имя')
        if (b.photo) {
          p.photo = clean(b.photo, 279999)
          verify(
            /^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(p.photo),
            'Не удалось загрузить фото',
          )
        }
        return await db.run(async (tx) => {
          verify(!(await tx.get(deviceKey)), 'На этом устройстве уже создан аккаунт')
          verify(!(await tx.get('handle-' + h)), 'Имя уже занято')
          if (h === 'crown') {
            verify(!(await tx.get('owner')), 'Владелец уже назначен')
            tx.put('owner', id)
            p.verified = true
          }
          tx.put('handle-' + h, { id, type: 'user' })
          tx.put(deviceKey, id)
          tx.put('user-' + id, p)
          tx.put('auth-' + id, { salt, key: derived })
          await initRooms(tx, id, now)
          return establish(tx, id, true)
        })
      }
      await rate(db, 'login-' + h, 10)
      const account = await db.run(async (tx) => {
        const n = await tx.get('handle-' + h)
        return n?.type === 'user' ? await tx.get('auth-' + n.id) : undefined
      })
      const derived = await derive(b.pass, account?.salt || uid())
      verify(account && equal(derived, account.key), 'Неверное имя или пароль')
      return await db.run(async (tx) => {
        const n = await tx.get('handle-' + h)
        verify(
          n?.type === 'user' && (await tx.get('auth-' + n.id))?.key === derived,
          'Неверное имя или пароль',
        )
        return establish(tx, n.id)
      })
    }
    if (path === 'pair/start') {
      await rate(db, 'qr-' + origin, 15)
      const id = uid(),
        pin = uid() + uid()
      await db.run(async (tx) =>
        tx.put('pair-' + id, { until: now + 120000, hash: await hash(pin), device: deviceKey }),
      )
      return json({ id, secret: pin })
    }
    if (path === 'pair/poll') {
      const k = 'pair-' + clean(b.id, 40)
      return await db.run(async (tx) => {
        const pair = await tx.get(k)
        verify(
          pair &&
            pair.device === deviceKey &&
            pair.until > now &&
            pair.hash === (await hash(clean(b.secret, 64))),
          'Код недействителен',
        )
        if (!pair.user) return json({ done: false })
        verify((await tx.get(pair.origin))?.uid === pair.user, 'Сеанс завершён')
        tx.del(k)
        return establish(tx, pair.user)
      })
    }
    if (!secret || secret === '-') return json({ error: 'Войдите в Share' }, 401)
    if (['password', 'action', 'admin', 'story', 'translate', 'find', 'signal', 'push/subscribe', 'push/unsubscribe', 'push/status'].includes(path))
      await rate(db, path + key, path === 'password' ? 6 : path === 'translate' ? 20 : 150)
    const result = await db.run(async (tx) => {
      const [s, syncRevision] = await Promise.all([
        tx.get<Session>(key),
        path === 'sync' ? tx.get<number>('revision') : Promise.resolve(undefined),
      ])
      if (!s || s.until < now)
        return path === 'sync' ? json(null, 200, cookieFor('-')) : json({ error: 'Сеанс завершён' }, 401)
      const me = s.uid
      async function updated(id?: string | void) {
        const version = await bump(tx)
        return json({ ...(await snapshot(tx, me, version, now)), id })
      }
      switch (path) {
        case 'sync': {
          const [presence, typingState] = await Promise.all([
            tx.get<number>('presence-' + me),
            tx.get('typing-' + me),
          ])
          const last = presence || 0
          if (now - last > 25000) tx.put('presence-' + me, now)
          const v = syncRevision || 0
          const active = typingState || {}
          const typing: Record<string, string> = {}
          if (active.until > now) typing[active.room] = active.id
          if (url.searchParams.get('v') === String(v) && now - last < 25000)
            return json({ me, version: v, typing })
          return json({ ...(await snapshot(tx, me, v, now)), typing })
        }
        case 'typing': {
          const r = await tx.get<Room>('room-' + clean(b.room, 80))
          verify(r && r.members.includes(me) && allowed(r, me))
          if (r.kind === 'dm' || r.kind === 'group')
            for (const id of r.members)
              if (id !== me) tx.put('typing-' + id, { id: me, room: r.id, until: now + 3800 })
          return json({})
        }
        case 'find': {
          const n = await tx.get('handle-' + handle(b.id))
          if (n?.type === 'room') {
            const r = await tx.get<Room>('room-' + n.id)
            return json({
              room: r && {
                id: r.id,
                title: r.title,
                photo: r.photo,
                kind: r.kind,
                handle: r.handle,
                verified: r.verified,
              },
            })
          }
          if (!n) return json({})
          const { id, handle: h, name, photo, verified } = await user(tx, n.id)
          return json({ user: { id, handle: h, name, photo, verified } })
        }
        case 'join': {
          const h = handle(b.handle),
            n = await tx.get('handle-' + h)
          verify(n?.type === 'room')
          const r = await readRoom(tx, n.id)
          verify(r && r.handle === h && ['channel', 'group'].includes(r.kind))
          if (!r.members.includes(me)) {
            r.members.push(me)
            await membership(tx, me, r.id)
            await saveRoom(tx, r)
          }
          return updated(r.id)
        }
        case 'action': {
          const response = await updated(await change(tx, me, b, now))
          return b.op === 'send' && opts.push ? { response, room: b.room as string, sender: me } : response
        }
        case 'push/status':
          return json({ publicKey: opts.push?.publicKey || '', active: await pushStatus(tx, s) })
        case 'push/subscribe':
          verify(opts.push, 'Push-уведомления пока недоступны на этом сервере')
          await registerPush(tx, s, b.subscription, now)
          return json({ active: true })
        case 'push/unsubscribe':
          await unregisterPush(tx, s)
          return json({ active: false })
        case 'story':
          await storyAction(tx, me, b, now)
          return updated()
        case 'admin': {
          const result = await admin(tx, me, b)
          if (b.mode === 'overview' || b.mode === 'lookup') return json(result)
          return updated()
        }
        case 'prefs':
          tx.put('prefs-' + me, prefs(b))
          return updated()
        case 'pair/approve': {
          const k = 'pair-' + clean(b.id, 40),
            pair = await tx.get(k)
          verify(pair && pair.until > now && !pair.user, 'Код недействителен')
          tx.put(k, { ...pair, user: me, origin: key })
          return json({})
        }
        case 'database': {
          verify((await tx.get('owner')) === me)
          return json({ storage: opts.storage || 'Local' })
        }
        case 'devices': {
          const sessions = (await tx.get<Session[]>('sessions-' + me)) || []
          return json({
            devices: sessions
              .filter((a) => a.until > now)
              .map(({ device, id, at }) => ({ device, id, at, current: id === s.id })),
          })
        }
        case 'password':
        case 'revoke':
        case 'logout': {
          const sessions = (await tx.get<Session[]>('sessions-' + me)) || []
          if (path === 'password') {
            validPass(b.old)
            validPass(b.next)
            const cred = await tx.get('auth-' + me)
            verify(equal(cred.key, await derive(b.old, cred.salt)), 'Текущий пароль неверен')
            const salt = uid()
            tx.put('auth-' + me, { salt, key: await derive(b.next, salt) })
            await notice(tx, me, 'Пароль изменён', browser, now)
          }
          const keep = sessions.filter((a) =>
            path === 'logout'
              ? a.id !== s.id
              : a.id === s.id || (path !== 'password' && b.id !== 'others' && b.id !== a.id),
          )
          for (const a of sessions) if (!keep.includes(a)) tx.del(a.secret)
          tx.put('sessions-' + me, keep)
          if (!keep.length) tx.del('presence-' + me)
          await bump(tx)
          return json({}, 200, path === 'logout' ? cookieFor('-') : undefined)
        }
        case 'ice':
          return { ice: true } as const
        case 'signal': {
          const to = clean(b.to, 64),
            id = clean(b.id, 80)
          verify(
            to !== me && ['offer', 'answer', 'end'].includes(b.kind) && (await shared(tx, me, to)),
            'Нет общего чата',
          )
          const signal: any = { kind: b.kind, id, person: me, video: !!b.video, expire: now + 60000 }
          if (b.kind !== 'end') {
            verify(b.sdp?.type === b.kind && typeof b.sdp.sdp === 'string' && b.sdp.sdp.length < 80000)
            signal.sdp = { type: b.kind, sdp: b.sdp.sdp }
          }
          const q = 'signals-' + to
          const mail = ((await tx.get(q))?.list || []).filter(
            (m: any) => m.expire > now && !(b.kind === 'end' && m.id === id),
          )
          tx.put(q, { list: [...mail.slice(-5), signal], until: now + 60000 })
          if (b.kind === 'offer') {
            for (const u of [me, to]) {
              const old = (await tx.get('calls-' + u)) || []
              tx.put(
                'calls-' + u,
                [{ person: u === me ? to : me, incoming: u !== me, video: !!b.video, at: now }, ...old].slice(
                  0,
                  100,
                ),
              )
            }
            await bump(tx)
          }
          return json({})
        }
        case 'signals': {
          const k = 'signals-' + me,
            q = await tx.get(k)
          if (q) tx.del(k)
          return json({ signals: (q?.list || []).filter((m: any) => m.expire > now) })
        }
        case 'translate': {
          const r = await readRoom(tx, official)
          const lang = clean(b.lang, 5)
          verify(
            r &&
              r.members.includes(me) &&
              ['ru', 'en', 'es', 'de', 'fr', 'it', 'pt', 'uk', 'tr', 'zh', 'ja', 'pl'].includes(lang),
          )
          const msg = r.msgs.find((m) => m.id === b.id)
          verify(msg?.text)
          const cache = 'translation-' + (await hash(msg.text + '#' + lang)),
            cached = await tx.get(cache)
          if (cached) return json({ text: cached })
          return { translate: msg.text, lang, cache }
        }
        default: {
          if (path.startsWith('file/')) {
            const data = await readFile(tx, me, path.slice(5))
            const [type, raw] = data.split(',')
            const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))
            return new Response(bytes, {
              headers: {
                'Content-Type': type.slice(5, -7),
                'Content-Length': String(bytes.length),
                'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'Cache-Control': 'private, no-store',
              },
            })
          }
          return json({ error: 'Не найдено' }, 404)
        }
      }
    })
    if (result instanceof Response) return result
    if ('response' in result && result.response instanceof Response) {
      const task = notifyRoom(db, opts.push!, result.room!, result.sender!).catch(() => {})
      if (opts.defer) opts.defer(task)
      else await task
      return result.response
    }
    if ('ice' in result)
      return json({ iceServers: (await opts.ice?.()) || [{ urls: 'stun:stun.l.google.com:19302' }] })
    if (opts.translate && typeof result.translate === 'string' && typeof result.lang === 'string' && typeof result.cache === 'string') {
      const text = await opts.translate(result.translate, result.lang)
      if (text) {
        await db.run(async (tx) => tx.put(result.cache, text))
        return json({ text })
      }
    }
    return json({ error: 'Перевод недоступен на этом устройстве' }, 503)
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    if (/^[А-ЯЁ]/.test(msg)) return json({ error: msg }, 400)
    console.error('Share API', e instanceof Error ? e.name : 'request')
    return json({ error: 'Не удалось выполнить запрос. Повторите позже.' }, 500)
  }
}
