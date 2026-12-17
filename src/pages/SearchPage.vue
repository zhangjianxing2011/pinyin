<script lang="ts">
import { reactive, watch } from 'vue'
import { practice, PracticeSession } from '../content/practice'

// Keep the chosen set when returning from a practice word or the mistake list.
const session = reactive(new PracticeSession())
const groupKey = () => 'ziji.practice.v1.' + practice[session.category].name
// Only the position in each category is persisted. Older positions can be
// out of range after a dictionary update.
try {
 practice.forEach((_, category) => {
  session.category = category
  const page = Number(localStorage.getItem(groupKey()))
  if (Number.isInteger(page) && page > 0 && page < session.groups.length) session.goTo(page)
 })
} catch { /* The current session still works without storage. */ }
finally { session.category = 0 }
watch(() => session.page, page => {
 try { localStorage.setItem(groupKey(), String(page)) } catch { /* Keep in memory. */ }
}, { flush: 'sync' })
</script>
<script setup lang="ts">
import {computed,ref} from 'vue'
import Icon from '../components/Icon.vue'
import {settings as s,boot,forget} from '../application/study'
import {lastWriting} from '../application/writing'
import {openCard,router} from '../router'
const input=ref<HTMLInputElement>()
const picker=ref<HTMLDialogElement>()
const groupInput=ref<HTMLInputElement>()
const target=ref('')
const count=ref(0)
const valid=computed(()=>/^\d+$/.test(target.value) && Number(target.value)>=1 && Number(target.value)<=session.groups.length)
function chooseGroup(){
 target.value=''
 count.value=session.groups.reduce((total,group)=>total+group.length,0)
 picker.value?.showModal()
 groupInput.value?.focus()
}
function jump(){
 if(!valid.value)return
 session.goTo(Number(target.value)-1)
 picker.value?.close()
}
const composing=ref(false)
const merged=computed(()=>s.input.replace(/\s+/gu,''))
function submit(){
 if(!composing.value)openCard(s.input)
}
const status=computed(()=>{
 const last=s.last
 if(!last)return ''
 const count=last.channel&&(last.channel!=='pinyin'||s.showPinyin)?last[last.channel][last.index]:0
 return last.channel&&count?(last.channel==='pinyin'?'拼音':'汉字')+'已写 '+count+' 笔':last.readings[last.index]||'查看笔顺'
})
</script>
<template>
 <header class="bar"><div class="brand"><img src="/mark.png" alt="" width="36" height="36"><b>字记</b></div><router-link class="icon" aria-label="设置与关于" to="/about"><Icon name="info" :size="22"/></router-link></header>
 <div class="home-body">
 <div class="search-column">
 <section class="intro">
  <h1>今天，想写哪个字？</h1>
  <form class="lookup" @submit.prevent="submit">
   <Icon name="search" :size="22"/>
   <input ref="input" type="search" v-model="s.input" placeholder="输入汉字或词组" aria-label="输入汉字或词组" enterkeyhint="search" autocomplete="off" spellcheck="false" @compositionstart="composing=true" @compositionend="composing=false" @keydown.enter="($event.isComposing||composing)&&$event.preventDefault()">
   <button v-if="s.input" type="button" class="icon small" aria-label="清空" @click="s.input='';input?.focus()"><Icon name="close" :size="17"/></button>
   <button type="submit" class="primary" :disabled="!s.ready">搜索</button>
  </form>
  <div class="hint">{{merged!==s.input.trim()?'合并查询「'+merged+'」':'支持 1 至 20 个汉字，离线也能查'}}</div>
 </section>
 <button class="warning" v-if="s.dbError" @click="boot">存储未连接，点击重试</button>
 <section v-if="s.last" class="recent">
  <button class="continue" @click="openCard(s.last.text,'resume')">
   <span class="token">{{Array.from(s.last.text)[s.last.index]}}</span>
   <span class="grow"><span class="smalltext">继续上次学习</span><b class="ellipsis">{{s.last.text}}</b><span class="smalltext">{{status}}</span></span>
   <Icon name="next"/>
  </button>
  <button class="icon small" aria-label="清除上次学习" @click="forget"><Icon name="close" :size="16"/></button>
 </section>
 <button v-else :disabled="!s.ready" class="feature" @click="openCard('永')">
  <span class="feature-copy"><span class="eyebrow">练一练</span><b>学写「永」</b><span>看笔顺，写好每一笔</span><span class="feature-link">开始学习 <Icon name="arrow" :size="18"/></span></span>
  <span class="sheet-wrap"><span class="flashcard"><em>yǒng</em><span class="tian">永</span></span></span>
 </button>
 <button v-if="lastWriting" class="resume-writing row" data-testid="resume-writing" @click="router.push('/write')">
  <Icon name="pen" :size="17"/>继续练字「{{Array.from(lastWriting.text)[lastWriting.index]}}」
  <span class="smalltext">已写 {{lastWriting.strokes.length}} 笔</span><Icon name="next" :size="16"/>
 </button>
 </div>
 <section class="samples">
  <div class="row spread practice-head">
   <h2>字词练习</h2>
   <div class="row paging">
    <button class="icon" data-testid="practice-prev" aria-label="上一组" :disabled="session.page===0" @click="session.goTo(session.page-1)"><Icon name="back" :size="16"/></button>
    <button class="position row" data-testid="practice-page" aria-haspopup="dialog" aria-label="跳转组次" @click="chooseGroup">
     <span aria-live="polite" aria-atomic="true">{{session.page+1}} / {{session.groups.length}}</span>
     <Icon name="down" :size="14"/>
    </button>
    <button class="link" @click="session.next()"><Icon name="swap" :size="17"/>换一组</button>
   </div>
  </div>
  <div class="groups"><button v-for="(p,n) in practice" :key="p.name" :aria-pressed="n===session.category" @click="session.category=n">{{p.name}}</button></div>
  <div class="examples" :class="{long:session.words[0].length===4}"><button v-for="word in session.words" :disabled="!s.ready" :key="word" @click="openCard(word)">{{word}}</button></div>
 </section>
 </div>
 <dialog ref="picker" aria-labelledby="group-heading">
  <form @submit.prevent="jump">
   <header class="row spread">
    <h2 id="group-heading">{{practice[session.category].name}}</h2>
    <button type="button" class="icon" aria-label="关闭" @click="picker?.close()"><Icon name="close"/></button>
   </header>
   <p class="smalltext">共 {{count}} 个词，分为 {{session.groups.length}} 组</p>
   <label class="row jump">
    跳到第
    <input ref="groupInput" v-model.trim="target" data-testid="practice-number" type="text" inputmode="numeric" enterkeyhint="go" aria-label="组次" autocomplete="off" :placeholder="'1 至 '+session.groups.length" autofocus>
    组
   </label>
   <p v-if="target&&!valid" class="smalltext error" role="alert">请输入 1 至 {{session.groups.length}} 的整数</p>
   <button class="primary" type="submit" data-testid="practice-go" :disabled="!valid">跳转</button>
  </form>
 </dialog>
</template>
<style scoped>
.resume-writing{width:100%;margin-top:10px;min-height:46px;background:var(--paper);padding:6px 12px;border:1px solid var(--line);border-radius:14px;color:var(--teal);font-size:15px;font-weight:600}.resume-writing span{margin-left:auto;font-weight:400}
.practice-head,.paging{gap:4px;flex-wrap:wrap}
.paging .icon{width:36px;height:40px;color:var(--teal)}
.position{min-height:40px;gap:3px;color:var(--teal);font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
.paging .link{margin-left:8px}
.jump{margin:16px 0 8px}
.jump input{flex:1;min-width:0;padding:9px;text-align:center;background:white;border:1px solid #c9d6ce;border-radius:10px}
.error{color:var(--accent)}
dialog .primary{width:100%;margin:15px 0 6px}
@media(max-width:350px){.paging .link{margin-left:3px}.practice-head h2{font-size:16px}}
@media(min-width:600px){
 .intro{margin-block:clamp(18px,4vh,50px) 24px}
 .intro h1{font-size:clamp(28px,3.5vw,36px);margin-bottom:20px}
 .lookup input{font-size:19px;height:50px}
 .lookup .primary{min-height:48px;font-size:16px;padding-inline:22px}
 .feature{min-height:210px;padding-inline:clamp(26px,4vw,44px)}
 .feature-copy{font-size:15px}
 .feature-copy b{font-size:30px}
 .tian{width:98px;height:98px;font-size:74px}
 .recent{padding:18px}
 .practice-head h2{font-size:22px}
 .groups{gap:4px clamp(14px,2vw,24px);margin:8px 0 20px}
 .groups button,.paging button{font-size:16px;min-height:44px}
 .examples,.examples.long{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
 .examples button{height:84px;font-size:23px}
}
@media(min-width:840px){
 .home-body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(28px,5vw,72px);margin-top:clamp(18px,6vh,72px)}
 .intro,.samples{margin-top:0}
 .examples,.examples.long{grid-template-columns:repeat(2,minmax(0,1fr))}
 .examples button{height:clamp(64px,10vh,90px)}
}
@media(min-width:840px) and (max-height:680px){
 .home-body{margin-top:14px}
 .intro{margin-bottom:14px}
 .intro h1{margin-bottom:12px}
 .feature{min-height:170px;padding-block:16px}
}
</style>
