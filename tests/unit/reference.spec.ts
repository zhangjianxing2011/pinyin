import {test,expect} from 'vitest'
import {readFile} from 'node:fs/promises'
import {makeLookup} from '../../src/domain/reference'
import {annotateText,readSlots,lessons} from '../../src/domain/reading'
import {parseSyllable} from '../../src/domain/syllable'

const lookup=makeLookup(async url=>new Response(await readFile('public'+url,'utf8')))
test('答应的课程、组词和释义统一标四声，语气助词保留轻声', async()=>{
 expect(lessons['答应'][0]).toBe('dā yìng')
 expect((await lookup('应')).examples?.['yìng']).toContainEqual({text:'答应',syllables:['dā','yìng']})
 expect((await lookup('好的')).meaning?.syllables.slice(-3)).toEqual(['dā','yìng',''])
 expect(annotateText('答应了吗？').syllables).toEqual(['dā','yìng','le','ma',''])
 expect(annotateText('答应了，𫗠𫗮。').syllables).toEqual(['dā','yìng','le','','zhāng','huáng',''])
})
test('行的四种读音均分组，例词逐字标注，且没有混入其他读音',async()=>{
 const {examples}=await lookup('行')
 for (const [r,word] of Object.entries({'xíng':'行走','háng':'银行','hàng':'树行子','héng':'道行'})){
  const list=examples![r]!
  expect(list.map(w=>w.text)).toContain(word)
  for(const w of list)expect(w.syllables[Array.from(w.text).indexOf('行')]).toBe(r)
 }
 expect((await lookup('银')).examples?.['yín'][0]).toEqual({text:'银行',syllables:['yín','háng']})
})
test('每个自编练习词都有独立释义，标点不读音，词语和释义逐字对齐',async()=>{
 for(const [word,[py,gloss]] of Object.entries(lessons)){
  expect(readSlots(word).map(v=>v.reading).join(' '),word).toBe(py)
  const result=await lookup(word)
  expect(result.meaning?.text).toBe(gloss)
  const syllables=result.meaning!.syllables
  expect(syllables).toHaveLength(Array.from(gloss).length)
  Array.from(gloss).forEach((char,i)=>{
   if(/\p{Unified_Ideograph}/u.test(char))expect(parseSyllable(syllables[i]),word+' '+char).toBeTruthy()
   else expect(syllables[i]).toBe('')
  })
 }
 expect(annotateText('银行，音乐。').syllables).toEqual(['yín','háng','','yīn','yuè',''])
})
test('未收录的组合词只解释能匹配的片段，不把片段当作整词意思',async()=>{
 const result=await lookup('银行月亮')
 expect(result.meaning).toBeUndefined()
 expect(result.parts?.map(t=>t.word.text)).toEqual(['银行','月亮'])
 expect((await lookup('𠮷𠮷')).parts).toEqual([])
 expect((await lookup('愉快')).meaning).toBeTruthy()
})
test('本地分片损坏，仍保留精选词并允许重试',async()=>{
 let n=0
 const read=makeLookup(async url=>++n===1?new Response('bad'):new Response(await readFile('public'+url,'utf8')))
 const r=await read('银')
 expect(r.unavailable).toBe(true)
 expect(r.examples?.['yín'][0].text).toBe('银行')
 expect((await read('银')).unavailable).toBeUndefined()
 expect(n).toBe(2)
})

test('语境纠音仅对精选释义生效',()=>{
 expect(annotateText(lessons['大树'][1]).syllables.slice(0,2)).toEqual(['zhǎng','de'])
 expect(annotateText(lessons['树行子'][1]).syllables.slice(0,2)).toEqual(['chéng','háng'])
 expect(readSlots('东西南北').map(s=>s.reading)).toEqual(['dōng','xī','nán','běi'])
})

test('跨词库读取完整成语义项、上下文读音和带逗号的长成语',async()=>{
 for(const [word,py,fragment] of [
   ['情不自禁','qíng bù zì jīn','控制'],
   ['血肉模糊','xuè ròu mó hú','血'],
   ['一唱一和','yī chàng yī hè','应和'],
   ['虚与委蛇','xū yǔ wēi yí','敷衍'],
   ['一诺千金','yī nuò qiān jīn','信用'],
   ['不入虎穴，焉得虎子','bù rù hǔ xué yān dé hǔ zǐ','比喻'],
 ]){
  const result=await lookup(word.replace('，',''))
  expect(result.meaning?.text).toContain(fragment)
  if(word==='情不自禁')expect(result.meaning?.syllables[0]).toBe('jīn')
  expect(result.parts).toBeUndefined()
  expect(readSlots(word,result.phrasePinyin).map(s=>s.reading).join(' ')).toBe(py)
  expect(result.meaning?.syllables).toHaveLength(Array.from(result.meaning!.text).length)
 }
})
