<script setup lang="ts">
import {computed} from 'vue'
import type { AnnotatedText } from '../domain/contracts'
const props=defineProps<{value:AnnotatedText}>()
// Keep punctuation attached to the preceding character across line breaks.
const units=computed(()=>{
 const rows:{letter:string;sound:string;punct:string}[]=[]
 Array.from(props.value.text).forEach((letter,i)=>{
  const sound=props.value.syllables[i]
  if(!sound && rows.length && /[，。！？、：；”》]/u.test(letter))rows[rows.length-1].punct+=letter
  else rows.push({letter,sound,punct:''})
 })
 return rows
})
</script>
<template>
 <span class="annotated" :data-text="value.text" :aria-label="value.text">
  <span v-for="(u,i) in units" :key="i" class="unit"><span class="pair"><small>{{u.sound}}</small><span>{{u.letter}}</span></span>{{u.punct}}</span>
 </span>
</template>
<style scoped>
.annotated{display:flex;flex-wrap:wrap;align-items:flex-end;row-gap:4px;font-size:17px;line-height:1.28}
.unit{display:inline-flex;align-items:flex-end;white-space:nowrap}
.pair{display:inline-grid;justify-items:center;padding-inline:2px;min-width:1.3em}
small{font:500 var(--annotation-size,12px)/1.4 system-ui,sans-serif;color:#476f67;min-height:1.4em}
</style>
