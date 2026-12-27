import { siteStore } from './db.ts'
import type { D1, Store } from './db.ts'
import { postgresStore } from './supabase.ts'
import type { RPC } from './supabase.ts'

export type Backend = { store: Store; name: 'Supabase' | 'D1'; pending?: boolean }
export async function connect(db: D1, call: RPC): Promise<Backend> {
  const marker = await db.prepare("SELECT value FROM records WHERE id='!supabase'").first()
  const target: Backend = { store: postgresStore(call), name: 'Supabase' }
  if (marker?.value === 'active') return target
  let status
  try {
    status = await call({ mode: 'status' })
  } catch (e) {
    if (marker) throw e
    return { store: siteStore(db), name: 'D1' }
  }
  if (status.pending && !marker) return { store: siteStore(db), name: 'D1', pending: true }
  if (typeof status.ready !== 'boolean') throw Error('Supabase unavailable')
  if (!marker) {
    if (status.ready) throw Error('Separate installation detected')
    await db.batch([
      db.prepare(
        "INSERT INTO records(id,value,revision) VALUES('!supabase','locked',0) ON CONFLICT(id) DO NOTHING",
      ),
    ])
  }
  if (!status.ready) {
    let last = ''
    for (;;) {
      const step = db
        .prepare("SELECT id,value FROM records WHERE id>? AND id NOT LIKE '!%' ORDER BY id LIMIT 12")
        .bind(last) as any
      const { results } = (await step.all()) as { results: Array<{ id: string; value: string }> }
      if (!results.length) break
      const writes: Record<string, unknown> = Object.create(null)
      for (const row of results) {
        last = row.id
        const v = JSON.parse(row.value)
        if (/^(limit|typing|signals|pair|story|session)-/.test(row.id) && v.until < Date.now()) continue
        writes[row.id] = v
      }
      if (Object.keys(writes).length) {
        const ack = await call({ mode: 'seed', writes })
        if (ack.ready) break
        if (!ack.ok) throw Error('Import rejected')
      }
    }
    if (!(await call({ mode: 'activate' })).ready) throw Error('Activation failed')
  }
  await db.batch([db.prepare("UPDATE records SET value='active' WHERE id='!supabase'")])
  return target
}
