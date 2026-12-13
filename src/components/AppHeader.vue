<template>
 <header class="app-header" :class="{desk:route.name==='home'}"><RouterLink to="/" class="app-brand" aria-label="Finance Monitor 首页"><span class="app-brand__mark">F<span>·</span></span><h1>FINANCE<span> MONITOR</span></h1><small v-if="localHome" class="app-local-label">本地</small></RouterLink>
 <nav v-if="route.name==='home'" class="quick-nav" aria-label="看板定位">
  <button v-for="[id,label] in links" :key="id" @click="jump(id)">{{label}}</button>
  <select aria-label="快速定位" @change="pick">
   <option value="">定位</option>
   <option v-for="[id,label] in links" :key="id" :value="id">{{label}}</option>
  </select>
 </nav>
 <nav class="app-tools" aria-label="工作台"><RouterLink to="/news">财经资讯</RouterLink><a href="/breakout.html">突破回测</a></nav></header>
 <NewsTicker v-if="route.name==='home'" :items="store.tickerItems" :loading="store.liveLoading" :error="store.liveError"/>
</template>
<script setup lang="ts">
import {useRoute} from 'vue-router'
import {useNewsStore} from '@/stores/news'
import NewsTicker from './NewsTicker.vue'
const store=useNewsStore(),route=useRoute()
const links=[['market-observation','市场观测'],['market-research-radar','市场风向'],['sector-research','板块研究'],['global-charts','全球联动'],['cross-market-risk','跨市场风险']] as const
function jump(id:string){
 const el=document.getElementById(id)
 if(!el)return
 if(id==='market-observation')window.scrollTo(0,0)
 else el.scrollIntoView({block:'start'})
 el.setAttribute('tabindex','-1')
 el.focus({preventScroll:true})
}
function pick(event:Event){
 const select=event.target as HTMLSelectElement
 jump(select.value)
 select.value=''
}
const localHome=import.meta.env.VITE_LOCAL_HOME==='true'
</script>

<style scoped>
.app-header.desk{position:sticky;top:0;z-index:18;background:#081420fa;max-width:none;padding-inline:20px;border-bottom:1px solid #253839}
.quick-nav{display:flex;align-items:center;margin-left:12px;gap:4px}
.quick-nav button,.quick-nav select{background:transparent;color:#bad2d6;border:none;border-radius:4px;padding:7px 10px;font-size:13px;cursor:pointer}
.quick-nav button:hover,.quick-nav button:focus-visible{background:#1e373b;color:#b9ef7e}
.quick-nav select{display:none;background:#142b36;color:#a7e4dc;padding:6px 2px;width:62px}
@media(max-width:980px){
 .quick-nav button{display:none}
 .quick-nav select{display:block}
 .quick-nav{margin-left:0}
 .app-header.desk{gap:6px;padding-inline:10px}
 .desk .app-tools{gap:4px;flex-wrap:nowrap}
 .desk .app-tools a{font-size:11px;padding:5px;white-space:nowrap}
}
@media(max-width:485px){.desk .app-brand h1{display:none}.desk .app-brand{gap:4px}}
.app-tools{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}.app-tools a{color:#d0faa3;border:1px solid #4b6747;padding:4px 9px;border-radius:4px;font-size:12px}.app-local-label{font-size:10px;letter-spacing:0;color:#8ba3bb;border:1px solid #2b5269;border-radius:4px;padding:2px 5px;margin:0}</style>
