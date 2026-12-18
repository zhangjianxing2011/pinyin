import { expect, test } from 'vitest'
import { decodeWriting } from '../../src/application/writing'
import glyphs from '../../src/content/glyphIndex.json'
import lessons from '../../src/content/textbooks.json'
import { textbooks, textbookItems } from '../../src/content/textbooks'
import { layoutPinyin } from '../../src/domain/pinyinLayout'
import { matchingItems } from '../../src/platform/db'

// 按书后表逐项统计，识字表包含蓝色多音字。最后一项是两表合并去重后的显示数。
const counts = {
  一年级上: [284,100,280], 一年级下: [419,200,495],
  二年级上: [482,250,612], 二年级下: [465,250,593],
  三年级上: [277,250,428], 三年级下: [275,250,405],
}

test('六册按课合并两表，拼音与字形齐全，每册只显示首次出现的字', () => {
  expect(textbooks).toEqual(Object.keys(counts))
  for (const book of textbooks) {
    const rows = lessons[book]
    const items = textbookItems(book)
    const chars = items.map(item => item.text)
    expect([rows.map(r=>r[0]).join('').length, rows.map(r=>r[1]).join('').length, chars.length]).toEqual(counts[book])
    for (const [read,write,sounds] of rows) {
      expect(sounds.split(' ')).toHaveLength(Array.from(read+write).length)
    }
    expect(chars).toEqual([...new Set(rows.map(([read,write])=>read+write).join(''))])
    expect(items.filter(item=>!glyphs.chars.includes(item.text) || !layoutPinyin(item.readings[0]!))).toEqual([])
  }
})

test('双栏拼音课、语文园地和跨册复现均按教材顺序，读音按本册首现保留', () => {
  const first = textbookItems('一年级上').map(item=>item.text).join('')
  expect(first).toContain('爸妈大马路土本学校班级姓名王哥弟画花打棋积木字词句子桌纸读书鱼鸭乌鸦')
  expect(textbookItems('一年级下').slice(0,13).map(item=>item.text).join('')).toBe('霜吹落降飘游池入春冬花飞氏')
  expect(textbookItems('一年级上','地')[0].readings).toEqual(['dì'])
  expect(textbookItems('三年级下','曾')[0].readings).toEqual(['zēng'])
  expect(textbookItems('一年级下','地')).toHaveLength(1)
})

test('练字和打印能读取未翻页的字，恢复时校验册别', async () => {
  const book = {filter:'二年级上', search:'', exact:''} as const
  const found = await matchingItems(book,()=>true)
  expect(found).toHaveLength(612)
  expect(await matchingItems({...book,search:' 狮 '},()=>true)).toEqual(found.slice(-1))
  const draft = {book,text:'狮',readings:['shī'],index:0,tracing:true,strokes:[],errors:0,misses:0}
  expect(decodeWriting(JSON.stringify(draft))).toEqual(draft)
  expect(decodeWriting(JSON.stringify({...draft,book:{...book,filter:'四年级上'}}))).toBeNull()
})
