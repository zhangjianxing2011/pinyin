import { describe, expect, test } from 'vitest'
import { normalize } from '../../src/domain/normalize'
import { readSlots } from '../../src/domain/reading'
import examples from '../fixtures/readings.json'

describe('搜索与去重键', () => {
  test('空白合并，保留重复字和简繁', () => {
    expect(normalize('　银 行\n\t　').text).toBe('银行')
    expect(normalize('人人').chars).toEqual(['人', '人'])
    expect(normalize('後').text).not.toBe(normalize('后').text)
  })
  test('按码点计数并允许〇', () => {
    expect(normalize('〇').kind).toBe('char')
    expect(normalize('𠮷').kind).toBe('char')
    expect(normalize('𠮷'.repeat(20)).kind).toBe('phrase')
    expect(normalize('𠮷'.repeat(20)).chars).toHaveLength(20)
  })
  test.each(['', '　\n', '𠮷'.repeat(21), '银行！', '中2', '你a', '字🌼', '字\u{E0100}'])('拒绝 %s', raw => {
    expect(() => normalize(raw)).toThrow()
  })
})

describe('整词注音', () => {
  test.each(Object.entries(examples))('%s', (word, readings) => {
    const slots = readSlots(word)
    expect(slots.map(s => s.hanzi)).toEqual(Array.from(word))
    expect(slots.map(s => s.reading)).toEqual(readings)
    slots.forEach(({ index, reading, alternatives }, i) => {
      expect(index).toBe(i)
      expect(alternatives[0] ?? null).toBe(reading)
      expect(new Set(alternatives).size).toBe(alternatives.length)
    })
  })
  test('多音候选和同字不同位置独立', () => {
    const [single] = readSlots('行')
    expect(single?.alternatives).toEqual(expect.arrayContaining(['háng', 'xíng']))
    const slots = readSlots('银行行长')
    expect(slots[1]?.alternatives).not.toBe(slots[2]?.alternatives)
    expect(slots[1]?.alternatives[0]).toEqual('háng')
  })
})
