import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { siteStore } from './db.ts'
export function localStore(path = ':memory:') {
  return siteStore(localD1(path))
}
export function localD1(path = ':memory:') {
  const db = new DatabaseSync(path)
  if (!db.prepare("SELECT name FROM sqlite_master WHERE name='records'").get())
    db.exec(readFileSync('drizzle/0000_skinny_mercury.sql', 'utf8'))
  return {
    prepare(sql: string) {
      const s = db.prepare(sql)
      let args: any[] = []
      return {
        bind(...v: any[]) {
          args = v
          return this
        },
        async first() {
          return s.get(...args)
        },
        async all() {
          return { results: s.all(...args) }
        },
        run() {
          s.run(...args)
        },
      }
    },
    async batch(stmts: any[]) {
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const s of stmts) s.run()
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
