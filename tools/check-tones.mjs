// Offline audit of the installed pinyin-pro version and every bundled shard.
// Optional first argument: export every neutral reading for linguistic review.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import singles from '../node_modules/pinyin-pro/dist/esm/data/dict1.mjs'

const json = file => JSON.parse(readFileSync(file,'utf8'))
const isHan = c => /^[\p{Unified_Ideograph}〇]$/u.test(c)
const server = await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'})
try {
  const {readSlots,annotateText,lessons} = await server.ssrLoadModule('/src/domain/reading.ts')
  const {layoutPinyin} = await server.ssrLoadModule('/src/domain/pinyinLayout.ts')
  const {makeLookup} = await server.ssrLoadModule('/src/domain/reference.ts')
  const lookup = makeLookup(async path=>new Response(readFileSync('public'+path)))
  const glyphs = json('src/content/glyphIndex.json').chars
  const corrections = json('src/content/readings.json')
  const chars = new Set([...glyphs,...singles.StringDICT.keys(),...Object.keys(corrections.characters)])
  singles.NumberDICT.forEach((value,i)=>{ if(value)chars.add(String.fromCharCode(i)) })
  const words = new Set(Object.keys(lessons))
  for (let n=2;n<=5;n++) {
    const {default:dict} = await import('../node_modules/pinyin-pro/dist/esm/data/dict'+n+'.mjs')
    for (const word of Object.keys(dict)) if([...word].every(isHan)) words.add(word)
  }
  const examples = new Map(), idioms = new Map(), syllables = new Map()
  const report = [], anomalies = []
  const stats = {single:0,words:0,exampleRows:0,exampleWords:0,idioms:0,lessons:0,glosses:0,glossCharacters:0}
  const neutral = {}, components = []
  const legacy = json('src/content/legacyReadings.json')
  // One entry per unmarked word position, including neutral single-character
  // alternatives. A new unmarked syllable needs review, even in a toned word.
  const unmarked = new Set()
  function register(chars,i,syllable) {
    unmarked.add(syllable+' '+chars.slice(0,i).join('')+'·'+chars.slice(i).join(''))
  }
  function check(c,syllable,label) {
    chars.add(c)
    if (!syllable) { anomalies.push([c,label,'缺少拼音']); return false }
    if (!syllables.has(syllable)) {
      const grid = layoutPinyin(syllable)
      if (!grid) anomalies.push([c,label,syllable,'四线格无法显示'])
      else if (grid.tone) {
        const letters=grid.letters
        const target=letters.findIndex(l=>l==='a')>=0?'a':letters.includes('e')?'e':
          letters.includes('ê')?'ê':letters.includes('o')?'o':null
        const index=target ? letters.indexOf(target) : Math.max(...['i','u','ü'].map(v=>letters.lastIndexOf(v)))
        if ((index>=0 && grid.markedAt!==index) || grid.parts.filter(p=>p.kind==='tone').length!==1)
          anomalies.push([c,label,syllable,'调号位置'])
      }
      syllables.set(syllable,grid?.tone)
    }
    return syllables.get(syllable)===0
  }
  function verify(kind,text,py,label=text) {
    const letters=[...text]
    assert.equal(letters.length,py.length,label)
    let marked=0
    letters.forEach((c,i)=>{
      if (!isHan(c))return
      if(kind==='释义')stats.glossCharacters++
      if(check(c,py[i],label)){
        neutral[kind]=(neutral[kind]??0)+1
        if (kind!=='释义') register(letters,i,py[i])
        if(process.argv[2])report.push([kind,label,i+1,c,py[i],text].join('\t'))
      }else marked++
    })
    if(kind!=='释义'&&!marked) anomalies.push([kind,label,'整词无调'])
    if(kind==='释义')stats.glosses++
    // The characters can straddle two words, e.g. 回答/应当.
    for(const m of text.matchAll(/答[应應]/gu)){
      const pos=[...text.slice(0,m.index)].length
      if (py[pos]==='dá' && ['回答','问答','应答'].includes(letters[pos-1]+letters[pos])) continue
      if(py[pos]!=='dā'||py[pos+1]!=='yìng') anomalies.push([label,text,'答应未标为 dā yìng'])
    }
  }
  for (const [word,[py,text]] of Object.entries(lessons)){
    stats.lessons++
    verify('课程',word,py.split(' '))
    verify('释义',text,annotateText(text).syllables,word)
  }
  for(const [word,py] of Object.entries({...corrections.phrases,...corrections.exact})){
    words.add(word)
    verify('校音',word,py.split(' '))
  }
  for(const [word,py] of Object.entries(corrections.standalone)){
    chars.add(word)
    assert.equal(readSlots(word)[0].reading,py,word)
  }
  for(const [word,py] of Object.entries(json('src/content/glossReadings.json')))
    verify('释义校音',word,py.split(' '))
  for(let n=0;n<128;n++) {
    const page = json('public/lexicon/'+n+'.json')
    for(const [c,groups] of Object.entries(page.examples)){
      chars.add(c)
      for(const [key,entries] of Object.entries(groups))for(const [word,pinyin] of entries){
        const py=pinyin.split(' ')
        assert.ok([...word].some((letter,i)=>letter===c && py[i]===key),c+key+word)
        verify('组词',word,py)
        stats.exampleRows++
        examples.set(word,pinyin)
        words.add(word)
      }
    }
    for (const [word,[text]] of Object.entries(page.glosses)){
      words.add(word)
      verify('释义',text,annotateText(text).syllables,word)
    }
    for (const [word,[py,text]] of Object.entries(page.idioms)){
      words.add(word)
      idioms.set(word,py)
      verify('成语',word,py.split(' '))
      const ref=await lookup(word)
      const sounds=ref.meaning?.text===text?ref.meaning.syllables:annotateText(text).syllables
      verify('释义',text,sounds,word)
    }
  }
  stats.exampleWords=examples.size
  stats.idioms=idioms.size
  for (const word of words){
    const py=readSlots(word,idioms.get(word)).map(s=>s.reading)
    verify('查询',word,py)
    const reviewed=lessons[word]?.[0]??idioms.get(word)??corrections.exact[word]??corrections.phrases[word]
    if (reviewed) assert.equal(py.join(' '),reviewed,word)
    if (legacy[word]) assert.equal(py.join(' '),legacy[word][1],word)
    if (reviewed && examples.has(word)) assert.equal(examples.get(word),reviewed,'组词 '+word)
    stats.words++
  }
  for(const c of chars){
    if(!isHan(c)) continue // Non-searchable radical symbols
    stats.single++
    const {alternatives}=readSlots(c)[0]
    // 龶 is a component (青字头), with no established standalone reading.
    if(!alternatives.length && c==='龶')components.push(c)
    else if(!alternatives.length)anomalies.push([c,'单字无读音'])
    if (legacy[c]) assert.equal(alternatives[0],legacy[c][1],c)
    for(const sound of alternatives)if(check(c,sound,c)){
      register([c],0,sound)
      if(process.argv[2])report.push(['单字',c,1,c,sound,c].join('\t'))
    }
  }
  console.log(stats,'syllables',syllables.size,'neutral',neutral,'components',components,'issues',anomalies.length,anomalies.slice(0,15))
  if(process.argv[2])writeFileSync(process.argv[2],'\ufeff来源\t词头\t字位\t字\t无调音节\t原文\n'+report.join('\n')+'\n')
  assert.deepEqual(anomalies.slice(0,15),[])
  const baseline = new Set(readFileSync('tools/unmarked.txt','utf8').trim().split(/\r?\n/))
  assert.deepEqual([...unmarked].filter(key=>!baseline.has(key)),[],'新增无调音节，请核对是否轻声')
  assert.deepEqual([...baseline].filter(key=>!unmarked.has(key)),[],'原无调读音已改变，请核对')
} finally {
  await server.close()
}
