import { describe, expect, test } from 'vitest'
import { layoutPinyin, PEN_WIDTH, rules } from '../../src/domain/pinyinLayout'
import { parseSyllable } from '../../src/domain/syllable'
import { readSlots } from '../../src/domain/reading'
import paths from '../../src/content/pinyinPaths.json'
import examples from '../fixtures/syllables.json'

describe('拼音四线三格', () => {
  test('27 个自绘字形、分笔和调号锚点', () => {
    expect(Object.keys(paths.letters)).toEqual(Array.from('abcdefghijklmnopqrstuvwxyzü'))
    for (const [letter, glyph] of Object.entries(paths.letters)) {
      expect(glyph.anchor).toBeGreaterThan(0)
      expect(glyph.anchor).toBeLessThan(glyph.width)
      expect(glyph.strokes.length).toBeGreaterThan(0)
      expect(layoutPinyin(letter)?.parts.map(p => p.d)).toEqual(
        expect.arrayContaining(glyph.strokes),
      )
    }
  })
  test('上格和下格', () => {
    expect(rules).toEqual([16, 108, 200, 292])
    // Inspect stroke endpoints independently of the control points of each curve.
    const endY = (c: 'b' | 'd' | 'y' | 'g') =>
      paths.letters[c].strokes.flatMap(d => Array.from(
        d.matchAll(/[MLVCQ]([0-9 .-]+)/g), m => Number(m[1].trim().split(' ').at(-1)),
      ))
    for (const c of ['b', 'd'] as const) {
      expect(Math.min(...endY(c))).toBeGreaterThan(rules[0])
      expect(Math.min(...endY(c))).toBeLessThan(rules[1])
    }
    for (const c of ['y', 'g'] as const) {
      expect(Math.max(...endY(c))).toBeGreaterThan(rules[2])
      expect(Math.max(...endY(c))).toBeLessThan(rules[3])
    }
  })
  test('银、银行与行走的实际注音对应到四线格', () => {
    for (const [query, expected] of [['银', 'yín'], ['银行', 'yín'], ['行走', 'xíng']]) {
      const reading = readSlots(query)[0].reading!
      expect(reading).toBe(expected)
      const grid = layoutPinyin(reading)!
      expect(grid.markedAt).toBe(1)
      expect(grid.letters[grid.markedAt]).toBe('i')
      expect(grid.tone).toBe(2)
      expect(grid.parts.some(p => p.kind === 'dot')).toBe(false)
    }
  })
  test.each(['yīn','yín','yǐn','yìn'])('%s 的竖笔与四线格居中，调号中心对齐竖笔',value=>{
    const {parts,viewWidth}=layoutPinyin(value)!
    const stem=parts.find(part=>part.letter===1 && part.kind==='body')!
    const stemX=stem.x+Number(/^M([0-9.]+)/.exec(stem.d)![1])
    const tone=parts.at(-1)!
    const left=parts[1].x+Number(/^M([0-9.]+)/.exec(parts[1].d)![1])
    const right=parts[3].x+Number(/^M([0-9.]+)/.exec(parts[3].d)![1])
    expect(stemX).toBe(viewWidth/2)
    expect(tone.x).toBe(stemX)
    expect(stemX-left).toBe(right-stemX)
    expect(tone.y).toBe(78)
  })
  test.each(['yīn', 'yín', 'yǐn', 'yìn', 'xíng', 'lí', 'tí', 'píng', 'jí', 'huí', 'shuǐ', 'jì'])('%s 的调号在 i 的竖笔正上方，不延伸到相邻字母', value => {
    const { parts, markedAt, letters } = layoutPinyin(value)!
    expect(letters[markedAt]).toBe('i')
    const stem = parts.find(p => p.kind === 'body' && p.letter === markedAt)!
    const mark = parts.at(-1)!
    expect(mark.kind).toBe('tone')
    expect(parts.some(p => p.kind === 'dot' && p.letter === markedAt)).toBe(false)
    // Compare the drawing coordinates, not just the anchor metadata.
    const stemX = stem.x + Number(/^M(-?[\d.]+)/.exec(stem.d)![1])
    const xs = [...mark.d.matchAll(/[MLH](-?[\d.]+)/g)].map(m => mark.x + Number(m[1]))
    const left = Math.min(...xs), right = Math.max(...xs)
    expect((left + right) / 2).toBe(stemX)
    // Both diagonal accents fit the i even with the round stroke caps.
    const inset = /[íì]/.test(value) ? PEN_WIDTH / 2 : 0
    expect(left - inset).toBeGreaterThanOrEqual(stem.x)
    expect(right + inset).toBeLessThanOrEqual(stem.x + paths.letters.i.width)
    expect(mark.y).toBeGreaterThan(rules[1] - 42)
    expect(mark.y).toBeLessThan(rules[1] - 22)
  })
  test.each(['niú', 'jiā', 'jiě', 'qiú', 'piào', 'xiōng', 'guī', 'shuǐ', 'duì', 'òu', 'nüè', 'nǚ'])('%s 遵循韵母标调规则', value => {
    const { letters, markedAt, parts } = layoutPinyin(value)!
    const expected = letters.includes('a') ? letters.indexOf('a')
      : letters.includes('e') ? letters.indexOf('e')
      : letters.join('').includes('ou') ? letters.indexOf('o')
      : Math.max(...Array.from('iouü', vowel => letters.lastIndexOf(vowel)))
    expect(markedAt).toBe(expected)
    expect(parts.at(-1)?.letter).toBe(expected)
    for (const [i, letter] of letters.entries()) {
      if (letter === 'i' || letter === 'ü') {
        const count = letter === 'ü' ? 2 : i === expected ? 0 : 1
        expect(parts.filter(p => p.kind === 'dot' && p.letter === i)).toHaveLength(count)
      }
    }
  })
  test.each(examples)('$marked 的点、调号和分解顺序', ({ marked, base, tone, position, dots }) => {
    const parsed = { letters: Array.from(base), tone, markedAt: position }
    expect(parseSyllable(marked)).toEqual(parsed)
    expect(parseSyllable(marked.normalize('NFD'))).toEqual(parsed)
    const grid = layoutPinyin(marked)!
    expect(grid.parts.filter(p => p.kind === 'dot')).toHaveLength(dots)
    expect(grid.parts.filter(p => p.kind === 'tone')).toHaveLength(tone ? 1 : 0)
    if (tone) {
      const accent = grid.parts.at(-1)!
      expect(accent.kind).toBe('tone')
      expect(accent.letter).toBe(position)
      expect(accent.y).toBeLessThan(80)
      const target = grid.parts.find(p => p.letter === position)!
      const anchor = paths.letters[base[position] as keyof typeof paths.letters].anchor
      expect(accent.x).toBe(target.x + anchor)
    }
    for (const part of grid.parts) {
      const glyph = paths.letters[base[part.letter] as keyof typeof paths.letters]
      expect(part.x).toBeGreaterThanOrEqual(0)
      expect(part.x + (part.kind === 'tone' ? 26 : glyph.width)).toBeLessThan(grid.viewWidth)
    }
  })
  test.each(['ê','ê̄','ế','ê̌','ề'])('支持欸的特殊韵母 %s', value => {
    expect(layoutPinyin(value)?.letters).toEqual(['ê'])
    expect(layoutPinyin(value)?.parts.filter(p=>p.kind==='tone')).toHaveLength(value==='ê'?0:1)
  })
  test.each(['', 'ô', '？', 'x1', 'màò', '\u0300', 'j\u0301'])('缺失轨迹回退为文本：%s', value => {
    expect(layoutPinyin(value)).toBeNull()
  })
})
