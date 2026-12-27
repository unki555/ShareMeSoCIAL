import { api } from './store'

export const pushSupported = () => window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export async function pushStatus() {
  if (!pushSupported()) return false
  const status = await api('push/status', {})
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = await reg?.pushManager.getSubscription()
  return Boolean(status.active && sub && Notification.permission === 'granted')
}
export async function enablePush() {
  if (!pushSupported()) throw Error('На iPhone сначала добавьте Share на экран «Домой» через Safari. Для уведомлений нужен HTTPS.')
  if (await Notification.requestPermission() !== 'granted') throw Error('Разрешите уведомления в настройках браузера или телефона.')
  const { publicKey } = await api('push/status', {})
  if (!publicKey) throw Error('Push-уведомления пока недоступны на этом сервере')
  await navigator.serviceWorker.register('/share-sw.js', { scope: '/' })
  const reg = await navigator.serviceWorker.ready
  const applicationServerKey = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  let sub = await reg.pushManager.getSubscription()
  if (sub && sub.options.applicationServerKey && JSON.stringify([...new Uint8Array(sub.options.applicationServerKey)]) !== JSON.stringify([...applicationServerKey])) {
    await sub.unsubscribe(); sub = null
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })
  await api('push/subscribe', { subscription: sub.toJSON() })
}
export async function disablePush() {
  await api('push/unsubscribe', {})
  const reg = await navigator.serviceWorker.getRegistration('/')
  await (await reg?.pushManager.getSubscription())?.unsubscribe()
}
