import { describe, expect, test } from 'vitest'
import { reactive } from 'vue'
import { practice, PracticeSession } from '../../src/content/practice'
import { lessons, readSlots } from '../../src/domain/reading'
import { readFileSync } from 'node:fs'
import { parseSyllable } from '../../src/domain/syllable'
import glyphIndex from '../../src/content/glyphIndex.json'

describe('字词练习', () => {
  test('练习不重复，整词释义、读音、笔顺与字数完整匹配', () => {
    const shards = Array.from({length:128},(_,i) =>
      JSON.parse(readFileSync('public/lexicon/'+i+'.json','utf8')).idioms as Record<string,[string,string]>)
    const glyphs=new Set(glyphIndex.chars)
    const words=new Set<string>()
    const invalid:string[]=[]
    expect(practice.map(p=>p.name)).toEqual(['多音字','轻声与声调','常用单词','四字成语'])
    for (const category of practice) {
      const four=category.name==='四字成语'
      const groups=category.groups
      expect(groups.length).toBeGreaterThan(four?7000:20)
      expect(groups.slice(0,-1).every(g=>g.length===6)).toBe(true)
      expect(groups.at(-1)!.length).toBeGreaterThan(0)
      for (const word of groups.flat()) {
        const entry=lessons[word] ?? shards[word.codePointAt(0)!%128][word]
        const chars=Array.from(word)
        const py=entry?.[0]?.split(' ') ?? []
        if(words.has(word) || !entry?.[1]?.trim() || chars.length!==(four?4:2) ||
          chars.some(c=>!glyphs.has(c)) || py.length!==chars.length || py.some(x=>!parseSyllable(x))) invalid.push(word)
        words.add(word)
      }
    }
    expect(invalid).toEqual([])
    expect(words.size).toBeGreaterThan(44000)
  })

  test('指定组次越界时保留当前组',()=>{
    const session=new PracticeSession()
    session.category=3
    session.goTo(1234)
    for (const n of [-1,0.5,NaN,session.groups.length]) session.goTo(n)
    expect(session.page).toBe(1234)
    expect(session.words).toEqual(session.groups[1234])
    expect(readSlots('一模一样').map(s=>s.reading)).toEqual(['yī','mú','yī','yàng'])
  })

  test('换一组只换当前类型的内容，遍历过全部组后回到第一组', () => {
    const session = reactive(new PracticeSession())
    practice.forEach(({ groups }, category) => {
      session.category = category
      for (const group of groups) {
        expect(session.words).toEqual(group)
        session.next()
        expect(session.category).toBe(category)
      }
      expect(session.words).toEqual(groups[0])
    })
  })

  test('切回某个类型时保留它单独的组次', () => {
    const session = reactive(new PracticeSession())
    for (let i = 0; i < practice.length; i++) {
      session.category = i
      for (let j = 0; j <= i; j++) session.next()
    }
    practice.forEach(({ groups }, category) => {
      session.category = category
      expect(session.words).toEqual(groups[category + 1])
    })
  })
})
