<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { CharacterJson } from 'hanzi-writer'
import { back, router } from '../router'
import { settings, study, notify } from '../application/study'
import { lastWriting, saveWriting, type WritingDraft } from '../application/writing'
import { matchingItems, addItem, getItem, type BookFilter } from '../platform/db'
import { gradeWriting, judgeStroke, type Point, type Verdict } from '../domain/handwriting'
import type { GlyphAnswer } from '../workers/glyph.worker'
import Icon from '../components/Icon.vue'
import WritingBoard from '../components/WritingBoard.vue'

type Word = Pick<WritingDraft,'text'|'readings'>
const route = useRoute()
const words = shallowRef<Word[]>([])
const wordIndex = ref(0), index = ref(0)
const word = computed(() => words.value[wordIndex.value])
const chars = computed(() => Array.from(word.value?.text ?? ''))
const char = computed(() => chars.value[index.value])
const more = computed(() => index.value + 1 < chars.value.length || wordIndex.value + 1 < words.value.length)
const glyph = shallowRef<CharacterJson|null>(null)
const medians = computed(() => glyph.value?.medians.map(line =>
  line.map(([x,y]): Point => [60+x*880/1024, 60+(900-y)*880/1024])) ?? [])
const strokes = shallowRef<Point[][]>([])
const results = shallowRef<Verdict[]>([])
const errors = ref(0), misses = ref(0)
const rejected = shallowRef<Point[]|null>(null)
const tracing = ref(true), compare = ref(false), hint = ref(false), demo = ref(0)
const loading = ref(true), failed = ref(false), saved = ref(false), saving = ref(false)
const feedback = ref<Verdict>()
const done = computed(() => !!glyph.value && strokes.value.length === medians.value.length)
const score = computed(() => gradeWriting(results.value, errors.value))
const near = computed(() => results.value.map(v => v.level === 'near'))
const suggestion = computed(() => {
  const i = near.value.indexOf(true)
  if (i >= 0) return '第 ' + (i+1) + ' 笔，' + results.value[i].message
  return errors.value ? '已经改对了，再试一次吧' : '每一笔都写对了！'
})
const filter = shallowRef<BookFilter|null>(null)
let worker: Worker|undefined, request = 0, timer = 0, live = true, warned = false
const storageState = ref<'saving'|'saved'|'failed'>('saved')
let writeId = 0
async function persist(clear=false) {
  if (!settings.resume) return
  const id = ++writeId
  storageState.value = 'saving'
  try {
    await saveWriting(clear ? null : {
      text:word.value.text, readings:word.value.readings, book:filter.value,
      index:index.value, tracing:tracing.value, strokes:strokes.value,
      errors:errors.value, misses:misses.value,
    })
    if (writeId !== id) return
    storageState.value = 'saved'
    warned = false
  } catch {
    if (writeId !== id) return
    storageState.value = 'failed'
    if (!warned) notify('练字进度未能保存，请检查存储空间')
    warned = true
  }
}
function clearFeedback() {
  clearTimeout(timer)
  rejected.value = null
  feedback.value = undefined
  hint.value = compare.value = false
  misses.value = demo.value = 0
}
function reset() {
  clearFeedback()
  strokes.value = []
  results.value = []
  errors.value = 0
  persist()
}
function undo() {
  clearFeedback()
  strokes.value = strokes.value.slice(0,-1)
  results.value = results.value.slice(0,-1)
  persist()
}
function mark(points: Point[]) {
  if (done.value || rejected.value || loading.value) return
  const result = judgeStroke(points, medians.value, strokes.value.length, strokes.value)
  feedback.value = result
  if (result.level === 'wrong') {
    rejected.value = points
    errors.value++
    misses.value++
    if (misses.value >= 2) hint.value = true
    timer = window.setTimeout(() => {
      rejected.value = null
      if (misses.value >= 3) demo.value++
    }, 600)
  } else {
    hint.value = false
    misses.value = 0
    strokes.value = [...strokes.value, points]
    results.value = [...results.value, result]
  }
  persist()
}
function mode(on:boolean) {
  tracing.value = on
  hint.value = false
  persist()
}
function loadGlyph(draft?: WritingDraft) {
  loading.value = true
  failed.value = false
  glyph.value = null
  saved.value = false
  const id = ++request
  const fail = () => {
    if (id !== request || !live) return
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
    failed.value = true
    loading.value = false
  }
  try {
    worker ??= new Worker(new URL('../workers/glyph.worker.ts',import.meta.url),{type:'module',name:'练字字形'})
    worker.onerror = fail
    worker.onmessage = ({data}: MessageEvent<GlyphAnswer>) => {
      if (!live || data.queryId !== id || id !== request) return
      if (data.error) return fail()
      clearTimeout(timer)
      glyph.value = data.data
      loading.value = false
      if (draft && data.data && draft.strokes.length <= medians.value.length) {
        // Replay in the same order as live input. Keep the valid prefix of
        // older drafts without charging an extra retry after an upgrade.
        const accepted: Point[][] = [], scores: Verdict[] = []
        for (const points of draft.strokes) {
          const result = judgeStroke(points, medians.value, accepted.length, accepted)
          feedback.value = result
          if (result.level === 'wrong') break
          accepted.push(points)
          scores.push(result)
        }
        const corrected = accepted.length < draft.strokes.length
        strokes.value = accepted
        results.value = scores
        errors.value = draft.errors
        misses.value = corrected ? 0 : draft.misses
        hint.value = corrected || misses.value >= 2
        if (corrected) persist()
      }
    }
    timer = window.setTimeout(fail, 7000)
    worker.postMessage({queryId:id,slotRevision:index.value,char:char.value})
    getItem(char.value).then(item => { if (live && request === id) saved.value = !!item }).catch(()=>{})
  } catch { fail() }
}
async function start() {
  loading.value = true
  failed.value = false
  const last = lastWriting.value
  let draft: WritingDraft|undefined
  const from = route.meta.source
  if (from === '/learn' && study.text) {
    words.value = [{text:study.text,readings:study.slots.map(s => s.reading)}]
    index.value = study.index
    if (last && !last.book && last.text === study.text && last.index === study.index) draft = last
  } else if (from === '/book') {
    const {filter:kind, search, exact} = settings
    filter.value = {filter:kind, search, exact}
    if (last?.book && last.book.filter === kind && last.book.search === search && last.book.exact === exact) draft = last
  } else if (last) {
    draft = last
    filter.value = last.book
    if (!filter.value) words.value = [last]
  } else {
    void router.replace('/')
    return
  }
  if (filter.value) {
    try {
      words.value = await matchingItems(filter.value,()=>live)
    } catch {
      failed.value = true
      loading.value = false
      return
    }
    if (!live) return
    if (draft) {
      const i = words.value.findIndex(w=>w.text===draft!.text)
      if (i < 0) draft = undefined
      else wordIndex.value = i
    }
  }
  if (!word.value) {
    persist(true)
    notify('没有可练习的字词')
    back()
    return
  }
  if (draft) {
    index.value = draft.index
    tracing.value = draft.tracing
  }
  loadGlyph(draft)
}
watch(()=>settings.ready, ready=>{ if(ready) void start() },{immediate:true})
onBeforeUnmount(()=>{
  live=false
  clearTimeout(timer)
  worker?.terminate()
})
function next() {
  if (!more.value) {
    persist(true)
    back()
    return
  }
  if (index.value+1 < chars.value.length) index.value++
  else { wordIndex.value++; index.value=0 }
  reset()
  loadGlyph()
}
async function collect() {
  const id = request
  const now = Date.now()
  saving.value = true
  try {
    await addItem({text:char.value,readings:[word.value.readings[index.value]],sourceWord:null,sourceIndex:null,createdMs:now,updatedMs:now})
    settings.bookRevision++
    if (live && id === request) saved.value = true
  } catch { notify('收录失败，请重试') }
  finally { saving.value = false }
}
</script>

<template>
  <header class="bar detail">
    <button class="icon" aria-label="返回" @click="back"><Icon name="back"/></button>
    <b>智能练字</b>
    <span v-if="filter" class="smalltext">错字集 {{wordIndex+1}} / {{words.length}}</span>
    <button v-else class="collect" :disabled="!glyph||saved||saving" @click="collect">
      <Icon :name="saved?'check':'save'" :size="16"/>{{saved?'已收录':'加入错字集'}}
    </button>
  </header>
  <button v-if="failed" class="warning" @click="start">读取失败，点击重试</button>
  <div v-else-if="loading" class="blank">正在准备田字格…</div>
  <div v-else-if="!glyph" class="blank">
    <span class="token">{{char}}</span>这个字暂无笔顺数据
    <button class="primary" @click="next">{{more?'跳过，练下一个字':'返回'}}</button>
  </div>
  <section v-else class="practice-sheet">
    <div class="row spread context">
      <div class="row identity">
        <b class="token">{{char}}</b>
        <div class="grow">
          <strong>{{word.readings[index]}}</strong>
          <span class="ellipsis" v-if="chars.length>1">{{word.text}}</span>
          <span v-else class="smalltext">共 {{medians.length}} 画</span>
        </div>
      </div>
      <div v-if="!done" class="modes">
        <button :aria-pressed="tracing" @click="mode(true)">描红</button>
        <button data-testid="writing-free" :aria-pressed="!tracing" @click="mode(false)">自主书写</button>
      </div>
      <div v-else class="score" data-testid="writing-score"><strong>{{score}}</strong> 分</div>
    </div>
    <div class="paper">
      <WritingBoard :glyph="glyph" :medians="medians" :strokes="strokes" :near="near"
        :tracing="done?compare:tracing" :hint="!done&&(tracing||hint)" :demo="demo"
        :locked="done||!!rejected" :rejected="rejected" @stroke="mark"/>
    </div>
    <div class="row spread progress">
      <span data-testid="writing-count">已写 {{strokes.length}} / {{medians.length}} 笔</span>
      <div class="meter" aria-hidden="true"><i v-for="(_,i) in medians" :key="i" :class="{filled:i<strokes.length,near:near[i]}"/></div>
    </div>
    <div class="response" role="status" data-testid="writing-feedback" :data-level="done?(near.includes(true)?'near':'ok'):feedback?.level">
      <template v-if="done">{{suggestion}}</template>
      <template v-else-if="feedback"><span v-if="feedback.level==='near'">第 {{strokes.length}} 笔，</span>{{feedback.message}}</template>
      <template v-else-if="tracing||hint">从红点起笔，沿着轮廓写</template>
      <template v-else>在田字格里写「{{char}}」，抬笔后自动检查</template>
    </div>
    <div class="controls">
      <button data-testid="writing-undo" :disabled="!strokes.length" @click="undo"><Icon name="back" :size="17"/>撤销</button>
      <button data-testid="writing-reset" @click="reset"><Icon name="history" :size="17"/>{{done?'再练一次':'重写'}}</button>
      <button v-if="done" data-testid="writing-compare" :aria-pressed="compare" @click="compare=!compare">{{compare?'隐藏范字':'叠加范字'}}</button>
      <button v-else data-testid="writing-hint" @click="hint=true;demo++"><Icon name="pen" :size="17"/>看示范</button>
    </div>
    <button v-if="done" class="primary next" data-testid="writing-next" @click="next">{{more?'下一个字':'完成练习'}}<Icon :name="more?'arrow':'check'" :size="18"/></button>
    <p v-else class="smalltext">第 {{strokes.length+1}} 笔<span v-if="settings.resume"> · {{storageState==='saving'?'保存中…':storageState==='failed'?'保存失败':'每写完一笔自动保存'}}</span></p>
  </section>
</template>

<style scoped>
.practice-sheet{max-width:440px;margin:0 auto;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.context{gap:6px}
.identity{min-width:0;flex:1}
.identity .token{width:51px;height:51px;font-size:32px}
.identity strong{color:var(--accent);font-size:18px}
.identity .grow{font-size:14px}
.modes{flex:none;display:flex;gap:3px;border-radius:22px;background:var(--wash);padding:3px}
.modes button{font-size:14px;border-radius:20px;padding:0 13px;min-height:38px}
.modes button[aria-pressed=true],.controls button[aria-pressed=true]{background:var(--teal);color:white}
.score{color:var(--accent);font-weight:650}
.score strong{font-size:34px}
.paper{width:min(100%,max(275px,calc(100vh - 338px)));margin:auto;padding:9px;background:var(--paper);border:1px solid var(--line);border-radius:14px;box-shadow:0 4px 16px #203f3610}
.progress{font-size:14px;color:var(--muted);gap:16px}
.meter{display:flex;gap:3px;flex:1}
.meter i{height:6px;flex:1;border-radius:4px;background:#dfe5dc}
.meter .filled{background:var(--teal)}
.meter .near{background:#c77816}
.response{background:var(--wash);color:var(--teal);padding:12px 5px;text-align:center;font-weight:600;border-radius:12px;font-size:15px}
.response[data-level=near]{color:#90560b;background:#fff0ce}
.response[data-level=wrong]{color:#a23a23;background:#fbe6dc}
.controls{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.controls button{display:flex;align-items:center;justify-content:center;gap:4px;border:1px solid var(--line);border-radius:12px;background:var(--paper);font-size:14px;min-height:46px;font-weight:600}
.controls button:last-child{color:var(--teal);border-color:#9db6a9}
.controls button[aria-pressed=true]{color:white}
.next{min-height:48px}
p{text-align:center}
@media(max-height:730px){.practice-sheet{gap:8px}.response{padding-block:9px}}
@media(max-width:350px){.modes button{padding:0 9px}.identity .token{width:44px;height:44px}.controls button{gap:2px}}
</style>
