import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { SavedItem, Session } from '../../src/domain/contracts'
import { browserStore, createDatabase } from '../../src/platform/db'
import { migrations, schemaVersion } from '../../src/platform/migrations'
import { sqlStore } from './sqlDriver'
import { maxBookBytes, parseBook, serializeBook } from '../../src/domain/bookBackup'

const cleanup: (() => void)[] = []
afterEach(() => { while (cleanup.length) cleanup.pop()!() })

function open(path = ':memory:') {
  const db = new DatabaseSync(path)
  cleanup.push(() => { if (db.isOpen) db.close() })
  return db
}

// Exercise the same ordered statements as the Android plugin, using real transactions.
function migrate(db: DatabaseSync, steps = migrations) {
  for (const step of steps) {
    const version = db.prepare('PRAGMA user_version').get()!.user_version as number
    if (step.toVersion <= version) continue
    db.exec('BEGIN')
    try {
      for (const sql of step.statements) db.exec(sql)
      db.exec('PRAGMA user_version=' + step.toVersion)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
}

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

function bank(): SavedItem {
  return { text: '银行', readings: ['yín','háng'], sourceWord: null, sourceIndex: null,
    createdMs: 1739000012345, updatedMs: 1739000012345 }
}
function progress(): Session {
  return { text: '人人', index: 1, readings: ['rén','rén'], pinyin: [3,0],
    hanzi: [2,1], channel: 'hanzi', version: 1 }
}

it('两种旧版错字集及学习进度只修正旧的自动注音，保留手选读音和汉字进度', async () => {
  const sql = open()
  migrate(sql)
  const storage = memoryStorage()
  const old = {...bank(), text:'答应', readings:['dā','ying']}
  storage.setItem('ziji.mistakes.v1', JSON.stringify([old]))
  const native = sqlStore(sql)
  await native.add(old)
  sql.exec("UPDATE mistakes SET data_version='1'")
  for (const store of [native, browserStore(storage)]) {
    const db = createDatabase(async()=>store)
    const corrected = {...old, readings:['dā','yìng']}
    expect(await db.getItem('答应')).toEqual(corrected)
    expect((await db.listItems('all','',0)).items).toEqual([corrected])
    await db.updateItem({...old, readings:['dā','yīng']})
    expect((await db.getItem('答应'))?.readings).toEqual(['dā','yīng'])
    const session = {...progress(), text:old.text, readings:old.readings, pinyin:[3,4]}
    await store.save(JSON.stringify({schemaVersion:1, session}))
    expect(await db.readSession()).toEqual({...session, readings:corrected.readings, pinyin:[3,0]})
    await db.writeSession(session)
    expect(await db.readSession()).toEqual(session)
  }
})

for (const backend of ['SQLite', 'browser']) {
  const fresh = () => {
    if (backend === 'browser') {
      const storage = memoryStorage()
      return createDatabase(async () => browserStore(storage))
    }
    const sql = open()
    migrate(sql)
    return createDatabase(async () => sqlStore(sql))
  }

  describe(backend, () => {
    it('跨页备份全部字词，合并保留本机读音、来源和时间，并对文件内重复项去重', async () => {
      const db = fresh()
      const from = {...bank(), text: '行', readings: ['háng'], sourceWord: '银行', sourceIndex: 1}
      const items = Array.from({length: 502}, (_,i) => ({
        ...bank(), text: String.fromCodePoint(0x4e00+i), readings:[null], createdMs: i,
      }))
      const file = serializeBook([bank(), from, ...items, {...from, readings:['xíng']}])
      const local = {...bank(), readings:['yín','xíng'], updatedMs: 1739000012346}
      await db.addItem(local)
      await db.writeSession(progress())
      await db.writeInk('draft')
      expect(await db.importBook('\uFEFF'+file.json)).toEqual({added:503, skipped:2})
      expect(await db.getItem('银行')).toEqual(local)
      expect(await db.getItem('行')).toEqual(from)
      expect(await db.readSession()).toEqual(progress())
      expect(await db.readInk()).toBe('draft')
      const backup = await db.exportBook()
      expect(backup.count).toBe(504)
      expect(parseBook(backup.json)).toContainEqual(items[0])
      expect(await db.importBook(backup.json)).toEqual({added:0, skipped:504})
      const other = fresh()
      expect(await other.importBook(backup.json)).toEqual({added:504, skipped:0})
      expect(await other.exportBook()).toEqual(backup)
    })

    it('导入前校验整个文件，拒绝错位的拼音、时间、来源以及未知文件格式', async () => {
      const db = fresh()
      const empty = await db.exportBook()
      expect(empty.count).toBe(0)
      expect(await db.importBook(empty.json)).toEqual({added:0, skipped:0})
      const base = JSON.parse(empty.json)
      for (const patch of [
        {text:'字 词'}, {text:'a1'}, {text:'字'.repeat(21)}, {readings:['zì']}, {readings:['yín',42]},
        {readings:['','háng']}, {readings:['<script>','xíng']}, {createdMs:-1}, {updatedMs:1.2},
        {sourceWord:'银行',sourceIndex:0}, {sourceIndex:1}, {sourceWord:'银行'},
      ]) {
        const file = JSON.stringify({...base, items:[bank(), {...bank(), ...patch}]})
        await expect(db.importBook(file)).rejects.toThrow('第 2 条')
      }
      for (const file of ['{', 'null', '[]', '{}', JSON.stringify({...base,version:2})])
        await expect(db.importBook(file)).rejects.toThrow()
      expect(await db.exportBook()).toEqual(empty)
    })

    it('serializes 20 concurrent saves and preserves original timestamps on duplicates', async () => {
      const db = fresh()
      const result = await Promise.all(Array.from({ length: 20 }, (_, i) =>
        db.addItem({ ...bank(), text: '　银 行 ', createdMs: bank().createdMs + i })))
      expect(result.filter(v => v === 'added')).toHaveLength(1)
      expect(result.filter(v => v === 'exists')).toHaveLength(19)
      expect(await db.getItem('银行')).toEqual(bank())
    })

    it('retains source and readings until explicit change, supports undo without overwriting a new item', async () => {
      const db = fresh()
      await db.addItem(bank())
      const first = { ...bank(), text: '行', readings: ['háng'], sourceWord: '银行', sourceIndex: 1 }
      const changed = { ...first, readings: ['xíng'], sourceWord: '行走', sourceIndex: 0, updatedMs: first.updatedMs + 1 }
      await db.addItem(first)
      expect(await db.addItem(changed)).toBe('exists')
      expect(await db.getItem('行')).toEqual(first)
      await db.updateItem({ ...changed, createdMs: 1 })
      expect(await db.getItem('行')).toEqual(changed)
      await db.removeItem('行')
      expect(await db.getItem('银行')).toEqual(bank())
      expect(await db.addItem(changed)).toBe('added')
      expect(await db.addItem(first)).toBe('exists')
      expect(await db.getItem('行')).toEqual(changed)
      await db.removeItem('行')
      await expect(db.updateItem(first)).rejects.toThrow()
      expect((await db.listItems('all', '', 0)).total).toBe(1)
    })

    it('paginates equal timestamps, includes supplementary characters and treats queries literally', async () => {
      const db = fresh()
      for (let i = 0; i < 55; i++) {
        await db.addItem({ ...bank(), text: String.fromCodePoint(0x4e00 + i) + '行' })
      }
      await db.addItem({ ...bank(), text: '𠮷', readings: [null] })
      const page = await db.listItems('phrase', '行', 0)
      const tail = await db.listItems('phrase', '行', 50)
      expect(page.total).toBe(55)
      expect(page.items.length).toBe(50)
      expect(new Set([...page.items, ...tail.items].map(i => i.text)).size).toBe(55)
      expect((await db.listItems('char', '', 0)).items[0]!.text).toBe('𠮷')
      expect((await db.listItems('all', "' OR 1=1 --", 0)).total).toBe(0)
      await expect(db.addItem({ ...bank(), text: 'A行' })).rejects.toThrow()
    })

    it('copies progress before enqueue, rejects malformed saves, guards against stale callbacks after clearing', async () => {
      const db = fresh()
      const s = progress()
      const before = db.sessionEpoch()
      const pending = db.writeSession(s)
      s.hanzi[1] = 2
      await pending
      expect(await db.readSession()).toEqual(progress())
      await expect(db.writeSession({ ...s, index: 2 })).rejects.toThrow()
      await Promise.all([db.writeSession(s), db.writeSession(null)])
      await db.writeSession(progress(), before)
      expect(await db.readSession()).toBeNull()
      await db.writeSession(progress())
      expect(await db.readSession()).toEqual(progress())
    })
  })
}

it('第二批写入失败时原子回滚，重复导入可以恢复', async () => {
  const sql = open()
  migrate(sql)
  const db = createDatabase(async () => sqlStore(sql))
  await db.addItem(bank())
  const items = Array.from({length: 101}, (_,i) => ({
    ...bank(), text: String.fromCodePoint(0x4e00+i), readings:[null],
  }))
  const {json} = serializeBook(items)
  sql.exec(`CREATE TRIGGER stop_import BEFORE INSERT ON mistakes WHEN new.text_key='${items[100].text}'
    BEGIN SELECT RAISE(ABORT, 'failure'); END`)
  await expect(db.importBook(json)).rejects.toThrow('无法写入错字集')
  expect(parseBook((await db.exportBook()).json)).toEqual([bank()])
  sql.exec('DROP TRIGGER stop_import')
  expect(await db.importBook(json)).toEqual({added:101, skipped:0})
})

it('备份上限按 UTF-8 字节计算，拒绝超大导入或导出', () => {
  expect(() => parseBook('字'.repeat(Math.ceil(maxBookBytes/3)))).toThrow('8 MB')
  const wide = {...bank(), text:'银'.repeat(20), readings:Array(20).fill('yín')}
  expect(() => serializeBook(Array(30000).fill(wide))).toThrow('8 MB')
})

it('shares initialization, retries after failure and does not poison later writes', async () => {
  let opens = 0
  const storage = memoryStorage()
  const db = createDatabase(async () => {
    if (++opens === 1) throw new Error('open failed')
    return browserStore(storage)
  })
  await expect(db.initDB()).rejects.toThrow('open failed')
  await Promise.all([db.initDB(), db.initDB(), db.initDB()])
  expect(opens).toBe(2)
  const save = storage.setItem
  storage.setItem = () => { throw new Error('full') }
  await expect(db.addItem(bank())).rejects.toThrow('full')
  storage.setItem = save
  expect(await db.addItem(bank())).toBe('added')
})

it('enforces kind and key constraints even when the UI is bypassed', () => {
  const db = open()
  migrate(db)
  const insert = db.prepare("INSERT INTO mistakes VALUES (?,?,'[null]',NULL,NULL,0,0,'1')")
  for (const [key, kind] of [['', 'char'], ['银行', 'char'], ['字', 'phrase'],
    ['字'.repeat(21), 'phrase'], ['用', 'other']]) {
    expect(() => insert.run(key!, kind!)).toThrow()
  }
  insert.run('行', 'char')
  expect(() => insert.run('行', 'char')).toThrow()
})

it('recovers after a missing write acknowledgment without duplicating the committed item', async () => {
  const db = open()
  migrate(db)
  const backend = sqlStore(db)
  const interrupted = createDatabase(async () => ({
    ...backend,
    async add(item) {
      await backend.add(item)
      throw new Error('lost acknowledgment')
    },
  }))
  await expect(interrupted.addItem(bank())).rejects.toThrow('lost acknowledgment')
  const restarted = createDatabase(async () => sqlStore(db))
  expect(await restarted.getItem('银行')).toEqual(bank())
  expect(await restarted.addItem(bank())).toBe('exists')
  expect((await restarted.listItems('all', '', 0)).total).toBe(1)
})

it('upgrades a file database, rolls back failed DDL and restarts with the last full snapshot', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ziji-db-'))
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'app.sqlite')
  const old = open(path)
  migrate(old, migrations.slice(0, 1))
  await sqlStore(old).add(bank())
  old.close()

  const upgraded = open(path)
  expect(() => migrate(upgraded, [{
    toVersion: 2, statements: [...migrations[1]!.statements, 'INVALID SQL'],
  }])).toThrow()
  expect(upgraded.prepare('PRAGMA user_version').get()!.user_version).toBe(1)
  expect(upgraded.prepare("SELECT name FROM sqlite_master WHERE name='learning_resume'").get()).toBeUndefined()
  migrate(upgraded)
  const db = createDatabase(async () => sqlStore(upgraded))
  expect(await db.getItem('银行')).toEqual(bank())
  await db.writeSession(progress())
  upgraded.close()

  const next = open(path)
  expect(next.prepare('PRAGMA user_version').get()!.user_version).toBe(schemaVersion)
  const resumed = createDatabase(async () => sqlStore(next))
  expect(await resumed.readSession()).toEqual(progress())
  next.exec("UPDATE learning_resume SET snapshot_json='bad json'")
  expect(await resumed.readSession()).toBeNull()
  await resumed.writeSession(null)
  expect(next.prepare('SELECT revision FROM learning_resume').get()!.revision).toBe(2)
  expect(await resumed.getItem('银行')).toEqual(bank())
})

it('升级 v2 后逐笔保存并独立清除练字进度，保留错字集和学习页进度', async () => {
  const sql = open()
  migrate(sql, migrations.slice(0, 2))
  const db = createDatabase(async () => sqlStore(sql))
  await db.addItem(bank())
  await db.writeSession(progress())
  migrate(sql)
  expect(await db.readInk()).toBeNull()
  await Promise.all([db.writeInk('first'), db.writeInk('second')])
  const reopened = createDatabase(async () => sqlStore(sql))
  expect(await reopened.readInk()).toBe('second')
  await reopened.writeInk(null)
  expect(await reopened.readInk()).toBeNull()
  expect(await reopened.getItem('银行')).toEqual(bank())
  expect(await reopened.readSession()).toEqual(progress())
})
