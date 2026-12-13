<template>
 <section class="dragon-top" aria-label="龙虎榜概念净额">
  <header>
   <a class="dragon-entry" :href="link()" target="_blank" rel="noopener">龙虎榜概念净额 <span>拓扑台 ↗</span></a>
   <time v-if="top" :datetime="top.date">{{top.date}} · 全部榜 · 亿元</time>
  </header>
  <div v-if="top" class="sides">
   <div v-for="side in sides" :key="side" :class="side">
    <strong>{{side==='inflow'?'净流入':'净流出'}}前五</strong>
    <a v-for="([name,cents],i) in top[side]" :key="name" :href="link(name,side)" :title="name+' '+amount(cents)+' 亿'" target="_blank" rel="noopener">
     <i :style="{width:Math.abs(cents)*100/maximum+'%'}"></i>
     <small>{{i+1}}</small><span>{{name}}</span><b>{{amount(cents)}}</b>
    </a>
    <small v-if="!top[side].length">当日无符合概念</small>
   </div>
  </div>
  <small v-else>{{loading?'读取榜单中…':'暂无已核验的概念排名'}}</small>
 </section>
</template>

<script setup lang="ts">
import {computed} from 'vue'
import type {MarketObservationPayload} from '@/features/market-observation/model.mjs'
const props=defineProps<{top?:MarketObservationPayload['dragonTop'];loading:boolean}>()
const sides=['inflow','outflow'] as const
const maximum=computed(()=>Math.max(1,...sides.map(side=>Math.abs(props.top?.[side][0]?.[1]??0))))
function amount(cents:number){
 const sign=cents>0?'+':'−'
 return sign+(Math.abs(cents)<1e7?'<0.001':(Math.abs(cents)/1e10).toFixed(3))
}
function link(concept?:string,side?:string){
 if(!props.top)return '/dragon.html'
 const params=new URLSearchParams({days:'1',date:props.top.date})
 if(concept&&side){params.set('concept',concept);params.set('side',side)}
 return '/dragon.html?'+params
}
</script>

<style scoped>
.dragon-top{container-type:inline-size;min-width:0;background:#162427;border:1px solid #345157;border-top:2px solid #acf05d;border-radius:7px;padding:7px 10px 8px;font-size:12px}
header{display:flex;justify-content:space-between;align-items:center;gap:3px 8px;flex-wrap:wrap;margin-bottom:4px}
a{color:#e6f0ef;text-decoration:none}
.dragon-entry{font-size:13px;font-weight:650}
.dragon-entry span{color:#adf45d;font-size:11px;margin-left:4px}
time,small{font-size:11px;color:#a6bcbe}
.sides{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.inflow{--tone:#ff826e}.outflow{--tone:#44d7b4}
strong,b{color:var(--tone);font-weight:600}
.sides a{display:grid;grid-template-columns:11px minmax(0,1fr) auto;align-items:center;gap:4px;position:relative;padding:0 4px;line-height:22px;border-bottom:1px solid #263739;font-variant-numeric:tabular-nums}
.sides a:hover,.sides a:focus-visible{background:#30474b}
i{position:absolute;background:var(--tone);opacity:.09;height:85%;pointer-events:none}
.sides span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@container(max-width:365px){.sides{gap:7px}.sides a{font-size:11px;padding:0 1px;gap:2px;grid-template-columns:8px minmax(0,1fr) auto}}
</style>
