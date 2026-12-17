<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { settings as book, notify } from '../application/study'
import { matchingItems } from '../platform/db'
import { printSheets } from '../platform/print'
import { back } from '../router'
import type { SavedItem } from '../domain/contracts'
import { makeSheets, type PrintMode } from '../domain/worksheet'
import Icon from '../components/Icon.vue'
import Worksheet from '../components/Worksheet.vue'

const formats=[['both','拼音和汉字'],['hanzi','只印汉字'],['pinyin','只印拼音']] as const
const mode=ref<PrintMode>('both')
const items=shallowRef<SavedItem[]>([]), chosen=shallowRef<SavedItem[]>([])
const picker=ref<HTMLDialogElement>(), pickerOpen=ref(false), draft=ref(new Set<string>())
const loading=ref(true), failed=ref(false), sending=ref(false), browserJob=ref(false)
const pages=computed(()=>makeSheets(chosen.value,mode.value))
const missing=computed(()=>chosen.value.reduce((n,item)=>n+item.readings.filter(r=>!r).length,0))
const index=ref(0)
let live=true
async function load(){
 loading.value=true
 failed.value=false
 try{
  const found=await matchingItems(book,()=>live)
  if(live)items.value=chosen.value=found
 }catch{failed.value=true}
 finally{loading.value=false}
}
onMounted(load)
onBeforeUnmount(()=>{live=false})
function choose(){
 draft.value=new Set(chosen.value.map(i=>i.text))
 pickerOpen.value=true
 picker.value?.showModal()
}
function selectAll(){
 draft.value=draft.value.size===items.value.length?new Set():new Set(items.value.map(i=>i.text))
}
function apply(){
 chosen.value=items.value.filter(i=>draft.value.has(i.text))
 index.value=0
 picker.value?.close()
}
async function submit(){
 if(sending.value||!pages.value.length)return
 sending.value=true
 try{
  await printSheets(pages.value,async()=>{
   browserJob.value=true
   await nextTick()
   window.print()
  })
 }catch{notify('无法打开打印，请检查系统打印服务后重试')}
 finally{browserJob.value=false;sending.value=false}
}
</script>
<template>
 <header class="bar detail print-bar">
  <button class="icon" aria-label="返回" @click="back"><Icon name="back"/></button>
  <h1>错字打印</h1><span class="smalltext">A4 纵向</span>
 </header>
 <div v-if="loading" class="blank">正在准备练习纸…</div>
 <button v-else-if="failed" class="warning" @click="load">字词读取失败，点击重试</button>
 <div v-else-if="!items.length" class="blank">没有可打印的字词<button class="primary" @click="back">返回错字集</button></div>
 <div v-else class="preview">
  <div class="print-options">
   <h2>打印内容</h2>
   <div class="formats" role="group" aria-label="打印内容">
    <button v-for="[id,name] in formats" :key="id" :aria-pressed="mode===id"
      :data-testid="'mode-'+id" @click="mode=id;index=0">{{name}}<Icon v-if="mode===id" name="check"/></button>
   </div>
   <div class="row spread selection">
    <button class="link" data-testid="choose-items" @click="choose">
     <span data-testid="print-count">已选 {{chosen.length}} 条</span><Icon name="down" :size="16"/>
    </button>
    <div class="row pager">
     <button class="icon small" aria-label="上一页" data-testid="print-prev" :disabled="!index" @click="index--"><Icon name="back" :size="16"/></button>
     <span aria-live="polite">第 {{index+1}} / {{pages.length}} 页</span>
     <button class="icon small" aria-label="下一页" data-testid="print-next" :disabled="index+1>=pages.length" @click="index++"><Icon name="next" :size="16"/></button>
    </div>
   </div>
   <p class="notice" v-if="mode!=='hanzi' && missing">有 {{missing}} 个字暂无读音，拼音位置会留空。</p>
   <footer>
    <button class="primary" :disabled="sending" data-testid="print-submit" @click="submit">
     <Icon name="print"/>{{sending?'正在准备…':'打印或保存为 PDF'}}
    </button>
   </footer>
  </div>
  <Worksheet :sheet="pages[index]" data-testid="preview-sheet" class="paper"/>
  <dialog ref="picker" aria-label="选择字词" @close="pickerOpen=false">
   <header class="row spread">
    <button class="link" @click="picker?.close()">取消</button><h2>选择字词</h2>
    <button class="link" data-testid="toggle-all" @click="selectAll">{{draft.size===items.length?'全不选':'全选'}}</button>
   </header>
   <div v-if="pickerOpen" class="choices">
    <label v-for="word in items" :key="word.text">
     <input type="checkbox" v-model="draft" :value="word.text"/>
     <span class="grow"><span class="smalltext">{{word.readings.map(r=>r||'·').join(' ')}}</span>{{word.text}}</span>
    </label>
   </div>
   <button class="primary" data-testid="apply-selection" :disabled="!draft.size" @click="apply">确定（{{draft.size}} 条）</button>
  </dialog>
 </div>
 <Teleport to="body" v-if="browserJob">
  <div class="print-pages"><Worksheet v-for="(sheet,i) in pages" :key="i" :sheet="sheet"/></div>
 </Teleport>
</template>
<style scoped>
.print-bar{justify-content:flex-start;margin-bottom:5px}
.print-bar h1{font-size:21px;flex:1}
.print-bar span{margin-right:6px}
.preview{padding-bottom:calc(58px + env(safe-area-inset-bottom))}
.print-options h2,.formats svg{display:none}
.formats{display:grid;grid-template-columns:1.12fr 1fr 1fr;padding:4px;border-radius:14px;background:#e8ece6}
.formats button{min-height:40px;font-size:14px;border-radius:11px;color:#47605a}
.formats [aria-pressed=true]{background:var(--teal);font-weight:600;color:white}
.pager{gap:2px;font-size:13px;color:var(--muted);margin-right:-7px}
.pager button{color:var(--teal);height:44px;min-width:36px}
.paper{max-width:max(265px,calc((100vh - 250px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * .707));margin:0 auto;box-shadow:0 3px 14px #193d3917,0 0 0 1px var(--line)}
footer{position:fixed;bottom:0;left:0;right:0;border-top:1px solid var(--line);background:var(--paper);padding:10px 14px calc(10px + env(safe-area-inset-bottom))}
.primary{width:100%;max-width:542px;margin:auto}
dialog[open]{display:flex;flex-direction:column;padding-bottom:15px}
dialog header{position:static;padding:6px 0;flex:none}
dialog h2{font-size:17px}
.choices{overflow-y:auto;overscroll-behavior:contain;margin-bottom:12px}
.choices label{display:flex;align-items:center;gap:12px;padding:8px 2px;border-top:1px solid var(--line);font-size:18px;overflow-wrap:anywhere}
.choices input{width:20px;height:20px;accent-color:var(--teal);margin:0}
.choices .smalltext{color:var(--accent)}
@media screen and (min-width:600px){
 .preview,.print-bar{max-width:820px;margin-inline:auto}
 .formats button,.primary{font-size:16px;min-height:48px}
 .pager{font-size:15px;gap:6px}
 .pager button{min-width:44px}
 .selection{flex-wrap:wrap;margin-block:6px}
 .selection .link{font-size:16px}
 .paper{max-width:max(265px,calc((100vh - 320px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * .707))}
 dialog{width:min(90vw,720px)}
 .choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:20px}
 .choices input{flex:none}
}
@media screen and (min-width:740px) and (orientation:landscape){
 .preview,.print-bar{max-width:1050px}
 .preview{display:grid;grid-template-columns:clamp(310px,34%,360px) minmax(0,1fr);align-items:start;gap:24px;padding:0}
 .print-options{background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:20px}
 .print-options h2,.formats svg{display:block}
 .formats{grid-template-columns:1fr;gap:6px;margin:16px 0 10px;padding:0;background:none}
 .formats button{display:flex;align-items:center;justify-content:space-between;padding-inline:16px}
 .formats [aria-pressed=false]{background:var(--bg)}
 .pager{gap:2px;font-size:14px}
 .paper{max-width:max(265px,calc((100vh - 112px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * .707))}
 footer{position:static;padding:16px 0 0}
}
</style>
<style>
.print-pages{display:none}
@media print{
 @page{size:A4 portrait;margin:0}
 body:has(.print-pages) #app{display:none}
 .print-pages{display:block;print-color-adjust:exact}
 .print-pages .worksheet{width:210mm;height:296.8mm;break-inside:avoid}
 .print-pages .worksheet+.worksheet{break-before:page}
}
</style>
