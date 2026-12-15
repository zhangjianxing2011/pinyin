import { randomUUID } from 'node:crypto'
import { unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import type { SavedItem } from '../../src/domain/contracts'
import { createDatabase } from '../../src/platform/db'
import { migrations } from '../../src/platform/migrations'
import { createSqlBackend, pageSize } from '../../src/platform/sqlite'

// This measures the app queue, SQL, result decoding and duplicate confirmation
// on a host SQLite file. It excludes Capacitor, Android storage and UI rendering.
function item(i: number): SavedItem {
  // The synthetic second character never contains 行, so 1% of the rows match.
  return {
    text: (i % 100 === 0 ? '行' : '图') + String.fromCodePoint(0x4e00 + i),
    readings: [i % 100 === 0 ? 'xíng' : 'tú', null],
    sourceWord: null, sourceIndex: null,
    createdMs: 1700000000000 + i, updatedMs: 1700000000000 + i,
  }
}

function stats(samples: number[]) {
  const sorted = [...samples].sort((a,b) => a - b)
  const rank = (p: number) => Number(sorted[Math.ceil(p * sorted.length) - 1]!.toFixed(3))
  return { p50: rank(.50), p95: rank(.95), max: rank(1) }
}

test('10,000 SQLite records: substring first page and duplicate save', async () => {
  const filename = join(tmpdir(), 'ziji-benchmark-' + randomUUID() + '.sqlite')
  const sql = new DatabaseSync(filename)
  try {
    for (const step of migrations) for (const statement of step.statements) sql.exec(statement)
    const db = createDatabase(async () => createSqlBackend({
      async query(statement, params) {
        return { values: sql.prepare(statement).all(...params) }
      },
      async run(statement, params) {
        return { changes: { changes: Number(sql.prepare(statement).run(...params).changes) } }
      },
    }))
    await db.initDB()
    sql.exec('BEGIN')
    for (let i = 0; i < 10_000; i++) {
      if (await db.addItem(item(i)) !== 'added') throw new Error('Seed collision at ' + i)
    }
    sql.exec('COMMIT')

    const searchMs: number[] = []
    const duplicateMs: number[] = []
    const warmups = 5, measured = 30
    for (let i = 0; i < warmups + measured; i++) {
      const started = performance.now()
      const firstPage = await db.listItems('all', '行', 0)
      const search = performance.now() - started
      expect(firstPage.total).toBe(100)
      expect(firstPage.items).toHaveLength(pageSize)
      expect(firstPage.items[0]).toEqual(item(9900))
      expect(firstPage.items.at(-1)).toEqual(item(9900 - 100 * (pageSize - 1)))

      const original = item(i * 100)
      const changed = { ...original, createdMs: original.createdMs + 50_000, readings: ['háng', null] }
      const beforeSave = performance.now()
      const result = await db.addItem(changed)
      const duplicate = performance.now() - beforeSave
      expect(result).toBe('exists')
      expect(await db.getItem(original.text)).toEqual(original)
      if (i >= warmups) {
        searchMs.push(search)
        duplicateMs.push(duplicate)
      }
    }
    expect((await db.listItems('all', '', 0)).total).toBe(10_000)
    // No host-dependent timing assertion. Run in isolation for comparable results.
    console.log(JSON.stringify({
      node: process.version, sqlite: process.versions.sqlite, platform: process.platform,
      rows: 10_000, matches: 100, pageSize, warmups, measured, unit: 'ms',
      firstPage: stats(searchMs), duplicate: stats(duplicateMs),
    }))
  } finally {
    sql.close()
    unlinkSync(filename)
  }
}, 30_000)
