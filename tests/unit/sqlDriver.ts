import type { DatabaseSync } from 'node:sqlite'
import { createSqlBackend } from '../../src/platform/sqlite'

export function sqlStore(db: DatabaseSync) {
  return createSqlBackend({
    async query(sql, params) { return { values: db.prepare(sql).all(...params) } },
    async run(sql, params) {
      return { changes: { changes: Number(db.prepare(sql).run(...params).changes) } }
    },
    async executeSet(set, transaction) {
      if (!transaction) throw new Error('Backup merge requires a transaction')
      db.exec('BEGIN')
      try {
        let changes = 0
        for (const {statement, values} of set) changes += Number(db.prepare(statement).run(...values).changes)
        db.exec('COMMIT')
        return { changes: { changes } }
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  })
}
