<script setup lang="ts">
import type { Command } from '../domain/worksheet'
defineProps<{sheet:Command[]}>()
const anchors={left:'start',center:'middle',right:'end'} as const
</script>

<template>
 <svg viewBox="0 0 210 297" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="练习纸预览" class="worksheet">
  <template v-for="(c,i) in sheet" :key="i">
   <line v-if="c.kind==='line'" :x1="c.x" :y1="c.y" :x2="c.x2" :y2="c.y2" :stroke="c.color" :stroke-width="c.width" :stroke-dasharray="c.dash"/>
   <path v-else-if="c.kind==='path'" :d="c.d" :transform="'translate('+c.x+' '+c.y+') scale('+c.scale+')'"
         fill="none" :stroke="c.color" :stroke-width="c.width" stroke-linecap="round" stroke-linejoin="round"/>
   <text v-else :x="c.x" :y="c.y" :font-size="c.size" :fill="c.color" :text-anchor="anchors[c.align]" dominant-baseline="central">{{c.text}}</text>
  </template>
 </svg>
</template>
<style scoped>
.worksheet{display:block;width:100%;background:white;font-family:system-ui,"Microsoft YaHei",sans-serif}
</style>
