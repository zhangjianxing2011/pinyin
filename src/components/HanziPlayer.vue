<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import HanziWriter, { type CharacterJson } from 'hanzi-writer'

const props = defineProps<{
  char: string
  data: CharacterJson | null
  completed: number
  active: boolean
  paused: boolean
  autoplay?: boolean
  speed?: number
}>()
const emit = defineEmits<{
  start: []
  pause: []
  progress: [completed: number]
  finish: []
  total: [count: number]
}>()

// Use the writer's exact coordinate conversion, but no quiz DOM listeners on each remount.
const transform = HanziWriter.getScalingTransform(256, 256, 14).transform
const clipId = 'stroke-' + useId()
const total = computed(() => props.data?.strokes.length ?? 0)
const done = computed(() => Math.max(0, Math.min(total.value, Math.floor(props.completed))))
const steps = ref<HTMLDivElement>()
const brush = ref<SVGPathElement>()
const current = ref(-1)
const highlighted = ref(-1)
const isSingle = ref(false)
const isRunning = computed(() => props.active && !props.paused && current.value >= 0)
const label = computed(() => {
  if (isRunning.value) return '暂停'
  if (current.value >= 0 || (done.value > 0 && done.value < total.value)) return '继续'
  return '播放笔顺'
})
const visible = computed(() => {
  if (current.value >= 0) return current.value
  if (highlighted.value >= 0) return highlighted.value + 1
  return done.value || total.value
})
const status = computed(() => {
  if (current.value >= 0) return '第 ' + (current.value + 1) + ' 笔'
  if (highlighted.value >= 0) return '单看第 ' + (highlighted.value + 1) + ' 笔'
  if (done.value && done.value < total.value) return '已写 ' + done.value + ' 笔'
  return '共 ' + total.value + ' 画'
})

// Reveal the original contour with a clipped brush following the writing median.
// Begin outside the stroke, so its first frame does not show a large circular blot.
const path = computed(() => {
  const points = props.data?.medians[current.value]
  if (!points?.length) return { d: '', duration: 1 }
  const [x, y] = points[0]!
  const [u, v] = points.find(p => p[0] !== x || p[1] !== y) ?? [x! + 1, y!]
  const dx = u! - x!, dy = v! - y!
  const scale = 100 / Math.hypot(dx, dy)
  const start = [x! - dx * scale, y! - dy * scale]
  const d = 'M' + start.join(',') + points.map(p => 'L' + p.join(',')).join('')
  let length = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!
    length += Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)
  }
  return { d, duration: Math.min(1300, 350 + length * 0.72) }
})
let frame = 0
let elapsed = 0
let lastTime = 0
let version = 0

function halt() {
  cancelAnimationFrame(frame)
  frame = 0
  lastTime = 0
  version++
}

function showStep(index: number) {
  const strip = steps.value
  const btn = strip?.children[index] as HTMLElement | undefined
  if (!strip || !btn) return
  const left = btn.offsetLeft
  if (left < strip.scrollLeft || left + btn.offsetWidth > strip.scrollLeft + strip.clientWidth)
    strip.scrollLeft = left - (strip.clientWidth - btn.offsetWidth) / 2
}

function schedule() {
  if (!isRunning.value || frame) return
  const id = version
  frame = requestAnimationFrame(time => {
    frame = 0
    if (id !== version || !isRunning.value) return
    if (lastTime) elapsed += Math.min(100, time - lastTime) * (props.speed ?? 1)
    lastTime = time
    const t = Math.min(1, elapsed / path.value.duration)
    brush.value?.setAttribute('stroke-dashoffset', String(1 - t))
    if (elapsed < path.value.duration + 150) {
      schedule()
      return
    }
    const index = current.value
    if (!isSingle.value) emit('progress', index + 1)
    if (isSingle.value || index + 1 >= total.value) {
      highlighted.value = isSingle.value ? index : -1
      current.value = -1
      halt()
      emit('finish')
    } else {
      moveTo(index + 1)
    }
  })
}

function moveTo(index: number) {
  halt()
  const id = version
  highlighted.value = -1
  current.value = index
  elapsed = 0
  void nextTick(() => {
    if (id !== version) return
    brush.value?.setAttribute('stroke-dashoffset', '1')
    showStep(index)
    schedule()
  })
}

function begin(index: number, single: boolean) {
  if (!total.value) return
  isSingle.value = single
  emit('start')
  if (!single && index === 0) emit('progress', 0)
  moveTo(index)
}

function toggle() {
  if (isRunning.value) {
    halt()
    emit('pause')
  } else if (current.value >= 0) {
    emit('start')
    void nextTick(schedule)
  } else {
    begin(done.value < total.value ? done.value : 0, false)
  }
}

watch(isRunning, value => value ? schedule() : halt(), { flush: 'post' })
onMounted(() => {
  emit('total', total.value)
  if (props.autoplay && total.value) moveTo(0)
  if (done.value > 0) showStep(done.value - 1)
})
onBeforeUnmount(halt)
</script>

<template>
  <section class="hanzi-player" :class="{autoplay}" data-testid="hanzi-player" aria-label="汉字笔顺">
    <header v-if="!autoplay">
      <h2>汉字笔顺</h2>
      <div class="row"><small v-if="data">{{ status }}</small><slot v-if="data"/></div>
    </header>
    <template v-if="data">
      <div class="study">
        <svg class="grid" viewBox="0 0 256 256" role="img" :aria-label="char + '字田字格'">
          <path d="M0 128H256 M128 0V256" stroke="#d89480" stroke-width="1.3" stroke-dasharray="6 5" />
          <g :transform="transform">
            <path v-for="(d,i) in data.strokes" :key="i" :d="d"
              :fill="i === highlighted ? 'var(--accent)' : i < visible ? 'var(--ink)' : '#e1dfd7'" />
            <template v-if="current >= 0">
              <clipPath :id="clipId"><path :d="data.strokes[current]" /></clipPath>
              <path ref="brush" :key="'b'+current" :clip-path="'url(#'+clipId+')'" :d="path.d"
                stroke="var(--accent)" fill="none" stroke-width="200" stroke-linejoin="round"
                stroke-linecap="round" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="1" />
            </template>
          </g>
        </svg>
        <button v-if="!autoplay" type="button" class="play" data-testid="hanzi-play" @click="toggle">
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="currentColor">
            <path :d="isRunning ? 'M3 2H6V14H3ZM10 2H13V14H10Z' : 'M3 1L15 8L3 15Z'"/>
          </svg>{{ label }}
        </button>
      </div>
      <div v-if="!autoplay" ref="steps" class="steps" role="group" aria-label="点选单笔演示">
        <button v-for="(stroke,i) in data.strokes" :key="i" type="button" data-testid="hanzi-step"
          :aria-label="'播放第 '+(i+1)+' 笔'" :aria-current="i===current || i===highlighted"
          @click="begin(i,true)">
          <svg viewBox="0 0 256 256" aria-hidden="true">
            <g :transform="transform">
              <path v-for="(d,j) in data.strokes.slice(0,i)" :key="j" :d="d" fill="var(--ink)" />
              <path :d="stroke" fill="var(--accent)" />
            </g>
          </svg>
          <span>{{ i+1 }}</span>
        </button>
      </div>
    </template>
    <p v-else>“{{ char }}”暂无笔顺数据</p>
  </section>
</template>

<style scoped>
.hanzi-player { padding:14px 16px 12px; background:var(--paper); border:1px solid var(--line); border-radius:18px; min-width:0; color:var(--ink); }
.hanzi-player header { display:flex; justify-content:space-between; align-items:center; gap:8px; }
.hanzi-player h2 { margin:0; font-size:16px; font-weight:650; line-height:1.4; }
.hanzi-player small, .hanzi-player p { color:var(--muted); font-size:14px; }
.hanzi-player p { text-align:center; padding:14px 0; }
.study { display:flex; align-items:center; justify-content:center; gap:clamp(10px,5vw,26px); margin:13px 0 11px; }
.grid { flex:0 1 auto; min-width:0; width:min(54%,196px); aspect-ratio:1; background:#fffcf5; border:1.5px solid #c66e56; }
.hanzi-player button { display:flex; gap:6px; align-items:center; justify-content:center; color:var(--ink); font:inherit; font-weight:600; font-size:14px; border:1px solid var(--line); border-radius:11px; background:transparent; padding:0; min-height:43px; cursor:pointer; }
.hanzi-player .play { flex:0 0 clamp(98px,28vw,120px); background:var(--teal); border-color:var(--teal); color:white; }
.steps { position:relative; display:flex; overflow-x:auto; gap:6px; padding:2px 0; scrollbar-width:thin; }
.steps button { flex:1 0 45px; max-width:62px; flex-direction:column; gap:0; padding:2px 0 4px; border-radius:8px; }
.steps button:first-child { margin-left:auto; }
.steps button:last-child { margin-right:auto; }
.steps svg { width:39px; height:39px; }
.steps span { font-size:12px; font-variant-numeric:tabular-nums; line-height:1.2; }
.steps button[aria-current=true] { background:#fff1e9; border-color:#d69079; color:var(--accent); }
.hanzi-player button:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
.autoplay{padding:0;border:none;background:none}
.autoplay .study{margin:0}
.autoplay .grid{width:100%}
</style>
