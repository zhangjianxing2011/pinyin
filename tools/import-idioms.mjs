/** Offline maintenance only. The app ships with all generated pages. */
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { pinyin } from 'pinyin-pro'

const read = path => fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
const json = path => JSON.parse(read(path))
const [source, pronunciationFile, frequencyFile] = process.argv.slice(2)
const raw = read(source)
if (createHash('sha256').update(raw).digest('hex') !== '54f0cefb5b7d3ea9a3b357bcd7d53877f5a4c11d1c68ff1790f831800c000ace')
  throw Error('成语数据版本不符，更新前请核对来源及校订表')
const fixes = json('tools/idiom-fixes.json')
const glyphs = new Set(json('src/content/glyphIndex.json').chars)
const lessons = json('src/content/lessons.json')
const phrases = new Map()
for (const line of read(pronunciationFile).split(/\r?\n/)) {
  const [key, value] = line.split('#')[0].trim().split(': ')
  if (key && value && key.length >= 3 && !phrases.has(key)) phrases.set(key, value)
}
const freq = new Map(read(frequencyFile).split(/\r?\n/).map(line => {
  const [word, count] = line.split(' ')
  return [word, Number(count)]
}))
const data = new Map(JSON.parse(raw).map(row => [row.word.replaceAll('，', ''), row]))
const alt = /^(?:同|亦作|见|亦见|亦称|也作|也称|犹言|犹)(?:成语|词语)?[“「『]?([一-龥]{4})[”」』]?[。.]?$/
function meaning(key, seen = new Set()) {
  if (seen.has(key)) return
  seen.add(key)
  const text = (fixes.gloss[key] || data.get(key)?.explanation || '').trim().replace(/\s+/g, '')
  const target = text.match(alt)?.[1]
  if (target && data.has(target)) return meaning(target, seen)
  if (!/[一-龥]{2}/.test(text) || text.replace(/。$/, '') === key || /^(?:同|见|亦作|参见)“[^”]+”。?$/.test(text)) return
  return /[。！？]$/.test(text) ? text : text + '。'
}
// Reconcile each position separately. Full-word readings take priority over
// standalone defaults, with explicit overrides for known ambiguous idioms.
function reading(key) {
  if (fixes.py[key]) return fixes.py[key]
  const given = data.get(key).pinyin.toLowerCase().replaceAll('ɡ','g').replaceAll(')','').split(/[，,\s]+/)
  const other = phrases.get(key)?.split(' ')
  return pinyin(key,{type:'all',toneSandhi:false}).map((r,i) => {
    const a = given[i], b = other?.[i]
    if (r.origin === '一') return 'yī'
    if (r.origin === '不') return 'bù'
    // Two upstream dictionaries can share the same unaccented transcription.
    // Keep a neutral tone only when the engine or a reviewed override supports it.
    if (b && /[^a-zü]/.test(b) && (a === b || b === r.pinyin)) return b
    if (a === r.pinyin || r.polyphonic.includes(a)) return a
    if (b && r.polyphonic.includes(b)) return b
    return r.isZh ? r.pinyin : a
  }).join(' ')
}
const file = n => 'public/lexicon/'+n+'.json'
const pages = Array.from({length:128},(_,i)=>({...json(file(i)),idioms:{}}))
const words = []
let total = 0
const excluded = /淫|嫖|妓|娼|通奸|奸污|男欢女爱|房事|性交|猥亵|性欲|色情|奸情|偷情|男盗女娼|交媾|交配|性关系|性行为|卖身|春宫|青楼|男女欢爱|奸夫|荡妇|强奸|粗俗骂|脏话|蹑躥担簦|膏梁子弟/
for (const [key] of data) {
  if (!/^[一-龥]{3,20}$/.test(key)) continue
  const gloss = meaning(key)
  if (!gloss || excluded.test(key+gloss)) continue
  const py = reading(key)
  if (py.split(' ').length !== key.length || !/^[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ ]+$/.test(py)) continue
  if (py.split(' ').every(s => /^[a-zü]+$/.test(s))) throw Error('成语全词无声调，请核对：'+key)
  pages[key.codePointAt(0)%128].idioms[key] = [py,gloss]
  total++
  if (key.length !== 4 || lessons[key] || !Array.from(key).every(c=>glyphs.has(c))) continue
  if (/[�◇≡＝?]|^见“|^同“|^无释义|^未详/.test(gloss) || gloss.split('“').length !== gloss.split('”').length) continue
  if (/主义$|^(统一战线|一国两制|文责自负|摸金校尉|下回分解|解放思想|兼葭倚玉|宾餿日月|閒古铸今|餵糟啜漓|鸿鴆满纸)$/.test(key)) continue
  words.push(key)
}
// Familiar stories first, then frequency. Break ties deterministically so a
// long run of rare entries does not share the same initial character.
const starters = '自相矛盾 杯弓蛇影 叶公好龙 愚公移山 盲人摸象 对牛弹琴 胸有成竹 滥竽充数 纸上谈兵 闻鸡起舞 负荆请罪 破釜沉舟 悬梁刺股 囊萤映雪 凿壁偷光 韦编三绝 程门立雪 孟母三迁 一帆风顺 一马当先 一举两得 一目了然 一鸣惊人 一诺千金 龙飞凤舞 鹏程万里 马到成功 生龙活虎 龙马精神 如鱼得水 海阔天空 水落石出 水滴石穿 百折不挠 持之以恒 锲而不舍'.split(' ')
starters.forEach((w,i)=>freq.set(w,1e8-i))
function hash(w) {
  let h = 2166136261
  for (const c of w) h = Math.imul(h ^ c.charCodeAt(0),16777619)
  return h>>>0
}
words.sort((a,b)=>(freq.get(b)||0)-(freq.get(a)||0)||hash(a)-hash(b))
for (const [i,page] of pages.entries()) fs.writeFileSync(file(i),JSON.stringify(page))
fs.writeFileSync('src/content/idiomIndex.json',JSON.stringify(words.join('')))
console.log({total,addedToPractice:words.length,first:words.slice(0,18),last:words.slice(-6)})
