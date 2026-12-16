import { customPinyin, pinyin } from 'pinyin-pro'
import dictionary from '../content/readings.json'
import glossReadings from '../content/glossReadings.json'
import extended from '../content/extendedPractice.json'
import core from '../content/lessons.json'
import extra from '../content/extra.json'
import type { Slot, AnnotatedText } from './contracts'
import { normalize } from './normalize'

// This module lives in the reading worker. Never register a user's local choice here.
const base={...extra,...core}
const exact: Record<string,string> = dictionary.exact
const standalone: Record<string,string> = dictionary.standalone
const supplement: Record<string,string[]> = dictionary.characters
// New practice words apply only to exact matches, not substrings of other words.
export const lessons:Record<string,string[]>={...base,...Object.assign({},...Object.values(extended))}
customPinyin({...dictionary.phrases, ...Object.fromEntries(Object.entries(base).map(([word,[py]])=>[word,py]))})

// Apply local context exceptions only to the corresponding lesson's explanation.
// They must not affect searches or other words, e.g. 东西南北.
const correctedGlosses=new Map<string,Map<number,string>>()
for(const [,gloss] of Object.values(lessons)){
  const fixed=new Map<number,string>()
  for(const [fragment,py] of Object.entries(glossReadings)){
    for(let pos=gloss.indexOf(fragment);pos>=0;pos=gloss.indexOf(fragment,pos+fragment.length)){
      const start=Array.from(gloss.slice(0,pos)).length
      py.split(' ').forEach((sound,i)=>fixed.set(start+i,sound))
    }
  }
  if(fixed.size)correctedGlosses.set(gloss,fixed)
}

export function annotateText(text:string):AnnotatedText{
  const chars=Array.from(text)
  const syllables=(lessons[text]?.[0] ?? exact[text])?.split(' ') ?? pinyin(text,{type:'array',toneSandhi:false,nonZh:'spaced'})
  const aligned=syllables.length===chars.length
  return {text,syllables:chars.map((char,i)=>{
    if(!/[\p{Unified_Ideograph}〇]/u.test(char))return ''
    const value=correctedGlosses.get(text)?.get(i) ?? (aligned?syllables[i]:pinyin(char,{toneSandhi:false}))
    return !value || value===char ? supplement[char]?.[0] ?? '' : value
  })}
}
const annotate = (text: string) => pinyin(text, { type: 'all', toneSandhi: false })
type Row = ReturnType<typeof annotate>[number]

function usable(row: Row | undefined, hanzi: string): row is Row {
  return !!row && row.origin === hanzi && row.isZh && !!row.pinyin &&
    Number.isInteger(row.num) && row.num >= 0 && row.num <= 4
}

function aligned(chars: string[], rows: Row[]) {
  return rows.length === chars.length && chars.every((c, i) => rows[i]?.origin === c)
}

// Some engines group adjacent unknown characters. Recover phrase context on each
// known span without ever assigning an unverified reading to the following slot.
function recover(chars: string[]): (Row | undefined)[] {
  const rows = chars.map(c => {
    const [row] = annotate(c)
    return usable(row, c) ? row : undefined
  })
  let start = 0
  while (start < chars.length) {
    if (!rows[start]) { start++; continue }
    let end = start + 1
    while (rows[end]) end++
    if (end > start + 1) {
      const span = chars.slice(start, end)
      const result = annotate(span.join(''))
      if (aligned(span, result)) {
        result.forEach((row, i) => {
          if (usable(row, row.origin)) rows[start + i] = row
        })
      }
    }
    start = end
  }
  return rows
}

export function readSlots(raw: string, phrasePinyin?: string): Slot[] {
  const { text, chars } = normalize(raw)
  const confirmed = (lessons[text]?.[0] ?? phrasePinyin ?? exact[text] ?? standalone[text])?.split(' ')
  const result = annotate(text)
  const rows = aligned(chars, result) ? result : recover(chars)
  return chars.map((hanzi, index) => {
    const row = rows[index]
    if (!usable(row, hanzi)) {
      const sounds = supplement[hanzi] ?? []
      const reading = confirmed?.[index] ?? sounds[0] ?? null
      return { index, hanzi, reading, alternatives: reading ? [...new Set([reading,...sounds])] : [] }
    }
    const reading = confirmed?.[index] ?? row.pinyin.normalize('NFC')
    const alternatives = [...new Set([reading, ...row.polyphonic.filter(Boolean).map(p => p.normalize('NFC'))])]
    return { index, hanzi, reading, alternatives }
  })
}

