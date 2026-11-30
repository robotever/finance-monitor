<template>
 <header class="app-header"><RouterLink to="/" class="app-brand" aria-label="Finance Monitor 首页"><span class="app-brand__mark">F<span>·</span></span><h1>FINANCE<span> MONITOR</span></h1><small v-if="localHome" class="app-local-label">本地</small></RouterLink><nav class="app-tools" aria-label="工作台"><RouterLink to="/news">财经资讯</RouterLink><a href="/breakout.html">突破回测</a></nav></header>
 <NewsTicker v-if="route.name==='home'" :items="store.tickerItems" :loading="store.liveLoading" :error="store.liveError"/>
</template>
<script setup lang="ts">
import {useRoute} from 'vue-router'
import {useNewsStore} from '@/stores/news'
import NewsTicker from './NewsTicker.vue'
const store=useNewsStore(),route=useRoute()
const localHome=import.meta.env.VITE_LOCAL_HOME==='true'
</script>

<style scoped>.app-tools{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}.app-tools a{color:#d0faa3;border:1px solid #4b6747;padding:4px 9px;border-radius:4px;font-size:12px}.app-local-label{font-size:10px;letter-spacing:0;color:#8ba3bb;border:1px solid #2b5269;border-radius:4px;padding:2px 5px;margin:0}</style>
