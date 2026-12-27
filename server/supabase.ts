import { collect } from './db.ts'
import type { Store } from './db.ts'

const endpoint = 'https://izspwwrtuxdknvyxubwn.supabase.co/rest/v1/rpc/share_db_v1'
const publishable = 'sb_publishable_fZgp_k1kLAaH-yxLmvBxCg_l9un2Kyv'
export type DBRequest = {
  mode: 'status' | 'activate' | 'seed' | 'read' | 'commit' | 'validate'
  keys?: string[]
  expected?: Record<string, number>
  writes?: Record<string, unknown>
}
export type RPC = (input: DBRequest) => Promise<any>
export function transport(token: string, send: typeof fetch = fetch): RPC {
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error('Share database token missing')
  return async (p_request) => {
    const response = await send(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: publishable, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(14000),
      body: JSON.stringify({ p_token: token, p_request }),
    })
    if (!response.ok) {
      const problem = (await response.json().catch(() => ({}))) as { code?: string }
      if (problem.code === '42501') throw Error('SUPABASE_DENIED')
      if (problem.code === 'PGRST202') throw Error('SUPABASE_SCHEMA')
      if (response.status === 401 || response.status === 403) throw Error('SUPABASE_KEY')
      throw Error('Supabase request ' + response.status)
    }
    const result = await response.json()
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error('Invalid RPC result')
    return result
  }
}

export function postgresStore(call: RPC): Store {
  return {
    async run(fn) {
      for (let attempt = 0; ; attempt++) {
        const expected: Record<string, number> = Object.create(null)
        const found = new Map<string, [number, unknown]>()
        let roundTrips = 0
        let queue = new Set<string>()
        let scheduled: Promise<void> | undefined
        async function flush() {
          const keys = [...queue]
          queue = new Set()
          scheduled = undefined
          roundTrips++
          const rows = await call({ mode: 'read', keys })
          for (const [k, v] of Object.entries(rows)) {
            if (!Array.isArray(v) || v.length !== 2 || !Number.isSafeInteger(v[0]))
              throw Error('Invalid database row')
            if (!found.has(k)) found.set(k, [v[0], v[1]])
          }
        }
        const { result, changes } = await collect(async (k) => {
          if (!found.has(k)) {
            queue.add(k)
            scheduled ??= Promise.resolve().then(flush)
            await scheduled
          }
          const row = found.get(k)
          if (!row) throw Error('Missing database row')
          expected[k] = row[0]
          return row[0] === 0 ? undefined : JSON.stringify(row[1])
        }, fn)
        if (!changes.size && roundTrips <= 1) return result
        const writes = Object.fromEntries(
          [...changes].map(([key, v]) => [key, v === null ? null : JSON.parse(v)]),
        )
        const committed = await call({ mode: changes.size ? 'commit' : 'validate', expected, writes })
        if (committed.ok === true) return result
        if (committed.ok !== false || attempt >= 7) throw Error('Повторите запрос через несколько секунд')
        await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1) + Math.random() * 40))
      }
    },
  }
}
