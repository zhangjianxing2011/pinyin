<script setup lang="ts">
import {computed,ref,watch,onMounted,onBeforeUnmount,nextTick} from 'vue'
import {listItems,removeItem,addItem,getItem} from '../platform/db'
import {settings as s,notify,selectedItem} from '../application/study'
import type {SavedItem} from '../domain/contracts'
import Icon from '../components/Icon.vue'
import BookBackup from '../components/BookBackup.vue'
import {openCard,router} from '../router'
import {isTextbook,textbookItems} from '../content/textbooks'
/** 个人分类固定在前，教材只展示设置中选中的册别。 */
const filters=computed(()=>[
 ['all','全部'],['char','单字'],['phrase','词组'],
 ...s.visibleBooks.map(book=>[book,book] as const)
] as const)
/** 内置教材只读，个人字词仍可移除。 */
const textbook=computed(()=>isTextbook(s.filter))
const total=ref(0),items=ref<SavedItem[]>([]),loading=ref(true),error=ref(false)
let request=0,delay=0,live=true
/** 教材按课次分页，个人字词保留原有检索和排序。 */
async function refresh(reset=true){
 const id=++request
 error.value=false;loading.value=true
 if(reset){s.limit=50;s.scroll=0}
 try{
  if(isTextbook(s.filter)){
   const found=textbookItems(s.filter,s.search)
   total.value=found.length
   items.value=found.slice(0,s.limit)
   return
  }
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
// 切换范围时立即清除旧列表，避免将教材字当作可删除的个人记录。仅搜索输入需要防抖。
watch(()=>[s.filter,s.search],([filter],[previous])=>{
 s.exact='';clearTimeout(delay)
 if(filter!==previous){
  items.value=[];total.value=0
  void refresh()
 }else{
  request++;loading.value=true;delay=window.setTimeout(()=>refresh(),120)
 }
})
onMounted(async()=>{
 await refresh(false);await nextTick()
 if(live&&s.scroll)window.scrollTo(0,s.scroll)
})
onBeforeUnmount(()=>{live=false;request++;clearTimeout(delay)})
function openTool(path:'/play'|'/print'|'/write'){
 s.scroll=window.scrollY
 void router.push(path)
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
  <BookBackup/>
 </header>
 <div class="lookup mini"><Icon name="search"/><input aria-label="在错字集中搜索" placeholder="在错字集中搜索" v-model="s.search" type="search"/><button v-if="s.search" aria-label="清空" class="icon" @click="s.search=''"><Icon name="close"/></button></div>
 <div class="row spread" v-if="s.exact"><span class="smalltext">当前仅显示已收录的这一项</span><button class="link" @click="s.exact='';s.search=''">查看全部</button></div>
 <div class="row spread tools">
  <div class="filters" :class="{expanded:s.visibleBooks.length}">
   <button v-for="[key,name] in filters" :key="key" :aria-pressed="s.filter===key" @click="s.exact && (s.search='');s.exact='';s.filter=key">{{name}}</button>
  </div>
  <div class="actions">
   <button class="primary" data-testid="book-play" :disabled="loading||error||(!total&&!s.search&&s.filter==='all')" @click="openTool('/play')"><Icon name="play" :size="17"/>{{textbook?'播放本册':'播放全部'}}</button>
   <button class="collect" data-testid="book-writing" :disabled="loading||error||!total" @click="openTool('/write')"><Icon name="pen" :size="17"/>练字</button>
   <button class="collect" data-testid="open-print" :disabled="loading||error||!total" @click="openTool('/print')"><Icon name="print" :size="18"/>打印</button>
  </div>
 </div>
 <p v-if="textbook&&!error&&total" class="smalltext book-tip">点开汉字即可加入个人错字集。</p>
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
   <button v-if="!textbook" class="icon" :aria-label="'移除'+item.text" @click="remove(item)"><Icon name="trash" :size="18"/></button>
  </div>
  <button v-if="items.length<total" class="link" @click="s.limit+=50;refresh(false)">继续加载</button>
 </div>
</template>
<style scoped>
.actions{display:grid;grid-template-columns:1.45fr 1fr 1fr;gap:8px;flex:1 0 100%}
.actions button{justify-content:center;border-radius:12px;min-height:44px;padding:0 4px;font-size:14px;gap:5px}
.actions .collect{background:var(--wash)}
.actions .primary :deep(svg){fill:currentColor}
.tools{flex-wrap:wrap;margin:14px 0;gap:12px}
.tools .filters{margin:0}
.filters.expanded{display:grid;grid-template-columns:repeat(3,1fr);width:100%}
.tools .filters.expanded button{padding-inline:4px}
.book-tip{margin-bottom:10px}
.booklist>.link{grid-column:1/-1;justify-self:center}
@media(max-width:365px){.tools .filters button{padding-inline:12px}}
@media(min-width:600px){
 .filters.expanded{grid-template-columns:repeat(auto-fit,minmax(100px,1fr))}
 .bar{margin-bottom:18px}
 .bar :deep(.backup),.actions button,.filters button{font-size:16px;min-height:46px}
 .tools{margin:20px 0}
 .actions{flex:0 0 clamp(310px,48%,420px)}
 .booklist{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
 .entry{padding:16px 10px 16px 16px}
 .entry .token{height:58px;width:58px;font-size:32px}
 .entry b{font-size:21px}
}
@media(min-width:960px) and (orientation:landscape){
 .booklist{grid-template-columns:repeat(3,minmax(0,1fr))}
}
</style>
