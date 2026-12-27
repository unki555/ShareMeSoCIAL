import { createHash, createHmac, createECDH } from 'node:crypto'
import { sendNotification } from 'web-push'
import type { PushSubscription as Subscription } from 'web-push'
import type { Store, Tx } from './db.ts'
import type { Room } from '../src/model.ts'
import { verify } from '../src/model.ts'

type Env = Record<string, string | undefined>
type Session = { id: string; uid: string; until: number }
type Entry = { session: string; sub: Subscription; key: string }
export type PushService = { publicKey: string; send: (sub: Subscription) => Promise<void> }
const id = (endpoint: string) => 'push-endpoint-' + createHash('sha256').update(endpoint).digest('hex')
const b64 = (value: unknown, length: number) => typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value) && Buffer.from(value, 'base64url').length === length
export function subscription(value: any): Subscription {
  verify(typeof value?.endpoint === 'string' && value.endpoint.length <= 2048, 'Некорректная подписка')
  let url: URL
  try { url = new URL(value.endpoint) } catch { throw Error('Некорректная подписка') }
  const host = url.hostname
  const approved = host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' || host === 'push.services.mozilla.com' || host.endsWith('.push.apple.com') || host.endsWith('.notify.windows.com') || host.endsWith('.wns.windows.com')
  verify(url.protocol === 'https:' && approved && !url.port && !url.username && !url.password && !url.hash && url.pathname.length > 1, 'Неподдерживаемый сервис уведомлений')
  verify(b64(value.keys?.p256dh, 65) && b64(value.keys?.auth, 16) && Buffer.from(value.keys.p256dh, 'base64url')[0] === 4, 'Некорректные ключи подписки')
  const test = createECDH('prime256v1'); test.generateKeys()
  try { test.computeSecret(Buffer.from(value.keys.p256dh, 'base64url')) } catch { throw Error('Некорректный ключ подписки') }
  return { endpoint: url.href, keys: { p256dh: value.keys.p256dh, auth: value.keys.auth } }
}
export function configurePush(env: Env, origin: string): PushService | undefined {
  if (!origin.startsWith('https://')) return
  let pub = env.SHARE_VAPID_PUBLIC_KEY, priv = env.SHARE_VAPID_PRIVATE_KEY
  if (!pub && !priv && /^[a-f0-9]{64}$/.test(env.SHARE_DB_TOKEN || '')) {
    const ec = createECDH('prime256v1')
    const seed = Buffer.from(env.SHARE_DB_TOKEN!, 'hex')
    for (let i = 0; i < 10; i++) {
      try { ec.setPrivateKey(createHmac('sha256', seed).update('Share Web Push VAPID v1:' + i).digest()); break } catch {}
    }
    priv = ec.getPrivateKey().toString('base64url')
    pub = ec.getPublicKey().toString('base64url')
  }
  if (!b64(pub, 65) || !b64(priv, 32)) return
  const ec = createECDH('prime256v1')
  try { ec.setPrivateKey(Buffer.from(priv!, 'base64url')); if (ec.getPublicKey().toString('base64url') !== pub) return } catch { return }
  const vapidDetails = { subject: env.SHARE_VAPID_SUBJECT || origin, publicKey: pub!, privateKey: priv! }
  return {
    publicKey: pub!,
    async send(sub) { await sendNotification(sub, '{}', { vapidDetails, TTL: 120, timeout: 5000 }) }
  }
}
export async function registerPush(tx: Tx, s: Session, value: any, now: number) {
  const sub = subscription(value), key = id(sub.endpoint)
  const entries = (await tx.get<Entry[]>('push-' + s.uid)) || []
  const sessions = (await tx.get<Session[]>('sessions-' + s.uid)) || []
  const active = new Set(sessions.filter(x => x.until > now).map(x => x.id))
  const keep = entries.filter(x => x.key !== key && x.session !== s.id && active.has(x.session))
  verify(keep.length < 12, 'Слишком много устройств с уведомлениями')
  tx.put(key, { uid: s.uid, session: s.id })
  tx.put('push-' + s.uid, [...keep, { session: s.id, sub, key }])
}
export async function unregisterPush(tx: Tx, s: Session) {
  const entries = (await tx.get<Entry[]>('push-' + s.uid)) || []
  for (const e of entries.filter(x => x.session === s.id)) {
    const owner = await tx.get(e.key)
    if (owner?.uid === s.uid && owner.session === s.id) tx.del(e.key)
  }
  tx.put('push-' + s.uid, entries.filter(x => x.session !== s.id))
}
export async function pushStatus(tx: Tx, s: Session) {
  const entries = (await tx.get<Entry[]>('push-' + s.uid)) || []
  for (const e of entries.filter(x => x.session === s.id)) {
    const owner = await tx.get(e.key)
    if (owner?.uid === s.uid && owner.session === s.id) return true
  }
  return false
}
export async function notifyRoom(db: Store, service: PushService, room: string, sender: string) {
  const targets = await db.run(async tx => {
    const r = await tx.get<Room>('room-' + room)
    if (!r?.members.includes(sender)) return []
    return r.members.filter(uid => uid !== sender)
  })
  const deadline = Date.now() + 45000
  for (let offset = 0; offset < targets.length && Date.now() < deadline; offset += 25) {
    const destinations = await db.run(async tx => {
      const entries = await Promise.all(targets.slice(offset, offset + 25).map(async (uid) => {
        const [pref, records, sessions, suspended] = await Promise.all([tx.get('prefs-' + uid), tx.get<Entry[]>('push-' + uid), tx.get<Session[]>('sessions-' + uid), tx.get('suspended-' + uid)])
        if (suspended || pref?.notify === false || pref?.muted?.includes(room)) return []
        const active = new Set((sessions || []).filter(s => s.until > Date.now()).map(s => s.id))
        return (await Promise.all((records || []).filter(e => active.has(e.session)).map(async entry => {
          const owner = await tx.get(entry.key)
          return owner?.uid === uid && owner.session === entry.session ? { uid, entry } : null
        }))).filter(x => x !== null)
      }))
      return entries.flat()
    })
    for (let i = 0; i < destinations.length; i += 25) await Promise.allSettled(destinations.slice(i, i + 25).map(async ({uid, entry}) => {
      try { await service.send(entry.sub) } catch (error) {
        if ([404, 410].includes((error as {statusCode?: number})?.statusCode || 0)) {
          await db.run(async tx => {
            const owner = await tx.get(entry.key)
            if (owner?.uid !== uid || owner.session !== entry.session) return
            const records = (await tx.get<Entry[]>('push-' + uid)) || []
            tx.put('push-' + uid, records.filter(x => x.key !== entry.key || x.session !== entry.session))
            tx.del(entry.key)
          })
        }
      }
    }))
  }
}
