<script setup lang="ts">
import {ref,watch,onMounted,onBeforeUnmount,nextTick} from 'vue'
import {listItems,removeItem,addItem,getItem} from '../platform/db'
import {settings as s,notify,selectedItem} from '../application/study'
import type {SavedItem} from '../domain/contracts'
import Icon from '../components/Icon.vue'
import BookBackup from '../components/BookBackup.vue'
import {openCard,router} from '../router'
const filters=[['all','全部'],['char','单字'],['phrase','词组']] as const
const total=ref(0),items=ref<SavedItem[]>([]),loading=ref(true),error=ref(false)
let request=0,delay=0,live=true
async function refresh(reset=true){
 const id=++request
 error.value=false;loading.value=true
 if(reset){s.limit=50;s.scroll=0}
 try{
  if(s.exact&&s.filter==='all'&&s.search===s.exact){
   const target=await getItem(s.exact)
   if(id!==request||!live)return
   items.value=target?[target]:[]
   total.value=items.value.length
   return
  }
  const found:SavedItem[]=[]
  while(found.length<s.limit){
   const page=await listItems(s.filter,s.search,found.length)
   if(id!==request||!live)return
   total.value=page.total;found.push(...page.items)
   if(!page.items.length||found.length>=total.value)break
  }
  items.value=found
 }catch{if(id===request)error.value=true}
 finally{if(id===request)loading.value=false}
}
watch(()=>s.bookRevision,()=>{void refresh(false)})
watch(()=>[s.filter,s.search],()=>{s.exact='';clearTimeout(delay);request++;loading.value=true;delay=window.setTimeout(()=>refresh(),120)})
onMounted(async()=>{
 await refresh(false);await nextTick()
 if(live&&s.scroll)window.scrollTo(0,s.scroll)
})
onBeforeUnmount(()=>{live=false;request++;clearTimeout(delay)})
function practice(){
 s.scroll=window.scrollY
 void router.push('/write')
}
function openPrint(){
 s.scroll=window.scrollY
 void router.push('/print')
}
function review(item:SavedItem){
 selectedItem.value=item;s.scroll=window.scrollY
 openCard(item.text,'saved')
}
async function remove(item:SavedItem){
 try{
  await removeItem(item.text)
  if(live)void refresh(false)
  notify('已移除「'+item.text+'」','撤销',async()=>{
   notify('')
   try{
    const added=await addItem(item)
    s.bookRevision++
    notify(added==='exists'?'已保留新记录':'已恢复')
   }catch{notify('撤销失败，请重新收录')}
  })
 }catch{notify('移除失败，请重试')}
}
</script>
<template>
 <header class="bar"><div class="row"><h1>错字集</h1><span class="smalltext">{{s.search||s.filter!=='all'?'找到':'共'}} {{total}} 条</span></div>
  <div class="row actions">
  <button class="collect print-link" data-testid="book-writing" :disabled="loading||error||!total" @click="practice"><Icon name="pen" :size="17"/>练字</button>
  <button class="collect print-link" data-testid="open-print" :disabled="loading||error||!total" @click="openPrint"><Icon name="print" :size="18"/>打印</button></div>
 </header>
 <div class="lookup mini"><Icon name="search"/><input aria-label="在错字集中搜索" placeholder="在错字集中搜索" v-model="s.search" type="search"/><button v-if="s.search" aria-label="清空" class="icon" @click="s.search=''"><Icon name="close"/></button></div>
 <div class="row spread" v-if="s.exact"><span class="smalltext">当前仅显示已收录的这一项</span><button class="link" @click="s.exact='';s.search=''">查看全部</button></div>
 <div class="row spread tools">
  <div class="filters"><button v-for="[key,name] in filters" :key="key" :aria-pressed="s.filter===key" @click="s.exact && (s.search='');s.exact='';s.filter=key" >{{name}}</button></div>
  <BookBackup/>
 </div>
 <button v-if="error" class="warning" @click="refresh()">暂时无法读取，点击重试</button>
 <div v-else-if="!items.length&&!loading" class="blank">
  <span class="token"><Icon name="book" :size="39"/></span><h2>{{s.search||s.filter!=='all'?'没有找到匹配的字词':'还没有收录字词'}}</h2>
  <p>把容易写错的字词收在这里，随时复习。</p>
  <router-link class="primary" to="/" replace>去查字词</router-link>
 </div>
 <div v-else class="booklist">
  <div v-for="item in items" :key="item.text" class="entry">
   <button class="review" @click="review(item)">
    <span class="token">{{Array.from(item.text)[0]}}</span>
    <span class="grow"><span class="smalltext reading">{{item.readings.map(r=>r||'·').join(' ')}}</span><b>{{item.text}}</b><span class="smalltext" v-if="item.sourceWord">来自「{{item.sourceWord}}」</span></span>
   </button>
   <button class="icon" :aria-label="'移除'+item.text" @click="remove(item)"><Icon name="trash" :size="18"/></button>
  </div>
  <button v-if="items.length<total" class="link" @click="s.limit+=50;refresh(false)">继续加载</button>
 </div>
</template>
<style scoped>
.print-link{background:var(--wash);border-radius:22px;padding:0 12px}
.actions{flex:none;gap:5px}
.tools{flex-wrap:wrap;margin:14px 0;gap:4px}
.tools .filters{margin:0}
@media(max-width:365px){.tools .filters button{padding-inline:12px}}
@media(max-width:365px){.print-link{padding:0 8px}.bar{flex-wrap:wrap}.bar h1{font-size:21px}.bar .row{gap:4px}}
</style>
