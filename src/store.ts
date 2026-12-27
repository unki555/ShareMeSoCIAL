import { useEffect, useRef, useState } from 'react'
import type { Command, Data } from './model'
import { who } from './model'
export async function api(path: string, body?: object) {
  let init: RequestInit = { cache: 'no-store', credentials: 'same-origin' }
  if (body) {
    init.method = 'POST'
    const command = body as { op?: string; msg?: { file?: { url: string } } }
    const attachment = command.msg?.file
    if (
      path === 'action' &&
      command.op === 'send' &&
      attachment &&
      attachment.url.length > 3900000 &&
      attachment.url.startsWith('data:')
    ) {
      const data = new FormData()
      const blob = await (await fetch(attachment.url)).blob()
      data.set('attachment', blob, 'upload')
      data.set(
        'command',
        JSON.stringify({ ...command, msg: { ...command.msg, file: { ...attachment, url: '' } } }),
      )
      init.body = data
    } else {
      init.headers = { 'Content-Type': 'application/json' }
      init.body = JSON.stringify(body)
    }
  }
  const r = await fetch('/api/' + path, init)
  if (r.status === 413) throw Error('Размер файла превышает лимит сервера.')
  if (!r.headers.get('content-type')?.includes('application/json'))
    throw Error('Сервер не вернул данные Share. Проверьте маршрут /api/health на Vercel.')
  const obj = await r.json()
  if (!r.ok) throw Error(obj.error || 'Ошибка соединения')
  return obj
}
export function local<T>(k: string, def: T): T {
  try {
    return JSON.parse(localStorage.getItem('share-' + k) ?? 'null') ?? def
  } catch {
    return def
  }
}
export function save(k: string, v: unknown) {
  try {
    localStorage.setItem('share-' + k, JSON.stringify(v))
  } catch {}
}
export type UserState = { me: string; data: Data; version: number }
export async function loadUser(): Promise<UserState | null> {
  return api('sync')
}
export function useSession(initial: UserState, signOut: () => void, toast: (msg: string) => void) {
  const [state, set] = useState(initial),
    [typing, type] = useState<Record<string, string>>({}),
    [offline, down] = useState(false)
  const current = useRef(state),
    alive = useRef(true)
  function change(next: UserState) {
    if (!alive.current || next.me !== initial.me || !next.data || next.version < current.current.version)
      return
    set(next)
    current.current = next
  }
  useEffect(() => {
    alive.current = true
    let busy = false
    async function tick() {
      if (busy || document.hidden) return
      busy = true
      try {
        const next = await api('sync?v=' + current.current.version)
        if (!alive.current) return
        if (next?.me !== initial.me) {
          signOut()
          return
        }
        change(next)
        type(next.typing || {})
        down(false)
      } catch {
        down(true)
      } finally {
        busy = false
      }
    }
    const timer = window.setInterval(tick, 2100)
    document.addEventListener('visibilitychange', tick)
    return () => {
      alive.current = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  async function request(path: string, body: object): Promise<string | false> {
    try {
      const result = await api(path, body)
      change(result)
      return result.id || 'ok'
    } catch (e) {
      toast((e as Error).message)
      return false
    }
  }
  return {
    data: state.data,
    me: state.me,
    run: (cmd: Command) => request('action', cmd),
    request,
    typing,
    offline,
    person: (id: string) => who(state.data, id),
  }
}
