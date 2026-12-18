<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue'
import {App as NativeApp} from '@capacitor/app'
import {Capacitor, registerPlugin} from '@capacitor/core'
import type {CharacterJson} from 'hanzi-writer'
import type {SavedItem} from '../domain/contracts'
import type {GlyphAnswer} from '../workers/glyph.worker'
import {layoutPinyin, PEN_WIDTH, rules} from '../domain/pinyinLayout'
import {allItems} from '../platform/db'
import {settings} from '../application/study'
import {isTextbook,textbookItems} from '../content/textbooks'
import {back} from '../router'
import HanziPlayer from '../components/HanziPlayer.vue'
import Icon from '../components/Icon.vue'

/** 进入播放页时确定当前册，标题和播放列表使用同一来源。 */
const textbook = isTextbook(settings.filter) ? settings.filter : null
const items = shallowRef<SavedItem[]>([])
const word = ref(0), index = ref(0), done = ref(0)
const entry = computed(() => items.value[word.value])
const chars = computed(() => Array.from(entry.value?.text ?? ''))
const char = computed(() => chars.value[index.value])
const reading = computed(() => entry.value?.readings[index.value])
const layout = computed(() => layoutPinyin(reading.value || ''))
const last = computed(() => word.value === items.value.length-1 && index.value === chars.value.length-1)
const glyph = shallowRef<CharacterJson|null>(null)
const loading = ref(true), failed = ref(false)
const phase = ref<'loading'|'drawing'|'hold'|'missing'|'error'|'end'>('loading')
/** 教材和个人错字共用四档笔顺播放速度，默认原速。 */
const rates = [0.75, 1, 1.25, 1.5]
const speed = ref(1), paused = ref(document.hidden)
const queue = ref<HTMLElement>(), strip = ref<HTMLElement>()
const wide = window.matchMedia('(min-width:840px) and (orientation:landscape)')
const sidebar = ref(wide.matches), browsing = ref(false)
const stopped = computed(() => paused.value || browsing.value || phase.value === 'end')
if (Capacitor.getPlatform() === 'android') {
  const screen = registerPlugin<{setPlaying(o:{playing:boolean}):Promise<void>}>('PlaybackScreen')
  watch(() => !!entry.value && !stopped.value, (playing,_,cleanup) => {
    if (!playing) return
    void screen.setPlaying({playing:true})
    cleanup(() => { void screen.setPlaying({playing:false}) })
  })
}
const caption = computed(() => {
  if (phase.value === 'loading') return '正在读取笔顺…'
  if (phase.value === 'end') return '全部播放完毕'
  if (phase.value === 'missing') return '暂无笔顺，显示字形'
  if (phase.value === 'error') return '笔顺读取失败，显示字形'
  const count = glyph.value?.strokes.length ?? 0
  if (phase.value === 'hold') return '共 ' + count + ' 画'
  return '第 ' + Math.min(done.value + 1, count) + ' 笔 / 共 ' + count + ' 画'
})

// Keep the list bounded even for a large imported collection.
const pageSize = 50, page = ref(0)
const pages = computed(() => Math.ceil(items.value.length / pageSize))
const start = computed(() => page.value * pageSize)
const rows = computed(() => items.value.slice(start.value, start.value + pageSize))
function focusWord() {
  page.value = Math.floor(word.value / pageSize)
  void nextTick(() => {
    const el = queue.value?.querySelector<HTMLElement>('[aria-current="true"]')
    if (el && el.offsetWidth) el.scrollIntoView({block:'nearest'})
  })
}
watch(page, () => {
  const list = queue.value?.querySelector('.songs')
  if (list) list.scrollTop = 0
})
function showQueue() {
  if (queue.value instanceof HTMLDialogElement) {
    browsing.value = true
    queue.value.showModal()
    focusWord()
  }
}
function resize() {
  sidebar.value = wide.matches
  browsing.value = false
  focusWord()
}
function jump(i:number) {
  if (queue.value instanceof HTMLDialogElement) queue.value.close()
  paused.value = false
  select(i,0)
}

let worker:Worker|undefined, version = 0, timeout = 0, live = true
/** 教材按整册课序播放，个人分类保留原有的全部播放规则。 */
async function load() {
  loading.value = true
  failed.value = false
  try {
    const book = textbook ? textbookItems(textbook) : await allItems()
    if (!live) return
    items.value = book
    if (book.length) select(0,0)
  } catch { failed.value = true }
  finally { loading.value = false }
}

function select(item:number, offset:number) {
  if (!items.value[item] || offset < 0 || offset >= items.value[item].readings.length) return
  const id = ++version
  clearTimeout(timeout)
  word.value = item
  index.value = offset
  done.value = 0
  glyph.value = null
  phase.value = 'loading'
  focusWord()
  void nextTick(() => strip.value?.querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'}))
  function error() {
    if (version !== id || !live) return
    clearTimeout(timeout)
    worker?.terminate()
    worker = undefined
    phase.value = 'error'
  }
  try {
    worker ??= new Worker(new URL('../workers/glyph.worker.ts',import.meta.url),{type:'module',name:'错字笔顺'})
    worker.onerror = error
    worker.onmessage = ({data}:MessageEvent<GlyphAnswer>) => {
      if (!live || data.queryId !== id || version !== id) return
      if (data.error) return error()
      clearTimeout(timeout)
      glyph.value = data.data
      phase.value = data.data ? 'drawing' : 'missing'
    }
    timeout = window.setTimeout(error,7000)
    worker.postMessage({queryId:id,slotRevision:offset,char:char.value})
  } catch { error() }
}
function step(delta:number) {
  const offset = index.value + delta
  if (offset < 0) select(word.value-1,(items.value[word.value-1]?.readings.length ?? 0)-1)
  else if (offset >= chars.value.length) select(word.value+1,0)
  else select(word.value,offset)
}
function toggle() {
  if (phase.value === 'end') {
    paused.value = false
    select(0,0)
  } else paused.value = !paused.value
}

// Hold the completed character briefly before moving on.
// Cancel the pending transition on pause, manual navigation or unmount.
watch([phase,stopped,speed], ([state,stop,rate],_,cleanup) => {
  if (stop || !['hold','missing','error'].includes(state)) return
  const id = version
  const timer = window.setTimeout(() => {
    if (!live || id !== version || stopped.value) return
    if (last.value) phase.value = 'end'
    else step(1)
  }, state === 'hold' ? 1100/rate : 1800)
  cleanup(() => clearTimeout(timer))
})
function visibility() { if (document.hidden) paused.value = true }
const listener = Capacitor.isNativePlatform()
  ? NativeApp.addListener('appStateChange', e => { if (!e.isActive) paused.value = true })
  : undefined
onMounted(() => {
  document.addEventListener('visibilitychange',visibility)
  wide.addEventListener('change',resize)
  void load()
})
onBeforeUnmount(() => {
  live = false
  clearTimeout(timeout)
  worker?.terminate()
  document.removeEventListener('visibilitychange',visibility)
  wide.removeEventListener('change',resize)
  void listener?.then(handle => handle.remove())
})
</script>

<template>
 <header class="bar detail">
  <button class="icon" aria-label="返回" @click="back"><Icon name="back" :size="24"/></button>
  <b>{{textbook ? textbook+'册播放' : '错字播放'}}</b>
  <button v-if="!sidebar && entry" class="link" data-testid="open-queue" @click="showQueue"><Icon name="list"/>列表</button>
  <span v-else class="icon"></span>
 </header>
 <div v-if="loading" class="blank">正在准备播放列表…</div>
 <button v-else-if="failed" class="warning" @click="load">错字集读取失败，点击重试</button>
 <div v-else-if="!entry" class="blank">还没有收录字词<button class="primary" @click="back">返回错字集</button></div>
 <div v-else class="playback" :class="{wide:sidebar}">
  <component :is="sidebar?'aside':'dialog'" ref="queue" class="queue" aria-label="播放列表" @close="browsing=false">
   <div class="row spread queue-head">
    <h2>播放列表</h2><span class="smalltext">共 {{items.length}} 条</span>
    <button v-if="!sidebar" class="icon" aria-label="关闭列表" @click="(queue as HTMLDialogElement).close()"><Icon name="close"/></button>
   </div>
   <div class="songs">
    <button v-for="(item,i) in rows" :key="item.text" class="row" :aria-current="word===start+i"
      @click="jump(start+i)">
     <span class="number">{{start+i+1}}</span>
     <span class="grow"><small>{{item.readings.map(r=>r||'·').join(' ')}}</small><strong>{{item.text}}</strong></span>
     <Icon v-if="word===start+i" :name="stopped?'pause':'play'" :size="18"/>
    </button>
   </div>
   <div v-if="pages>1" class="row spread paging">
    <button class="icon" aria-label="上一页" :disabled="page===0" @click="page--"><Icon name="back"/></button>
    <span>{{page+1}} / {{pages}}</span>
    <button class="icon" aria-label="下一页" :disabled="page+1===pages" @click="page++"><Icon name="next"/></button>
   </div>
  </component>
  <section class="stage">
   <div class="row spread meta">
    <span data-testid="play-count">第 {{word+1}} / {{items.length}} 条</span>
    <div ref="strip" class="phrase" data-testid="play-word">
     <button v-for="(letter,i) in chars" :key="i" :aria-current="i===index" @click="select(word,i)">{{letter}}</button>
    </div>
    <select v-model.number="speed" aria-label="播放速度">
     <option v-for="rate in rates" :key="rate" :value="rate">{{rate}}×</option>
    </select>
   </div>
   <div class="card" data-testid="play-card" :data-char="char" :data-phase="phase">
    <svg v-if="layout" class="pinyin" :viewBox="'0 0 '+layout.viewWidth+' 308'" role="img" :aria-label="'拼音 '+reading">
     <line v-for="(y,i) in rules" :key="y" x1="0" :x2="layout.viewWidth" :y1="y" :y2="y"
       :stroke="i===0||i===3?'#deb2a0':'#cf836f'" stroke-width="1" vector-effect="non-scaling-stroke"/>
     <g fill="none" :stroke-width="PEN_WIDTH" stroke-linecap="round" stroke-linejoin="round">
      <path v-for="(part,i) in layout.parts" :key="i" :d="part.d" :transform="'translate('+part.x+' '+part.y+')'"
        :stroke="part.kind==='tone'?'var(--accent)':'var(--ink)'"/>
     </g>
    </svg>
    <span v-else class="pinyin plain">{{reading || '暂缺读音'}}</span>
    <HanziPlayer v-if="glyph" :key="version" autoplay active :char="char" :data="glyph" :completed="done"
      :paused="stopped" :speed="speed" @progress="done=$event" @finish="phase='hold'"/>
    <div v-else class="fallback tian">{{char}}</div>
    <div class="status" data-testid="play-status">{{caption}}</div>
   </div>
   <div class="transport">
    <button :disabled="word===0 && index===0" aria-label="上一字" @click="step(-1)"><Icon name="back"/>上一字</button>
    <button class="primary" data-testid="play-toggle" @click="toggle">
     <Icon :name="stopped?'play':'pause'"/>{{phase==='end'?'从头播放':paused?'继续':'暂停'}}
    </button>
    <button :disabled="last" aria-label="下一字" @click="step(1)">下一字<Icon name="next"/></button>
   </div>
  </section>
 </div>
</template>

<style scoped>
.playback{--space:calc(100vh - env(safe-area-inset-top) - env(safe-area-inset-bottom));--size:clamp(174px,calc((var(--space) - 283px) * .73),min(100%,510px));max-width:680px;margin:auto}
.playback.wide{display:grid;grid-template-columns:minmax(264px,31%) minmax(0,1fr);gap:30px;max-width:1100px}
.stage{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);align-content:center;gap:12px}
.meta,.transport{width:100%;max-width:570px;justify-self:center}
.meta,.status,.paging{font-size:14px;color:var(--muted);font-variant-numeric:tabular-nums}
.meta>span,.meta select{flex:none}
.meta select{font:inherit;border:1px solid var(--line);border-radius:12px;padding:0 6px;min-height:40px;color:var(--teal);background:var(--paper)}
.phrase{display:flex;min-width:0;overflow-x:auto;scrollbar-width:none;gap:2px}
.phrase button{font:600 23px var(--serif);flex:none;min-width:32px;min-height:40px;border-radius:9px}
.phrase button[aria-current=true]{color:var(--accent);background:#fae8db}
.card{display:grid;justify-items:center;gap:12px;padding:16px;grid-template-columns:minmax(0,1fr);background:var(--paper);border:1px solid var(--line);border-radius:22px;box-shadow:0 5px 18px #193d3909}
.pinyin,.hanzi-player,.fallback{width:var(--size);max-width:100%}
.pinyin{display:block;aspect-ratio:830/308}
.plain{display:grid;place-items:center;font-size:24px;color:var(--muted)}
.fallback{height:auto;aspect-ratio:1;font-size:clamp(74px,24vh,240px)}
.transport{display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:6px}
.transport button{display:flex;align-items:center;justify-content:center;gap:3px;min-height:50px;font-size:15px;padding:0}
.transport .primary{border-radius:25px;gap:6px}
.transport .primary :deep(svg){stroke-width:3}
.queue{border-radius:20px;padding:0 12px;background:var(--paper);border:1px solid var(--line);color:var(--ink)}
aside.queue,dialog.queue[open]{display:flex;flex-direction:column;overflow:hidden}
aside.queue{height:calc(var(--space) - 110px);min-height:300px;position:sticky;top:20px}
dialog.queue{height:min(78vh,660px);width:min(92vw,480px)}
.queue-head{min-height:56px;padding:0 6px;flex:none}
.queue-head h2{font-size:17px}
.queue-head .smalltext{margin-right:auto}
.songs{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.songs button{padding:10px;width:100%;border-radius:12px;gap:12px;text-align:left;overflow-wrap:anywhere}
.songs button[aria-current=true]{background:var(--wash);color:var(--teal)}
.songs small{color:var(--muted);font-size:14px}
.songs strong{font:600 21px var(--serif)}
.number{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.paging{border-top:1px solid var(--line)}
@media(min-width:600px){
 .stage{gap:18px}
 .meta,.status,.transport button{font-size:17px}
 .phrase button{font-size:28px;min-width:42px;min-height:46px}
 .playback{--size:clamp(170px,calc((var(--space) - 336px) * .73),min(100%,590px))}
 .transport button{min-height:56px}
}
@media(max-height:680px){
 .bar{min-height:42px;margin-bottom:2px}
 .card{padding:9px;gap:7px}
 .stage{gap:8px}
 .transport button{min-height:44px}
 .playback{--size:clamp(145px,calc((var(--space) - 262px) * .73),100%)}
}
</style>
