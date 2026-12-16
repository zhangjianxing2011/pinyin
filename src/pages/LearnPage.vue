<script setup lang="ts">
import {ref,computed,watch,nextTick,onMounted,onUnmounted} from 'vue'
import {study as s,glyph,selectSlot,chooseReading,playerEvents,retry,notify,settings} from '../application/study'
import {getItem,addItem,updateItem} from '../platform/db'
import {back,router} from '../router'
import type {SavedItem} from '../domain/contracts'
import ReferencePanel from '../components/ReferencePanel.vue'
import Icon from '../components/Icon.vue'
import HanziPlayer from '../components/HanziPlayer.vue'
import PinyinPlayer from '../components/PinyinPlayer.vue'
const current=computed(()=>s.slots[s.index])
const single=computed(()=>s.slots.length===1)
const pyEvents=computed(()=>playerEvents('pinyin',s.rev))
const hzEvents=computed(()=>playerEvents('hanzi',s.rev))
const strip=ref<HTMLElement>(), pending=ref(false)
const known=ref<SavedItem>()
const differs=computed(()=>{
 const item=known.value
 return item && s.slots.some((slot,i)=>slot.reading&&slot.reading!==item.readings[i])
})
let request=0
async function refresh(){
 const n=++request
 try{
  const item=await getItem(s.text)
  if(n===request)known.value=item??undefined
 }catch{if(n===request)notify('错字集暂时无法读取')}
}
watch(()=>settings.bookRevision,()=>{void refresh()})
watch(()=>s.index, async()=>{
 await nextTick()
 strip.value?.querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
})
onMounted(()=>{void refresh();strip.value?.querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'})})
onUnmounted(()=>{request++})
async function collect(update=false){
 if(pending.value)return
 const now=Date.now()
 const data:SavedItem={text:s.text,readings:s.slots.map(slot=>slot.reading),
  sourceWord:null,sourceIndex:null,createdMs:now,updatedMs:now}
 pending.value=true
 try{
  if(update){
   const existing=await getItem(data.text)
   if(!existing)throw new Error('missing')
   const readings=data.readings.map((v,i)=>v||existing.readings[i])
   await updateItem({...existing,readings,updatedMs:now})
   notify('已更新「'+data.text+'」的读音')
  }else{
   const result=await addItem(data)
   notify(result==='added'?'已收录「'+data.text+'」':'已在错字集中','查看',()=>{
    openSaved(data.text)
   })
  }
  if(s.text)await refresh()
 }catch{notify('保存失败，请重试')}
 finally{pending.value=false}
}
function openSaved(text:string){notify('');settings.exact=text;settings.search=text;settings.filter='all';settings.scroll=0;void router.replace('/book')}
</script>
<template>
 <template v-if="s.text&&current">
 <header class="bar detail">
  <button class="icon" aria-label="返回" @click="back"><Icon name="back" :size="24"/></button>
  <b class="ellipsis">{{s.text}}</b>
  <button class="collect" data-testid="save-whole" :disabled="pending||s.readingLoading"
   @click="known?openSaved(s.text):collect()">
   <Icon :name="known?'check':'save'" :size="17"/>{{known?'已收录':single?'加入错字集':'收录整词'}}
  </button>
 </header>
 <div v-if="!single" class="wordline">
  <button class="icon small" aria-label="上一字" :disabled="s.index===0" @click="selectSlot(s.index-1)"><Icon name="back"/></button>
  <div ref="strip" class="strip"><button v-for="slot in s.slots" :key="slot.index" :aria-current="slot.index===s.index" @click="selectSlot(slot.index)"><small>{{slot.reading||'·'}}</small>{{slot.hanzi}}</button></div>
  <button class="icon small" aria-label="下一字" :disabled="s.index===s.slots.length-1" @click="selectSlot(s.index+1)"><Icon name="next"/></button>
 </div>
 <div v-if="single || current.alternatives.length>1" class="row slot-caption" :class="{one:single}">
  <b v-if="single" class="solo">{{current.hanzi}}</b>
  <div class="readings" v-if="current.alternatives.length>1" role="group" :aria-label="current.hanzi+'的读音'">
   <button v-for="r in current.alternatives" :key="r" :aria-pressed="r===current.reading" @click="chooseReading(r)">{{r}}</button>
  </div>
  <b v-else-if="single" class="single-tone">{{current.reading}}</b>
 </div>
 <div v-if="known && differs" class="notice row spread">「{{s.text}}」已收录为 {{known.readings.join(' ')}}
  <button class="link" :disabled="pending" @click="collect(true)">更新读音</button>
 </div>
 <div class="players">
  <button v-if="s.readingError" class="warning" @click="retry('pinyin')">{{s.readingError}}，点击重试</button>
  <ReferencePanel v-if="s.reference && !s.readingError" :data="s.reference" :single="single" :current="current" @retry="retry('pinyin')"/>
  <PinyinPlayer v-if="settings.showPinyin && current.reading" :key="'p'+s.rev+current.reading" :syllable="current.reading" :completed="s.pinyin[s.index]" :active="s.active==='pinyin'" :paused="s.paused" v-on="pyEvents"/>
  <div v-else-if="!current.reading && !s.readingError" class="empty-card">{{s.readingLoading?'正在查找读音…':'暂无读音，仍可收录此字'}}</div>
  <button v-if="s.glyphError" class="warning" @click="retry('hanzi')">{{s.glyphError}}，点击重试</button>
  <div v-else-if="s.glyphLoading" class="empty-card">正在读取笔顺…</div>
  <HanziPlayer v-else :key="'h'+s.rev" :char="current.hanzi" :data="glyph" :completed="s.hanzi[s.index]" :active="s.active==='hanzi'" :paused="s.paused" v-on="hzEvents">
   <button class="write-link" data-testid="open-writing" :disabled="s.readingLoading" @click="router.push('/write')"><Icon name="pen" :size="16"/>练一练</button>
  </HanziPlayer>
 </div>
 </template>
</template>

<style scoped>
.hanzi-player .write-link{display:flex;align-items:center;gap:4px;white-space:nowrap;font-size:14px;font-weight:600;min-height:36px;padding:0 10px;background:var(--wash);border:0;border-radius:20px;color:var(--teal)}
</style>
