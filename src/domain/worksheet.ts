import type { SavedItem } from './contracts'
import { layoutPinyin, PEN_WIDTH, rules } from './pinyinLayout'

export type PrintMode = 'hanzi' | 'pinyin' | 'both'

// A4 portrait. Positions and dimensions are millimetres. Path data and pen
// width use the writing player's local coordinates before uniform scaling.
type Point = { x: number; y: number; color: string }
export type Command = Point & (
  | { kind: 'line'; x2: number; y2: number; width: number; dash?: number }
  | { kind: 'text'; text: string; size: number; align: 'left' | 'center' | 'right' }
  | { kind: 'path'; d: string; scale: number; width: number }
)

const left = 15, right = 195, top = 26, bottom = 276
const ink = '#1c302e', grid = '#667b77', guide = '#94a5a1'
const labels = { hanzi: '汉字', pinyin: '拼音', both: '拼音与汉字' }
const rows = 7, cell = 20, gap = 2.7
const columns = (right - left) / cell
const sampleCenter = (i: number) => left + (i + 0.5) * cell
const rowHeight = gap * 3 + 1.5 + cell
const pitch = (bottom - top - rowHeight) / (rows - 1)

function line(x: number, y: number, x2: number, y2: number, width = 0.26, color = grid, dash?: number): Command {
  return { kind: 'line', x, y, x2, y2, width, color, dash }
}
function text(value: string, x: number, y: number, size: number, align: 'left' | 'center' | 'right' = 'center', color = ink): Command {
  return { kind: 'text', text: value, x, y, size, align, color }
}

// A null cell separates two entries. A missing reading still occupies a cell.
type Row = ({ char: string; reading: string | null } | null)[]

function hanziRow(page: Command[], row: Row, y: number) {
  page.push(line(left, y, right, y), line(left, y + cell, right, y + cell),
    line(left, y + 10, right, y + 10, 0.19, guide, 1))
  for (let x = left; x < right; x += cell) {
    page.push(line(x, y, x, y + cell), line(x + 10, y, x + 10, y + cell, 0.19, guide, 1))
  }
  page.push(line(right, y, right, y + cell))
  row.forEach((slot, i) => {
    if (slot) page.push(text(slot.char, sampleCenter(i), y + 10, 15))
  })
}

function pinyinRow(page: Command[], readings: SavedItem['readings'], y: number, showReading: boolean) {
  const layouts = readings.map(r => r ? layoutPinyin(r) : null)
  // Exclude the player's symmetrical screen padding. Scale the entire row
  // together so even a long final follows exactly the same four rules.
  const widest = Math.max(1, ...layouts.map(l => l ? l.viewWidth - 2 * l.parts[0].x : 0))
  const scale = Math.min(gap / (rules[1] - rules[0]), (cell - 2) / widest)
  const origin = y + gap * 1.5 - (rules[0] + rules[3]) * scale / 2
  rules.forEach((rule, i) => {
    const yy = origin + rule * scale
    page.push(line(left, yy, right, yy, 0.22, i === 0 || i === 3 ? guide : grid))
  })
  if (!showReading) return
  layouts.forEach((layout, i) => {
    const center = sampleCenter(i)
    if (!layout) {
      const reading = readings[i]
      if (reading) page.push(text(reading, center, y + gap * 1.5, Math.min(gap * 1.6, (cell - 2) / reading.length)))
      return
    }
    for (const part of layout.parts) {
      page.push({ kind: 'path', d: part.d, x: center + (part.x - layout.viewWidth / 2) * scale,
        y: origin + part.y * scale, color: ink, scale, width: PEN_WIDTH })
    }
  })
}

export function makeSheets(items: SavedItem[], mode: PrintMode): Command[][] {
  const pages: Row[][] = []
  for (const item of items) {
    const word = Array.from(item.text, (char, i) => ({ char, reading: item.readings[i] ?? null }))
    let current = pages.at(-1)
    const last = current?.at(-1)
    if (last && last.length + 1 + word.length <= columns) {
      last.push(null, ...word)
      continue
    }
    // Start a new row without a separator. Only oversized entries wrap.
    const count = Math.ceil(word.length / columns)
    // The longest accepted entry has 20 characters and fits on one sheet.
    if (!current || current.length + count > rows) {
      current = []
      pages.push(current)
    }
    for (let i = 0; i < word.length; i += columns) {
      current.push(word.slice(i, i + columns))
    }
  }

  return pages.map((entries, index) => {
    const page: Command[] = [
      text('错字练习', left, 15, 7, 'left'),
      text('姓名', 93, 16, 4, 'left'), line(104, 18, 136, 18),
      text('日期', 148, 16, 4, 'left'), line(159, 18, right, 18),
    ]
    // Keep unused rows for handwriting practice, including the final sheet.
    for (let i = 0; i < rows; i++) {
      const y = top + i * pitch
      const row = entries[i] ?? []
      pinyinRow(page, row.map(slot => slot?.reading ?? null), y, mode !== 'hanzi')
      hanziRow(page, mode === 'pinyin' ? [] : row, y + rowHeight - cell)
    }
    page.push(text('字记 · ' + labels[mode], left, 284, 3.5, 'left', grid),
      text(`第 ${index + 1} 页 / 共 ${pages.length} 页`, right, 284, 3.5, 'right', grid))
    return page
  })
}
