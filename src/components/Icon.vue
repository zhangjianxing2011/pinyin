<script setup lang="ts">
defineProps<{name:string;size?:number}>()
const paths:Record<string,string>={
 play:'M6 4L20 12L6 20Z',
 pause:'M8 5V19M16 5V19',
 list:'M8 6H21M8 12H21M8 18H21M3 6H4M3 12H4M3 18H4',
 archive:'M3 4H21V8H3ZM5 8V20H19V8M10 12H14',
 export:'M12 15V3M7 8L12 3L17 8M4 14V20H20V14',
 import:'M12 3V15M7 10L12 15L17 10M4 14V20H20V14',
 print:'M6 8V3H18V8M6 17H3V8H21V17H18M6 14H18V21H6ZM17 11H18',
 search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
 save:'M6 3H18Q19 3 19 5V21L12 16L5 21V5Q5 3 6 3Z',
 book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 arrow:'M4 12H20M14 6L20 12L14 18',
 back:'M15 5L8 12L15 19',next:'M9 5L16 12L9 19',
 plus:'M12 5V19M5 12H19',check:'M4 12L9 17L20 6',
 close:'M6 6L18 18M6 18L18 6',
 info:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M12 11V16M12 7V7.4',
 grid:'M3 5Q3 3 5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19ZM3 12H21M12 3V21',
 history:'M3 10A9 9 0 1 1 5 18M3 4V10H9M12 7V12L16 14',
 trash:'M3 6H21M9 3H15M5 6L6 20Q6 21 8 21H16Q18 21 18 20L19 6M10 10V17M14 10V17',
 down:'M6 9L12 15L18 9', pen:'M4 16L16 4Q17 3 18 4L20 6Q21 7 20 8L8 20L3 21ZM14 6L18 10M13 21H21',
 swap:'M4 8H19L15 4M20 16H5L9 20'
}
</script>
<template><svg :width="size||20" :height="size||20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="paths[name]"/></svg></template>
