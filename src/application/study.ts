import { reactive, shallowRef, ref, markRaw } from 'vue'
import {restoreWriting,saveWriting} from './writing'
import {normalize} from '../domain/normalize'
import type {Slot, Session, SavedItem, Reference} from '../domain/contracts'
import type {CharacterJson} from 'hanzi-writer'
import {initDB, readSession,writeSession,sessionEpoch,type BookFilter} from '../platform/db'
import {textbooks,type Textbook} from '../content/textbooks'

type Channel='pinyin'|'hanzi'
export const toast = reactive({message:'',label:'',action:null as (()=>void)|null})
let timeout:number
export function notify(message:string,label='',action:(()=>void)|null=null){
 clearTimeout(timeout)
 Object.assign(toast,{message,label,action})
 timeout=window.setTimeout(()=>{toast.message='';toast.action=null},action?5000:2300)
}
/** 教材入口默认隐藏，不改变字表和个人收录。 */
export const settings=reactive({
 showPinyin:true, resume:true, last:null as Session|null,ready:false,dbError:false,
 visibleBooks:[] as Textbook[],
 exact:'',bookRevision:0,input:'',filter:'all' as BookFilter['filter'],search:'',limit:50,scroll:0
})
const VERSION=101 // hundreds indicate Hanzi data, last two digits the pinyin path version
export const study=reactive({
 reference:null as Reference|null, text:'',slots:[] as Slot[],index:0,pinyin:[] as number[],hanzi:[] as number[],
 channel:null as Channel|null,active:null as Channel|null,paused:false,
 readingLoading:false,glyphLoading:false,readingError:'',glyphError:'',rev:0
})
export const glyph=shallowRef<CharacterJson|null>(null)
export const selectedItem=ref<SavedItem|null>(null)
let queryId=0,slotRevision=0,epoch=0
let saved:(string|null)[]=[]
let readWorker:Worker|undefined, glyphWorker:Worker|undefined
let readTimer=0,glyphTimer=0
let saveWarning=false
/** 启动时按教材顺序恢复用户明确开启的册别。 */
export async function boot(){
 try {
  settings.showPinyin=localStorage.getItem('showPinyin')!=='off'
  settings.resume=localStorage.getItem('resume')!=='off'
  settings.visibleBooks=textbooks.filter(book=>localStorage.getItem('ziji.textbook.'+book)==='on')
  await initDB()
  if(settings.resume)await restoreWriting()
  const recent=settings.resume?await readSession():null
  if(!study.text) settings.last=recent
  settings.dbError=false
 }catch{settings.dbError=true}
 finally{settings.ready=true}
}
/** 隐藏当前册后回到个人全部记录，清掉仅针对该册的搜索和翻页位置。 */
export function setTextbookVisible(book:Textbook,visible:boolean){
 try{
  localStorage.setItem('ziji.textbook.'+book,visible?'on':'off')
  settings.visibleBooks=textbooks.filter(name=>name===book?visible:settings.visibleBooks.includes(name))
  if(!visible&&settings.filter===book){
   Object.assign(settings,{filter:'all',search:'',exact:'',limit:50,scroll:0})
  }
 }catch{notify('设置未保存，请重试')}
}
export function setPinyin(checked:boolean){
 try{
  localStorage.setItem('showPinyin',checked?'on':'off')
  settings.showPinyin=checked
 }catch{notify('设置未保存，请重试')}
}
export async function enableResume(enabled:boolean){
 try{
  if(!enabled){await writeSession(null);settings.last=null;await saveWriting(null)}
  localStorage.setItem('resume',enabled?'on':'off')
  settings.resume=enabled
 }catch{notify('设置未保存，请重试')}
}
export async function forget(){
 try{await writeSession(null);settings.last=null;await saveWriting(null);notify('已清除上次学习记录')}
 catch{notify('清除失败，请重试')}
}
export function checkpoint(){
 if(!study.text||!settings.resume||epoch!==sessionEpoch())return
 const value:Session={text:study.text,index:study.index,channel:study.channel,version:VERSION,
   readings:study.slots.map(s=>s.reading),pinyin:[...study.pinyin],hanzi:[...study.hanzi]}
 settings.last=value
 writeSession(value,epoch).then(()=>{saveWarning=false}).catch(()=>{
  if(!saveWarning)notify('学习进度未能保存，请检查存储空间')
  saveWarning=true
 })
}
function tryRead(retry=1){
 const id=queryId
 study.readingLoading=true;study.readingError=''
 clearTimeout(readTimer)
 const fail=()=>{
  if(id!==queryId)return
  clearTimeout(readTimer);readWorker?.terminate();readWorker=undefined
  if(retry){tryRead(0);return}
  study.readingError='读音加载失败';study.readingLoading=false
 }
 try{
  const worker=readWorker??=new Worker(new URL('../workers/reading.worker.ts',import.meta.url),{type:'module',name:'词组注音'})
  worker.onerror=fail
  worker.onmessage=({data})=>{
   if(data.queryId!==id||id!==queryId)return
   if(data.error||!Array.isArray(data.slots)||data.slots.length!==study.slots.length){fail();return}
   clearTimeout(readTimer)
   study.reference=data.reference??null
   study.slots=data.slots.map((s:Slot,i:number)=>{
    const reading=saved[i]||s.reading
    return {...s,reading,alternatives:[...new Set([...(reading?[reading]:[]),...s.alternatives])]}
   })
   study.readingLoading=false
   checkpoint()
  }
  worker.postMessage({queryId:id,text:study.text})
  readTimer=window.setTimeout(fail,6000)
 }catch{fail()}
}
function tryGlyph(retry=1){
 const id=queryId,rev=slotRevision
 clearTimeout(glyphTimer)
 glyph.value=null;study.glyphLoading=true;study.glyphError=''
 const fail=()=>{
  if(id!==queryId||rev!==slotRevision)return
  clearTimeout(glyphTimer);glyphWorker?.terminate();glyphWorker=undefined
  if(retry){tryGlyph(0);return}
  study.glyphError='笔顺加载失败';study.glyphLoading=false
 }
 try{
  const worker=glyphWorker??=new Worker(new URL('../workers/glyph.worker.ts',import.meta.url),{type:'module',name:'汉字轨迹'})
  worker.onerror=fail
  worker.onmessage=({data})=>{
    if(id!==queryId||data.queryId!==id||rev!==slotRevision||data.slotRevision!==rev)return
    if(data.error){fail();return}
    clearTimeout(glyphTimer)
    glyph.value=data.data?markRaw(data.data):null
    study.glyphLoading=false
  }
  worker.postMessage({queryId:id,slotRevision:rev,char:study.slots[study.index].hanzi})
  glyphTimer=window.setTimeout(fail,6000)
 }catch{fail()}
}
export function retry(channel:Channel){ if(channel==='pinyin')tryRead();else tryGlyph() }
export const opening={
 from:'/',
 run(raw:string,mode:'lookup'|'saved'|'resume',from:string){
  try{
   const {chars,text}=normalize(raw)
   const last=mode==='resume'&&settings.last?.text===text?settings.last:null
   const item=mode==='saved'&&selectedItem.value?.text===text?selectedItem.value:null
   this.from=from==='/book'?'/book':'/'
   queryId++;slotRevision++;epoch=sessionEpoch()
   saved=[...(last?.readings||item?.readings||[])]
   study.reference=null;study.text=text;study.index=last?.index??0
   study.channel=last?.channel??null;study.active=null;study.paused=false;study.rev++
   study.slots=chars.map((hanzi,index)=>({hanzi,index,reading:saved[index]||null,alternatives:[]}))
   study.pinyin=last&&last.version%100===VERSION%100?[...last.pinyin]:chars.map(()=>0)
   study.hanzi=last&&Math.floor(last.version/100)===Math.floor(VERSION/100)?[...last.hanzi]:chars.map(()=>0)
   tryRead();tryGlyph();checkpoint()
   return true
  }catch(e){notify((e as Error).message);return false}
 }
}
export function selectSlot(i:number){
 if(i<0||i>=study.slots.length||study.index===i)return
 slotRevision++;study.rev++;study.index=i;study.active=null;study.channel=null;study.paused=false
 tryGlyph();checkpoint()
}
export function chooseReading(reading:string){
 const index=study.index
 if(study.slots[index].reading===reading)return
 study.slots[index].reading=reading;saved[index]=reading
 study.pinyin[index]=0
 if(study.active==='pinyin')study.active=null
 checkpoint()
}
export function play(channel:Channel){
 study.active=channel;study.channel=channel;study.paused=false;checkpoint()
}
export function pause(){
 if(study.active)study.paused=true
 checkpoint()
}
export function leave(){
 pause();study.active=null;study.paused=false;queryId++;slotRevision++;study.rev++
 clearTimeout(readTimer);clearTimeout(glyphTimer);study.text=''
}
export function playerEvents(channel:Channel,rev:number){
 const index=study.index
 const valid=()=>rev===study.rev&&index===study.index&&!!study.text
 return {
  start(){if(valid())play(channel)},
  pause(){if(valid()&&study.active===channel)pause()},
  progress(value:number){if(valid()&&study.active===channel){study[channel][index]=value;checkpoint()}},
  finish(){if(valid()&&study.active===channel){study.active=null;study.paused=false;checkpoint()}},
  total(value:number){if(valid()&&study[channel][index]>value){study[channel][index]=0;checkpoint()}}
 }
}
