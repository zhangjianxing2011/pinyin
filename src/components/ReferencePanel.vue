<script setup lang="ts">
import {computed} from 'vue'
import type {Reference,Slot} from '../domain/contracts'
import AnnotatedText from './AnnotatedText.vue'
const props=defineProps<{data:Reference;single:boolean;current:Slot}>()
const examples=computed(()=>props.data.examples?.[props.current.reading||'']??[])
const other=computed(()=>props.current.alternatives.find(r=>props.data.examples?.[r]?.length))
defineEmits<{retry:[]}>()
</script>
<template>
 <section v-if="single" class="lex examples-row" data-testid="examples">
  <h2>组词</h2>
  <div class="word-set" v-if="examples.length">
   <AnnotatedText v-for="word in examples" :key="word.text" :value="word"/>
  </div>
  <div v-else-if="other" class="grow">
   <span class="smalltext">当前读音暂无组词，以下读 {{other}}</span>
   <div class="word-set"><AnnotatedText v-for="word in data.examples?.[other]" :key="word.text" :value="word"/></div>
  </div>
  <button v-else-if="data.unavailable" class="link" @click="$emit('retry')">词库加载失败，点击重试</button>
  <span v-else class="smalltext">离线词库暂未收录这个字的组词</span>
 </section>
 <section v-else class="lex meaning" data-testid="meaning">
  <template v-if="data.meaning">
   <div class="row spread"><h2>释义</h2><small v-if="data.source">{{data.source}}</small></div>
   <AnnotatedText :value="data.meaning"/>
  </template>
  <template v-else-if="data.parts?.length">
   <div class="row spread"><h2>分词释义</h2><small>暂无整词释义</small></div>
   <div v-for="part in data.parts" :key="part.word.text" class="split">
    <AnnotatedText :value="part.word" class="term"/><AnnotatedText :value="part.meaning"/>
    <small v-if="part.source">{{part.source}}</small>
   </div>
  </template>
  <button v-else-if="data.unavailable" class="link" @click="$emit('retry')">词库加载失败，点击重试</button>
  <div v-else class="row"><h2>释义</h2><span class="smalltext">离线词库暂未收录这个词组</span></div>
 </section>
</template>
<style scoped>
.lex{background:#eef3ec;border:1px solid #dce6dd;border-radius:14px;padding:6px 12px}
h2{font:650 14px/1.5 system-ui,sans-serif;color:var(--teal);white-space:nowrap}
.examples-row{display:flex;align-items:center;gap:10px;padding-block:5px}
.examples-row h2{font-size:13px}
.word-set{display:flex;align-items:center;flex:1;min-width:0;flex-wrap:wrap;gap:5px 0;justify-content:space-around}
.word-set .annotated{font-size:16px;line-height:1.2;--annotation-size:11px;padding:0 6px;justify-content:center;flex-wrap:nowrap}
.word-set .annotated+.annotated{border-left:1px solid #d0ded5}
.meaning{display:grid;gap:2px;grid-template-columns:minmax(0,1fr);padding-bottom:7px}
.meaning .annotated{font-size:16px;--annotation-size:11px}
.meaning h2{font-size:13px}
.meaning small{font-size:11px;color:var(--muted);overflow-wrap:anywhere}
.split{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.term{color:var(--teal);font-weight:700}
@media(max-width:350px){.examples-row{gap:6px;padding-inline:9px}.word-set .annotated{padding-inline:4px}}
@media(min-width:600px) and (min-height:1101px),(min-width:840px) and (min-height:731px){
 .lex{padding:12px 16px}
 .lex h2{font-size:16px}
 .meaning{gap:6px}
 .meaning small{font-size:13px}
 .meaning .annotated,.word-set .annotated{font-size:18px;--annotation-size:13px}
}
</style>
