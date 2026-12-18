import { Capacitor } from '@capacitor/core'
import { isTextbook, textbookItems, type Textbook } from '../content/textbooks'
import type { SavedItem, Session } from '../domain/contracts'
import { parseBook, serializeBook } from '../domain/bookBackup'
import { decodeSession, encodeSession, keyFor, validReadings, upgradeReadings } from './checkpoint'
import { kindOf, openSQLite, pageSize, type Kind, type StorageBackend } from './sqlite'

/** Browser preview only. Native database failures must never silently switch stores. */
export function browserStore(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): StorageBackend {
  const wordsKey = 'ziji.mistakes.v1'
  const inkKey = 'ziji.writing.v1'
  const resumeKey = 'ziji.resume.v1'
  const read = (): SavedItem[] => {
    const items = JSON.parse(storage.getItem(wordsKey) ?? '[]')
    if (!Array.isArray(items)) throw new Error('错字集格式不正确')
    return items.map(({readingVersion,...item}: SavedItem & {readingVersion?:number}) =>
      readingVersion===2 ? item : {...item,readings:upgradeReadings(item.text,item.readings)})
  }
  const write = (items: SavedItem[]) =>
    storage.setItem(wordsKey, JSON.stringify(items.map(item=>({...item,readingVersion:2}))))
  const compare = (a: SavedItem, b: SavedItem) => {
    if (a.createdMs !== b.createdMs) return b.createdMs - a.createdMs
    // Match SQLite's BINARY (UTF-8) ordering for supplementary characters too.
    const left = Array.from(a.text), right = Array.from(b.text)
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
      const delta = left[i]!.codePointAt(0)! - right[i]!.codePointAt(0)!
      if (delta) return delta
    }
    return left.length - right.length
  }
  return {
    async get(text) { return read().find(i => i.text === text) ?? null },
    async all() { return read().sort(compare) },
    async merge(incoming) {
      const items = read()
      const keys = new Set(items.map(item => item.text))
      const before = items.length
      for (const item of incoming) {
        if (keys.has(item.text)) continue
        keys.add(item.text)
        items.push(item)
      }
      // One atomic localStorage write, even for multiple pages.
      if (items.length > before) write(items)
      return items.length - before
    },
    async add(item) {
      const items = read()
      if (items.some(i => i.text === item.text)) return 'exists'
      write([...items, item])
      return 'added'
    },
    async update(item) {
      const items = read()
      const existing = items.find(i => i.text === item.text)
      if (!existing) throw new Error('该记录已移除')
      Object.assign(existing, item, { createdMs: existing.createdMs })
      write(items)
    },
    async remove(text) { write(read().filter(i => i.text !== text)) },
    async list(kind, query, offset) {
      const items = read().filter(i => (kind === 'all' || kindOf(i.text) === kind) &&
        i.text.includes(query)).sort(compare)
      return { total: items.length, items: items.slice(offset, offset + pageSize) }
    },
    async loadInk() { return storage.getItem(inkKey) },
    async saveInk(snapshot) {
      if (snapshot === null) storage.removeItem(inkKey)
      else storage.setItem(inkKey, snapshot)
    },
    async load() { return storage.getItem(resumeKey) },
    async save(snapshot) {
      if (snapshot === null) storage.removeItem(resumeKey)
      else storage.setItem(resumeKey, snapshot)
    },
  }
}

function snapshotItem(item: SavedItem): SavedItem {
  const text = keyFor(item.text)
  if (!validReadings(item.readings, Array.from(text).length) ||
      !Number.isSafeInteger(item.createdMs) || !Number.isSafeInteger(item.updatedMs)) {
    throw new Error('字词记录不完整')
  }
  return { ...item, text, readings: [...item.readings] }
}

export function createDatabase(open: () => Promise<StorageBackend>) {
  let handle: Promise<StorageBackend> | undefined
  let tail: Promise<void> = Promise.resolve()
  let epoch = 0

  function connect() {
    return handle ??= open().catch(error => {
      handle = undefined
      throw error
    })
  }

  // A rejected operation must not poison the queue. Reads wait for prior commits.
  function enqueue<T>(job: (db: StorageBackend) => Promise<T>) {
    const result = tail.then(async () => job(await connect()))
    tail = result.then(() => undefined, () => undefined)
    return result
  }

  return {
    async initDB() { await connect() },
    allItems() { return enqueue(db => db.all()) },
    async exportBook() {
      const items = await enqueue(db => db.all()).catch(() => {
        throw new Error('无法读取错字集，请重试')
      })
      return serializeBook(items)
    },
    async importBook(json: string) {
      const items = parseBook(json)
      const added = await enqueue(db => db.merge(items)).catch(() => {
        throw new Error('无法写入错字集，请检查存储空间后重试')
      })
      return {added, skipped: items.length - added}
    },
    async getItem(text: string) {
      return enqueue(db => db.get(keyFor(text)))
    },
    async addItem(item: SavedItem) {
      const copy = snapshotItem(item)
      return enqueue(db => db.add(copy))
    },
    async updateItem(item: SavedItem) {
      const copy = snapshotItem(item)
      return enqueue(db => db.update(copy))
    },
    async removeItem(text: string) { return enqueue(db => db.remove(keyFor(text))) },
    async listItems(kind: Kind, query: string, offset: number) {
      if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('分页位置无效')
      return enqueue(db => db.list(kind, query.replace(/\s+/gu, ''), offset))
    },
    readInk() { return enqueue(db => db.loadInk()) },
    writeInk(snapshot: string|null) { return enqueue(db => db.saveInk(snapshot)) },
    async readSession(): Promise<Session | null> {
      return enqueue(async db => decodeSession(await db.load()))
    },
    sessionEpoch() { return epoch },
    async writeSession(session: Session | null, capturedEpoch = epoch) {
      if (capturedEpoch !== epoch) return
      if (session === null) epoch++
      const snapshot = encodeSession(session)
      return enqueue(db => db.save(snapshot))
    },
  }
}

export const {
  initDB, allItems, exportBook, importBook, getItem, addItem, updateItem, removeItem, listItems, readInk, writeInk, readSession, writeSession, sessionEpoch,
} = createDatabase(async () => Capacitor.isNativePlatform() ? openSQLite() : browserStore(localStorage))

/** 个人分类和教材共用筛选状态，数据库中仍只存个人字词。 */
export type BookFilter = { filter: Kind | Textbook; search: string; exact: string }

/** 练字和打印使用当前范围内的全部匹配项，包含列表尚未翻到的部分。 */
export async function matchingItems({filter, search, exact}: BookFilter, live: () => boolean) {
  if (isTextbook(filter)) return textbookItems(filter, search)
  if (exact && filter === 'all' && search === exact) {
    const item = await getItem(exact)
    return item ? [item] : []
  }
  const found: SavedItem[] = []
  while (live()) {
    const page = await listItems(filter, search, found.length)
    found.push(...page.items)
    if (found.length >= page.total) break
    if (!page.items.length) throw new Error('列表已变化')
  }
  return found
}
