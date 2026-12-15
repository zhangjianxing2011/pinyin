import type { AnnotatedText, Reference } from './contracts'
import { annotateText, lessons } from './reading'

const lessonWords=new Map<string,string[]>()
for(const word of Object.keys(lessons)){
  if(Array.from(word).length>3)continue
  for(const letter of new Set(word)){
    if(!lessonWords.has(letter))lessonWords.set(letter,[])
    lessonWords.get(letter)!.push(word)
  }
}

type Entry = [string,string]
type Page = {
  examples: Record<string,Record<string,Entry[]>>
  glosses: Record<string,Entry>
  idioms?: Record<string,Entry>
}
// A gloss can define a polyphonic character in isolation ("禁：抑制").
// For such labels, keep the reading it has in this idiom.
function idiomMeaning(word:string, [py,text]:Entry) {
  const meaning=annotateText(text)
  const sounds=py.split(' ')
  for(const m of text.matchAll(/(?:^|[。；])([一-龥]{1,4})：/g)){
    const label=m[1], start=word.indexOf(label)
    if(start<0 || start!==word.lastIndexOf(label))continue
    const position=Array.from(text.slice(0,m.index!+m[0].indexOf(label))).length
    meaning.syllables.splice(position,label.length,...sounds.slice(start,start+label.length))
  }
  return meaning
}
export function makeLookup(request: typeof fetch = fetch) {
  const cache = new Map<number,Promise<Page>>()
  function page(text:string) {
    const key = text.codePointAt(0)! % 128
    const existing = cache.get(key)
    if (existing) return existing
    const controller = new AbortController()
    const timer = setTimeout(()=>controller.abort(),1800)
    const pending = request('/lexicon/'+key+'.json',{signal:controller.signal})
      .then(async response=>{
        if (!response.ok) throw Error()
        const data:Page = await response.json()
        if (!data.examples || !data.glosses) throw Error()
        return data
      }).catch(error=>{cache.delete(key);throw error}).finally(()=>clearTimeout(timer))
    if(cache.size>=12) cache.delete(cache.keys().next().value!)
    cache.set(key,pending)
    return pending
  }
  function definition(word:string, shard?:Page){
    const local=lessons[word]
    if(local)return {meaning:annotateText(local[1])}
    const idiom=shard?.idioms?.[word]
    if(idiom)return {meaning:idiomMeaning(word,idiom),phrasePinyin:idiom[0],source:'码谱成语词典'}
    const pair=shard?.glosses[word]
    if(pair)return {meaning:annotateText(pair[0]),source:'维基词典 · '+pair[1]}
  }
  return async (text:string):Promise<Reference>=>{
    const chars=Array.from(text)
    if (chars.length===1){
      const examples:Record<string,AnnotatedText[]>={}
      function add(word:string,py:string){
        const syllables=py.split(' ')
        Array.from(word).forEach((c,i)=>{
          if(c!==text || !syllables[i])return
          const list=examples[syllables[i]]??=[]
          if(list.length<3 && !list.some(w=>w.text===word)) list.push({text:word,syllables})
        })
      }
      for (const word of preferences[text]??[]) if(lessons[word])add(word,lessons[word][0])
      for (const word of lessonWords.get(text)??[])add(word,lessons[word][0])
      try{
        const entries=(await page(text)).examples[text]||{}
        for(const list of Object.values(entries))for(const [word,py] of list)add(word,lessons[word]?.[0]||py)
      }catch{return {examples,unavailable:true}}
      return {examples}
    }
    if(lessons[text])return definition(text)!
    const first=await page(text)
    const exact=definition(text,first)
    if (exact) return exact
    // A phrase gloss must match exactly. Only show separately labelled word
    // meanings for longer input, never present the meaning of a part as the whole.
    const parts:NonNullable<Reference['parts']>=[]
    if(chars.length>2){
      const pages=await Promise.all(chars.slice(0,-1).map(c=>page(c)))
      for(let i=0;i<chars.length-1 && parts.length<3;){
        let end=chars.length
        for(;end>i+1;end--){
          const key=chars.slice(i,end).join('')
          const def=definition(key,pages[i])
          if(def){
            if(!parts.some(v=>v.word.text===key)) parts.push({
              word:def.phrasePinyin?{text:key,syllables:def.phrasePinyin.split(' ')}:annotateText(key),
              meaning:def.meaning,source:def.source,
            })
            break
          }
        }
        i=end
      }
    }
    return {parts}
  }
}

const preferences:Record<string,string[]>={
  我:['我们','自我','忘我'], 你:['你好','你们','你我'], 他:['他们','他人','其他'], 狗:['小狗','花狗','猎狗'],
  的:['好的','有的','似的','目的','的确'], 吗:['好吗','是吗','对吗'], 都:['全都','都是','都好','首都'],
  火:['火车','火苗','火花'], 书:['书包','书本','读书'], 字:['汉字','写字','生字'], 学:['学习','学校','同学'],
  汉:['汉字','汉语','汉族'], 木:['木头','树木','木马'], 大:['大家','大山','大海'], 亮:['月亮','明亮','漂亮'],
  小:['小猫','小狗','小鸟'], 永:['永远','永久','永恒'], 美:['美丽','美好','美术'], 山:['大山','高山','山水'],
  还:['还钱','还书','还好','还有','还是'], 为:['为了','因为','为什么','行为','成为','人为'],
  行:['行走','行动','行人','银行','行业','行列','树行子','道行'],
  银:['银行','银色','白银'], 用:['用心','使用','用处'], 乐:['快乐','欢乐','乐园','音乐','乐器','乐曲'],
  中:['中国','中心','中午'], 重:['重要','重量','重心','重新','重复','重庆'],
  长:['长江','长城','长短','长大','成长','长高'], 水:['水果','雨水','河水'],
  看:['看书','好看','看见'], 好:['好人','你好','美好','爱好'], 人:['行人','人们','好人']
}
