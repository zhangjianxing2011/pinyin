<script setup lang="ts">
import {useRoute} from 'vue-router'
import Icon from './components/Icon.vue'
import {toast} from './application/study'
const route=useRoute()
</script>
<template>
 <main class="shell" :class="{tabbed:route.path==='/'||route.path==='/book',preferences:route.path==='/about'}">
   <router-view v-slot="{ Component }"><component :is="Component" /></router-view>
 </main>
 <nav class="tabs" v-if="route.path==='/'||route.path==='/book'" aria-label="主导航">
  <router-link to="/" replace><Icon name="search" :size="23"/>查字词</router-link>
  <router-link to="/book" replace><Icon name="book" :size="24"/>错字集</router-link>
 </nav>
 <div v-if="toast.message" role="status" class="toast"><span>{{toast.message}}</span><button v-if="toast.action" @click="toast.action?.()">{{toast.label}}</button></div>
</template>
