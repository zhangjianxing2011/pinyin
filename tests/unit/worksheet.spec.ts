import { expect, test } from 'vitest'
import type { SavedItem } from '../../src/domain/contracts'
import { layoutPinyin, rules } from '../../src/domain/pinyinLayout'
import { upgradeReadings } from '../../src/platform/checkpoint'
import { makeSheets, type Command } from '../../src/domain/worksheet'

function item(text: string, ...readings: SavedItem['readings']): SavedItem {
  return { text, readings, createdMs: 1, updatedMs: 1, sourceWord: null, sourceIndex: null }
}
const bank = item('银行', 'yín', 'háng')
const fullRow = item('银'.repeat(9), ...Array(9).fill('yín'))
const samples = (page: Command[]) => page.filter(c => c.kind === 'text').filter(c => c.y > 25 && c.y < 277)
const strokes = (page: Command[]) => page.filter(c => c.kind === 'path')
const pathData = (reading: string) => layoutPinyin(reading)!.parts.map(p => p.d)
const grids = (page: Command[]) => page.filter(c => c.kind === 'line').filter(c => c.y > 25)
const modes = ['hanzi', 'pinyin', 'both'] as const

test('旧错字集里的答应在两种拼音打印模式下都保留第四声', () => {
  const answer = item('答应', ...upgradeReadings('答应', ['dā','ying']))
  for (const mode of ['pinyin','both'] as const) {
    const [page] = makeSheets([answer],mode)
    expect(strokes(page).map(c=>c.d)).toEqual([...pathData('dā'),...pathData('yìng')])
  }
})

test('空集合不生成空白页', () => {
  expect(makeSheets([], 'both')).toEqual([])
})

test('三种模式的分页和格线一致，每页七行，每行四线三格与九个田字格', () => {
  const words = [...Array(7).fill(fullRow), bank]
  const reference = makeSheets(words, 'both').map(grids)
  expect(reference).toHaveLength(2)
  for (const mode of modes) expect(makeSheets(words, mode).map(grids)).toEqual(reference)
  for (const lines of reference) {
    expect(lines).toHaveLength(7 * 26)
    for (let i = 0; i < 7; i++) {
      const row = lines.slice(i * 26, (i + 1) * 26)
      const horizontal = row.filter(l => l.y === l.y2 && !l.dash).sort((a, b) => a.y - b.y)
      expect(horizontal).toHaveLength(6)
      if (i === 0) expect(horizontal[0].y).toBeCloseTo(26)
      for (let j = 1; j < 4; j++) expect(horizontal[j].y - horizontal[j - 1].y).toBeCloseTo(2.7)
      expect(horizontal[4].y).toBeGreaterThan(horizontal[3].y)
      expect(horizontal[5].y - horizontal[4].y).toBeCloseTo(20)
      expect(row.filter(l => l.dash)).toHaveLength(10)
      expect(row.filter(l => l.x === l.x2 && !l.dash).map(l => l.x))
        .toEqual([15, 35, 55, 75, 95, 115, 135, 155, 175, 195])
    }
  }
})

test('仅汉字从首格开始，词间空一格，放不下的成语整体换行并可再容纳一个四字词', () => {
  const [page] = makeSheets([
    item('还钱', 'huán', 'qián'), item('快乐', 'kuài', 'lè'),
    item('画龙点睛', 'huà', 'lóng', 'diǎn', 'jīng'), item('一心一意', 'yī', 'xīn', 'yī', 'yì'),
    item('银', 'yín'),
  ], 'hanzi')
  expect(strokes(page)).toHaveLength(0)
  const body = samples(page)
  const rows = [...new Set(body.map(c => c.y))]
  expect(rows.map(y => body.filter(c => c.y === y).map(c => c.text).join('')))
    .toEqual(['还钱快乐', '画龙点睛一心一意', '银'])
  expect(body.map(c => c.x)).toEqual([25, 45, 85, 105, 25, 45, 65, 85, 125, 145, 165, 185, 25])
})

test('仅拼音与组合版的多音字读音、位置一致，单字与词组都只隔一格', () => {
  const words = [bank, item('行', 'xíng'), item('行走', 'xíng', 'zǒu')]
  const [py] = makeSheets(words, 'pinyin')
  const [both] = makeSheets(words, 'both')
  expect(samples(py)).toHaveLength(0)
  expect(strokes(py)).toEqual(strokes(both))
  const body = samples(both)
  expect(body.map(c => c.text).join('')).toBe('银行行行走')
  expect(body.map(c => c.x)).toEqual([25, 45, 85, 125, 145])
  expect(new Set(body.map(c => c.y)).size).toBe(1)
  const paths = strokes(both)
  let offset = 0
  words.flatMap(w => w.readings).forEach((reading, i) => {
    const layout = layoutPinyin(reading!)!
    const first = paths[offset]
    const center = first.x + (layout.viewWidth / 2 - layout.parts[0].x) * first.scale
    expect(center).toBeCloseTo(body[i].x)
    expect(paths.slice(offset, offset + layout.parts.length).map(c => c.d)).toEqual(pathData(reading!))
    offset += layout.parts.length
  })
  expect(offset).toBe(paths.length)
})

test('组合版按码点对齐，缺音留空，无轨迹的读音以文字回退', () => {
  const [page] = makeSheets([item('𠮷银诶', null, 'yín', 'ô')], 'both')
  const body = samples(page)
  expect(body.map(c => [c.text, c.x])).toEqual([['ô', 65], ['𠮷', 25], ['银', 45], ['诶', 65]])
  expect(strokes(page).map(c => c.d)).toEqual(pathData('yín'))
  const stem = strokes(page).find(c => c.d === 'M15 113 V195')!
  expect(stem.x + 15 * stem.scale).toBeCloseTo(45)
  expect(stem.y).toBeLessThan(body[2].y)
})

test('长音节与普通音节共享缩放比，格线与书写轨迹重合，左右留白', () => {
  const [page] = makeSheets([item('庄家', 'zhuāng', 'jiā')], 'both')
  const paths = strokes(page)
  const lines = grids(page).slice(0, 4)
  const scale = paths[0].scale
  expect(paths.every(c => c.scale === scale)).toBe(true)
  rules.forEach((r, i) => expect(paths[0].y + scale * r).toBeCloseTo(lines[i].y))
  const first = paths.slice(0, pathData('zhuāng').length)
  expect(first[0].x).toBeGreaterThan(15)
  expect(Math.max(...first.map(c => c.x + 89 * scale))).toBeLessThan(35)
})

test.each(modes)('%s 九格满行恰好七行不多分页，末行仍能容纳最后一词', mode => {
  const full = Array(7).fill(fullRow)
  expect(makeSheets(full, mode)).toHaveLength(1)
  expect(makeSheets([...full, bank], mode)).toHaveLength(2)
  const singles = Array(35).fill(item('银', 'yín'))
  expect(makeSheets(singles, mode)).toHaveLength(1)
  expect(makeSheets([...singles, bank], mode)).toHaveLength(2)
})

test.each(modes)('%s 超长词完整移至下一页，每九字换行，续行余格可接新词', mode => {
  const long = item('银'.repeat(20), ...Array(20).fill('yín'))
  const pages = makeSheets([...Array(5).fill(fullRow), long, item('银', 'yín')], mode)
  expect(pages).toHaveLength(2)
  expect(pages[1].at(-1)).toMatchObject({ text: '第 2 页 / 共 2 页' })
  const centers = [...Array.from({ length: 20 }, (_, i) => 25 + i % 9 * 20), 85]
  if (mode !== 'hanzi') {
    const paths = strokes(pages[1])
    expect(paths.map(c => c.d)).toEqual(Array(21).fill(pathData('yín')).flat())
    const stems = paths.filter(c => c.d === 'M15 113 V195')
    stems.forEach((c, i) => expect(c.x + 15 * c.scale).toBeCloseTo(centers[i]))
    expect(new Set(stems.map(c => c.y)).size).toBe(3)
  }
  if (mode !== 'pinyin') {
    expect(samples(pages[1]).map(c => c.x)).toEqual(centers)
    expect(new Set(samples(pages[1]).map(c => c.y)).size).toBe(3)
  }
  for (const c of pages.flat()) {
    expect(c.x).toBeGreaterThanOrEqual(15)
    expect(c.x).toBeLessThanOrEqual(195)
    expect(c.y).toBeGreaterThanOrEqual(12)
    expect(c.y).toBeLessThanOrEqual(285)
  }
})
