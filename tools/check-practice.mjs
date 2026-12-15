import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

// Audit the actual lookup/annotation code, without opening a network listener.
// Group by shard to reuse the same cache as the reading worker.
const server = await createServer({server:{middlewareMode:true},appType:'custom'})
try {
  const { readSlots } = await server.ssrLoadModule('/src/domain/reading.ts')
  const { makeLookup } = await server.ssrLoadModule('/src/domain/reference.ts')
  const { parseSyllable } = await server.ssrLoadModule('/src/domain/syllable.ts')
  const { practice } = await server.ssrLoadModule('/src/content/practice.ts')
  const lookup = makeLookup(async path => new Response(readFileSync('public'+path)))
  const shard = w => w.codePointAt(0)%128
  const words = practice.flatMap(c => c.groups.flat()).sort((a,b) => shard(a)-shard(b))
  assert.equal(new Set(words).size,words.length)
  for (const category of practice) console.log(category.name,category.groups.length,category.groups.flat().length)
  for (const word of words) {
    const {meaning,phrasePinyin} = await lookup(word)
    assert.ok(meaning?.text && meaning.text.replace(/。$/,'')!==word,word)
    assert.doesNotMatch(meaning.text,/^(同|见|亦作|参见)“[^”]+”。?$/,word)
    const chars = Array.from(meaning.text)
    assert.equal(chars.length,meaning.syllables.length,word)
    chars.forEach((ch,i)=>{
      if (/\p{Unified_Ideograph}/u.test(ch)) assert.ok(parseSyllable(meaning.syllables[i]),word+' '+ch)
    })
    const slots = readSlots(word,phrasePinyin)
    if (phrasePinyin) assert.equal(slots.map(s=>s.reading).join(' '),phrasePinyin,word)
    for (const {reading} of slots) {
      assert.ok(reading,word)
      const {letters,tone,markedAt} = parseSyllable(reading)
      if (!tone) continue
      const vowel = ['a','e','o'].find(c=>letters.includes(c))
      const index = vowel ? letters.indexOf(vowel) : Math.max(...Array.from('iuü',c=>letters.lastIndexOf(c)))
      if(index>=0) assert.equal(markedAt,index,word+' '+reading)
    }
  }
  console.log('PASS '+words.length+' unique practice entries with complete readings and annotated meanings')
} finally {
  await server.close()
}
