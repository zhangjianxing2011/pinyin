import type { SavedItem } from '../domain/contracts'
import { migrations, schemaVersion } from './migrations'
import { validReadings, upgradeReadings } from './checkpoint'

export type Kind = 'all' | 'char' | 'phrase'
export const pageSize = 50
export const kindOf = (text: string) => Array.from(text).length === 1 ? 'char' : 'phrase'

export interface StorageBackend {
  get(text: string): Promise<SavedItem | null>
  all(): Promise<SavedItem[]>
  merge(items: SavedItem[]): Promise<number>
  add(item: SavedItem): Promise<'added' | 'exists'>
  update(item: SavedItem): Promise<void>
  remove(text: string): Promise<void>
  list(kind: Kind, query: string, offset: number): Promise<{ items: SavedItem[], total: number }>
  loadInk(): Promise<string|null>
  saveInk(snapshot: string|null): Promise<void>
  load(): Promise<unknown>
  save(snapshot: string | null): Promise<void>
}

type Value = string | number | null
type Row = Record<string, unknown>
export interface SqlDriver {
  query(sql: string, params: Value[]): Promise<{ values?: Row[] }>
  run(sql: string, params: Value[]): Promise<{ changes?: { changes?: number } }>
  executeSet(set: {statement: string, values: Value[]}[], transaction: boolean): Promise<{changes?: {changes?: number}}>
}

function insert(items: SavedItem[]) {
  const placeholders = items.map(() => '(?,?,?,?,?,?,?,?)').join(',')
  return {
    statement: `INSERT INTO mistakes
      (text_key,kind,reading_json,source_word,source_index,created_ms,updated_ms,data_version)
      VALUES ${placeholders} ON CONFLICT(text_key) DO NOTHING`,
    values: items.flatMap(item => [
      item.text, kindOf(item.text), JSON.stringify(item.readings), item.sourceWord,
      item.sourceIndex, item.createdMs, item.updatedMs, '2',
    ]),
  }
}

function decodeItem(row: Row): SavedItem {
  const text = String(row.text_key)
  const size = Array.from(text).length
  let readings: (string | null)[] = Array(size).fill(null)
  try {
    const parsed = JSON.parse(String(row.reading_json))
    if (validReadings(parsed, size)) readings = row.data_version === '1'
      ? upgradeReadings(text,parsed) : parsed
  } catch {
    // Keep the original word available if a legacy reading snapshot is malformed.
  }
  return {
    text, readings,
    sourceWord: row.source_word == null ? null : String(row.source_word),
    sourceIndex: row.source_index == null ? null : Number(row.source_index),
    createdMs: Number(row.created_ms), updatedMs: Number(row.updated_ms),
  }
}

export function createSqlBackend(db: SqlDriver): StorageBackend {
  const rows = async (sql: string, params: Value[]) => {
    const result = await db.query(sql, params)
    if (!Array.isArray(result.values)) throw new Error('无法读取数据库')
    return result.values
  }
  const run = async (sql: string, params: Value[]) =>
    (await db.run(sql, params)).changes?.changes
  const get = async (text: string) => {
    const [row] = await rows('SELECT * FROM mistakes WHERE text_key=?', [text])
    return row ? decodeItem(row) : null
  }
  return {
    get,
    async all() {
      // Limit each native bridge response, holding the database queue for all pages.
      const items: SavedItem[] = []
      const batch = 500
      while (true) {
        const page = await rows('SELECT * FROM mistakes ORDER BY created_ms DESC,text_key ASC LIMIT ? OFFSET ?',
          [batch, items.length])
        items.push(...page.map(decodeItem))
        if (page.length < batch) return items
      }
    },
    async merge(items) {
      if (items.length === 0) return 0
      // 800 bindings per statement fits SQLite's older 999-variable limit.
      // Capacitor wraps the entire set in a single native transaction.
      const set = []
      for (let i = 0; i < items.length; i += 100) set.push(insert(items.slice(i, i + 100)))
      const n = (await db.executeSet(set, true)).changes?.changes
      if (n == null || !Number.isSafeInteger(n) || n < 0 || n > items.length)
        throw new Error('未能确认导入结果')
      return n
    },
    async add(item) {
      const {statement, values} = insert([item])
      const n = await run(statement, values)
      if (n === 1) return 'added'
      if (n === 0 && await get(item.text)) return 'exists'
      throw new Error('未能确认收录结果，请刷新错字集')
    },
    async update(item) {
      const n = await run(
        `UPDATE mistakes SET reading_json=?,source_word=?,source_index=?,updated_ms=?,data_version=?
         WHERE text_key=?`,
        [JSON.stringify(item.readings), item.sourceWord, item.sourceIndex, item.updatedMs, '2', item.text],
      )
      if (n !== 1) throw new Error('未能更新读音，请刷新错字集')
    },
    async remove(text) {
      const n = await run('DELETE FROM mistakes WHERE text_key=?', [text])
      if (n !== 1 && n !== 0) throw new Error('未能确认移除结果')
    },
    async list(kind, query, offset) {
      const filters: string[] = []
      const params: Value[] = []
      if (kind !== 'all') { filters.push('kind=?'); params.push(kind) }
      if (query) { filters.push('instr(text_key,?)>0'); params.push(query) }
      const where = filters.length ? ' WHERE ' + filters.join(' AND ') : ''
      const [count] = await rows('SELECT COUNT(*) AS total FROM mistakes' + where, params)
      const found = await rows(
        'SELECT * FROM mistakes' + where + ' ORDER BY created_ms DESC,text_key ASC LIMIT ? OFFSET ?',
        [...params, pageSize, offset],
      )
      return { total: Number(count?.total ?? 0), items: found.map(decodeItem) }
    },
    async loadInk() {
      const [row] = await rows('SELECT snapshot_json FROM writing_resume WHERE id=1', [])
      return typeof row?.snapshot_json === 'string' ? row.snapshot_json : null
    },
    async saveInk(snapshot) {
      if (snapshot === null) {
        await run('DELETE FROM writing_resume WHERE id=1', [])
      } else {
        const n = await run('INSERT OR REPLACE INTO writing_resume(id,snapshot_json) VALUES(1,?)', [snapshot])
        if (n !== 1) throw new Error('未能保存练字进度')
      }
    },
    async load() {
      const [row] = await rows('SELECT snapshot_json FROM learning_resume WHERE id=1', [])
      return row?.snapshot_json
    },
    async save(snapshot) {
      // A null payload is a tombstone. The revision also advances when clearing.
      const n = await run(
        `INSERT INTO learning_resume(id,revision,snapshot_json,updated_ms) VALUES (1,1,?,?)
         ON CONFLICT(id) DO UPDATE SET revision=revision+1,
           snapshot_json=excluded.snapshot_json,updated_ms=excluded.updated_ms`,
        [snapshot, Date.now()],
      )
      if (n !== 1) throw new Error('未能保存学习进度')
    },
  }
}

const name = 'ziji_literacy'

export async function openSQLite(): Promise<StorageBackend> {
  const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite')
  const sqlite = new SQLiteConnection(CapacitorSQLite)
  // A WebView reload may have left the previous native handle registered.
  await sqlite.checkConnectionsConsistency()
  await sqlite.addUpgradeStatement(name, migrations)
  const db = await sqlite.createConnection(name, false, 'no-encryption', schemaVersion, false)
  try {
    await db.open()
    if ((await db.getVersion()).version !== schemaVersion) {
      throw new Error('数据库版本不兼容，请检查应用版本')
    }
    return createSqlBackend(db)
  } catch (error) {
    await sqlite.closeConnection(name, false).catch(() => undefined)
    throw error
  }
}
