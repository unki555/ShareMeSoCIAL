export type Tx = {
  get: <T = any>(k: string) => Promise<T | undefined>
  put: (k: string, v: unknown) => void
  del: (k: string) => void
}
export type Store = { run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> }
export async function collect<T>(
  read: (k: string) => Promise<string | undefined>,
  fn: (tx: Tx) => Promise<T>,
) {
  const changes = new Map<string, string | null>(),
    cache = new Map<string, Promise<string | undefined>>()
  async function get<T>(k: string): Promise<T | undefined> {
    if (!changes.has(k) && !cache.has(k)) cache.set(k, read(k))
    const s = changes.has(k) ? changes.get(k) : await cache.get(k)
    return s ? JSON.parse(s) : undefined
  }
  const result = await fn({
    get,
    put: (k, v) => changes.set(k, JSON.stringify(v)),
    del: (k) => changes.set(k, null),
  })
  return { result, changes }
}
interface Statement {
  bind(...x: any[]): Statement
  first(): Promise<any>
}
export interface D1 {
  prepare(sql: string): Statement
  batch(s: Statement[]): Promise<any>
}
export function siteStore(db: D1): Store {
  return {
    async run(fn) {
      for (let attempt = 0; ; attempt++) {
        const rev = async () =>
          Number((await db.prepare("SELECT revision FROM records WHERE id='!rev'").first())?.revision || 0)
        const stamp = await rev()
        const { result, changes } = await collect(
          async (k) => (await db.prepare('SELECT value FROM records WHERE id=?').bind(k).first())?.value,
          fn,
        )
        if (!changes.size) {
          if ((await rev()) !== stamp && attempt < 6) continue
          return result
        }
        const stmts = [
          db
            .prepare(
              "INSERT INTO records(id,value,revision) VALUES('!rev','',CASE WHEN EXISTS (SELECT 1 FROM records WHERE id='!supabase') THEN NULL ELSE 1 END) ON CONFLICT(id) DO UPDATE SET revision=CASE WHEN revision=? AND NOT EXISTS (SELECT 1 FROM records WHERE id='!supabase') THEN revision+1 ELSE NULL END",
            )
            .bind(stamp),
        ]
        for (const [k, v] of changes)
          stmts.push(
            v === null
              ? db.prepare('DELETE FROM records WHERE id=?').bind(k)
              : db
                  .prepare(
                    'INSERT INTO records(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
                  )
                  .bind(k, v),
          )
        try {
          await db.batch(stmts)
          return result
        } catch (e) {
          if (attempt >= 6 || (await rev()) === stamp) throw e
        }
      }
    },
  }
}
