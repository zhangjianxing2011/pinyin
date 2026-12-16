<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { CharacterJson } from 'hanzi-writer'

type Point = [number, number]
const props = defineProps<{
  glyph: CharacterJson
  medians: Point[][]
  strokes: Point[][]
  near: boolean[]
  tracing: boolean
  hint: boolean
  demo: number
  locked: boolean
  rejected: Point[] | null
}>()
const emit = defineEmits<{ stroke: [points: Point[]] }>()
const board = ref<SVGSVGElement>()
const index = computed(() => props.strokes.length)
const target = computed(() => props.medians[index.value])
const start = computed(() => target.value?.[0])
const guide = computed(() => props.glyph.strokes[index.value])
const clipId = 'guide-' + useId()
// The outline has its origin at the bottom left. Medians and ink use screen coordinates.
const transform = 'translate(60 833.4375) scale(.859375 -.859375)'
const demonstrating = ref(false)
const showHint = computed(() => props.hint || demonstrating.value)
const ink = ref('')
let pointer: number | null = null
let samples: Point[] = []

// A zero-length line with rounded caps preserves a single tap as a visible dot.
function line(points: Point[]) {
  if (!points.length) return ''
  return 'M' + points.join('L') + (points.length === 1 ? 'l0 0' : '')
}
const written = computed(() => props.strokes.map(line))

function record(event: PointerEvent) {
  const { x, y, width, height } = board.value!.getBoundingClientRect()
  if (!width || !height) return
  const clamp = (value: number) => Math.max(0, Math.min(1000, Math.round(value * 1000)))
  function append(e: PointerEvent) {
    const px = clamp((e.clientX - x) / width)
    const py = clamp((e.clientY - y) / height)
    const prev = samples.at(-1)
    if (prev && Math.hypot(px - prev[0], py - prev[1]) < 2) return
    // Keep even unusually long scribbles bounded, including both endpoints.
    if (samples.length >= 512) samples = samples.filter((_, i) => i % 2 === 0)
    samples.push([px, py])
  }
  event.getCoalescedEvents?.().forEach(append)
  append(event)
  ink.value = line(samples)
}

function begin(e: PointerEvent) {
  if (pointer !== null || !e.isPrimary || e.button !== 0 || props.locked || !start.value) return
  demonstrating.value = false
  board.value!.setPointerCapture(e.pointerId)
  pointer = e.pointerId
  record(e)
}

function move(e: PointerEvent) {
  if (pointer === e.pointerId) record(e)
}

function cancel() {
  const id = pointer
  pointer = null
  if (id !== null && board.value?.hasPointerCapture(id)) board.value.releasePointerCapture(id)
  samples = []
  ink.value = ''
}

function finish(e: PointerEvent) {
  if (pointer !== e.pointerId) return
  record(e)
  const points = samples
  cancel()
  if (points.length && !props.locked) emit('stroke', points)
}

function reset() {
  cancel()
  demonstrating.value = false
}

watch([() => props.glyph, index, () => props.tracing], reset)
watch(() => props.locked, locked => { if (locked) cancel() })
watch(() => props.demo, (value, previous) => {
  cancel()
  demonstrating.value = value > previous && !!start.value
})
onMounted(() => {
  window.addEventListener('blur', reset)
  window.addEventListener('resize', cancel)
  document.addEventListener('visibilitychange', reset)
})
onBeforeUnmount(() => {
  window.removeEventListener('blur', reset)
  window.removeEventListener('resize', cancel)
  document.removeEventListener('visibilitychange', reset)
  reset()
})
</script>

<template>
  <svg ref="board" class="writing-board" data-testid="writing-board" viewBox="0 0 1000 1000"
    aria-label="手写田字格" :aria-disabled="locked"
    @pointerdown.prevent="begin" @pointermove="move" @pointerup="finish"
    @pointercancel="pointer === $event.pointerId && cancel()"
    @lostpointercapture="pointer === $event.pointerId && cancel()" @contextmenu.prevent>
    <path d="M0 500H1000 M500 0V1000" stroke="#db9580" stroke-width="3" stroke-dasharray="18 14" />
    <g v-if="tracing" :transform="transform" fill="var(--ink)" opacity=".14">
      <path v-for="(path, i) in glyph.strokes" :key="i" :d="path" />
    </g>
    <g v-if="showHint && guide && start">
      <path :d="guide" :transform="transform" fill="#d7794b" fill-opacity=".28"
        stroke="var(--accent)" stroke-width="4" stroke-dasharray="12 9" />
      <template v-if="demonstrating">
        <clipPath :id="clipId"><path :d="guide" :transform="transform" /></clipPath>
        <path :key="demo" class="demo" :d="line(target)" :clip-path="'url(#'+clipId+')'"
          pathLength="1" stroke="var(--accent)" stroke-width="190" stroke-linejoin="round"
          stroke-linecap="round" fill="none" @animationend="demonstrating = false" />
      </template>
      <circle :cx="start[0]" :cy="start[1]" r="17" fill="var(--accent)" stroke="white" stroke-width="5" />
    </g>
    <g fill="none" stroke-width="31" stroke-linecap="round" stroke-linejoin="round">
      <path v-for="(path, i) in written" :key="i" :d="path" :stroke="near[i] ? '#c77816' : 'var(--ink)'" />
      <path v-if="rejected && !ink" :d="line(rejected)" stroke="#cf3d30" />
      <path v-if="ink" :d="ink" stroke="var(--ink)" />
    </g>
    <rect x="2" y="2" width="996" height="996" fill="none" stroke="#c66e56" stroke-width="4" />
  </svg>
</template>

<style scoped>
.writing-board {
  display:block; width:100%; aspect-ratio:1; background:#fffcf5; cursor:crosshair;
  touch-action:none; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none;
}
.writing-board[aria-disabled=true] { cursor:default }
.writing-board > * { pointer-events:none }
.demo { stroke-dasharray:1 2; animation:reveal 1.15s ease-out forwards }
@keyframes reveal { from { stroke-dashoffset:1 } 80%, to { stroke-dashoffset:0 } }
</style>
