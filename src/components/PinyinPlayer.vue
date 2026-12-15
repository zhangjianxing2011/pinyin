<script setup lang="ts">
import { computed, ref, nextTick, watch, onBeforeUnmount } from 'vue'
import { layoutPinyin, PEN_WIDTH, rules } from '../domain/pinyinLayout'

const props = defineProps<{
  syllable: string
  completed: number
  active: boolean
  paused: boolean
}>()
const emit = defineEmits<{
  start: []
  pause: []
  progress: [complete: number]
  finish: []
  total: [count: number]
}>()

const grid = ref<SVGSVGElement>()
const steps = ref<HTMLDivElement>()
const layout = computed(() => layoutPinyin(props.syllable || ''))
const total = computed(() => layout.value?.parts.length ?? 0)
const selected = ref(-1)
const mode = ref<'sequence' | 'preview' | null>(null)
const failed = ref(false)
const running = computed(() => props.active && !props.paused && mode.value !== null)
const resumable = computed(() => mode.value === 'sequence' || (props.completed > 0 && props.completed < total.value))
const action = computed(() => running.value ? '暂停' : mode.value || resumable.value ? '继续' : '播放')
let version = 0
let animation: Animation | undefined

function cancel() {
  version++
  animation?.cancel()
  animation = undefined
  selected.value = -1
  mode.value = null
}

watch(() => props.syllable, () => {
  cancel()
  failed.value = false
  if (steps.value) steps.value.scrollLeft = 0
  emit('total', total.value)
}, { immediate: true })

watch(running, active => {
  if (!animation) return
  if (active) animation.play()
  else animation.pause()
})
onBeforeUnmount(cancel)

function ink(i: number) {
  if (i === selected.value) return 'var(--accent)'
  if (selected.value >= 0 && i > selected.value) return '#e0ddd3'
  if (selected.value < 0 && resumable.value && i >= props.completed) return '#e0ddd3'
  return layout.value?.parts[i].kind === 'tone' ? 'var(--accent)' : 'var(--ink)'
}

function revealStep(index: number) {
  const strip = steps.value
  const button = strip?.children[index] as HTMLButtonElement | undefined
  if (!strip || !button) return
  const left = button.offsetLeft
  const right = left + button.offsetWidth
  if (left < strip.scrollLeft) strip.scrollLeft = left
  else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth
}

function toggle() {
  if (running.value) emit('pause')
  else if (mode.value && animation) emit('start')
  else playFrom(props.completed < total.value ? props.completed : 0)
}

// One animation per complete stroke. Preview never advances the saved sequence.
async function playFrom(index: number, preview = false) {
  cancel()
  const id = version
  mode.value = preview ? 'preview' : 'sequence'
  emit('start')
  if (!preview && index === 0) emit('progress', 0)
  try {
    const end = preview ? index + 1 : total.value
    for (let i = index; i < end; i++) {
      selected.value = i
      await nextTick()
      if (id !== version) return
      revealStep(i)
      const path = grid.value?.querySelectorAll<SVGPathElement>('path.trace')[i]
      if (!path) throw new Error('拼音笔画缺失')
      const length = path.getTotalLength()
      const dash = String(length + 1)
      animation = path.animate(
        length < 2 ? [{ opacity: 0 }, { opacity: 1 }] : [
          { strokeDasharray: dash, strokeDashoffset: dash },
          { strokeDasharray: dash, strokeDashoffset: '0' },
        ],
        { duration: Math.max(210, length * 3.4), endDelay: 100, easing: 'ease-in-out' },
      )
      if (!running.value) animation.pause()
      await animation.finished
      if (id !== version) return
      animation = undefined
      if (!preview) emit('progress', i + 1)
    }
    if (!preview) selected.value = -1
  } catch {
    if (id !== version) return // switched syllable, unmounted or interrupted
    failed.value = true
    selected.value = -1
  }
  mode.value = null
  emit('finish')
}
</script>

<template>
  <section class="pinyin-player" data-testid="pinyin-player" aria-label="拼音书写">
    <div class="pinyin-head">
      <h2>拼音书写</h2>
      <span class="reading">{{ syllable }}</span>
      <button v-if="layout && !failed" type="button" class="play" data-testid="pinyin-play" :aria-label="action+'拼音'" @click="toggle">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
          <path :d="running ? 'M3 2h4v12H3zm6 0h4v12H9z' : 'M3 2v12l11-6z'"/>
        </svg>
        {{ action }}
      </button>
    </div>
    <template v-if="layout">
      <svg ref="grid" class="sheet" :viewBox="'0 0 '+layout.viewWidth+' 308'" role="img" :aria-label="'四线三格中的 '+syllable">
        <line v-for="(y,i) in rules" :key="y" x1="0" :x2="layout.viewWidth" :y1="y" :y2="y"
              :stroke="i===0||i===3?'#deb2a0':'#cf836f'" stroke-width="1" vector-effect="non-scaling-stroke"/>
        <g fill="none" :stroke-width="PEN_WIDTH" stroke-linecap="round" stroke-linejoin="round">
          <g v-for="(part,i) in layout.parts" :key="i" :transform="'translate('+part.x+' '+part.y+')'">
            <path v-if="i === selected" :d="part.d" stroke="#e0ddd3"/>
            <path class="trace" :d="part.d" :stroke="ink(i)" :data-kind="part.kind"/>
          </g>
        </g>
      </svg>
      <div v-if="!failed" ref="steps" class="pinyin-steps" aria-label="点选拼音单笔">
        <button v-for="(part,i) in layout.parts" :key="i" type="button"
                data-testid="pinyin-step" :aria-pressed="selected === i"
                :aria-label="part.kind==='tone' ? '回放调号' : '回放拼音第 '+(i+1)+' 笔'"
                @click="playFrom(i, true)">
          <span :class="{ done: i < completed }">{{ i+1 }}</span>
        </button>
      </div>
      <p v-else class="fallback">动画暂不可用，可以对照上方拼音书写。</p>
    </template>
    <p v-else class="fallback">{{ syllable ? '暂无该音节的书写示范' : '暂无读音' }}</p>
  </section>
</template>

<style scoped>
.pinyin-player{min-width:0;background:var(--paper);border:1px solid var(--line);border-radius:18px;padding:10px 14px 6px;color:var(--ink)}
.pinyin-head,.pinyin-steps,.pinyin-player button{display:flex;align-items:center}
.pinyin-head{min-height:40px;gap:7px}
.pinyin-head h2{font-size:17px;line-height:1.4;margin:0;font-weight:700;white-space:nowrap}
.reading{margin-right:auto;font:600 17px/1.25 system-ui,sans-serif;color:var(--accent);overflow-wrap:anywhere}
.pinyin-player button{justify-content:center;flex:none;border:0;cursor:pointer;background:transparent;padding:0;min-height:40px;font:inherit;color:var(--teal)}
.pinyin-player button:active{opacity:.7}
.pinyin-player .play{min-height:36px;font-size:14px;font-weight:600;gap:4px;background:var(--teal);color:#fff;padding:0 13px;border-radius:11px}
.pinyin-player button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.sheet{width:100%;display:block;margin:5px auto 3px}
.pinyin-steps{position:relative;overflow-x:auto;scrollbar-width:none}
.pinyin-steps::-webkit-scrollbar{display:none}
.pinyin-steps button{width:40px;flex:1 0 min(40px,12.5%);max-width:51px;scroll-snap-align:start}
.pinyin-steps{scroll-snap-type:x proximity}
.pinyin-steps button:first-child{margin-left:auto}
.pinyin-steps button:last-child{margin-right:auto}
.pinyin-steps span{display:grid;place-items:center;border-radius:50%;background:#f1f3ee;color:var(--muted);font-size:13px;font-weight:600;height:28px;width:28px;font-variant-numeric:tabular-nums}
.pinyin-steps .done{background:#e2f0e9;color:var(--teal)}
.pinyin-steps [aria-pressed=true] span{background:var(--accent);color:#fff}
.fallback{font-size:14px;margin:10px 0 14px;color:var(--muted)}
@media(max-width:350px){.pinyin-player{padding-inline:10px}.pinyin-head{gap:4px}.pinyin-player .play{padding-inline:9px}}
</style>
