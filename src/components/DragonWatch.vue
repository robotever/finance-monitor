<template>
 <section class="watch" aria-label="龙虎榜机构与游资观察">
  <header><a class="entry" :href="base" target="_blank" rel="noopener">龙虎榜机构与游资观察 ↗</a>
   <div><button v-for="k in sides" :key="k" :aria-pressed="side===k" @click="side=k">{{k==='inflow'?'净买入':'净卖出'}}</button></div>
  </header>
  <template v-if="data">
   <footer><span>{{data.date}} · 全部榜 · 一日 · 亿元</span><span>游资榜 {{data.seats}} 席</span><a :href="download" download="dragon-tiger-watch.html">离线版 ↓</a></footer>
   <div class="totals">
    <a :href="base" target="_blank" rel="noopener">榜单净额 <b :class="tone(data.net)">{{money(data.net)}}</b></a>
    <a v-if="leader" class="adjusted" :href="link(1,leader[0],'inflow')" target="_blank" rel="noopener" :title="'剔除游资净买入第一名 '+leader[1]+'（'+money(leader[2])+' 亿元）后的游资净额'">
     游资剔除净买入首位（{{leader[1]}}） <b :class="tone(data.hotExLeader)">{{money(data.hotExLeader)}}</b>
    </a>
    <span v-else>{{data.groups[1]?.count?'游资无净买入股可剔除':'游资净额未披露'}}</span>
   </div>
   <div class="columns">
    <article v-for="(g,i) in data.groups" :key="i">
     <a class="label" :href="link(i)" target="_blank" rel="noopener">{{i?'游资':'机构'}}净额 · {{g.count}} 只 <b :class="tone(g.total)">{{money(g.total)}}</b></a>
     <a v-for="([code,name,net],rank) in g[side]" :key="code" class="stock" :href="link(i,code)" :title="name+' '+code" target="_blank" rel="noopener">
      <small>{{rank+1}}</small><span>{{name}}</span><b :class="tone(net)">{{money(net)}}</b>
     </a>
     <small v-if="!g[side].length">暂无符合项</small>
    </article>
   </div>
  </template>
  <small v-if="error">本次未更新{{data?'，保留上次数据':''}}</small>
  <small v-else-if="!data">正在读取三榜…</small>
 </section>
</template>
<script setup lang="ts">
import {computed,ref,onMounted,onUnmounted} from 'vue'
type Row=[string,string,number]
type Group={total:number|null;count:number;inflow:Row[];outflow:Row[]}
const sides=['inflow','outflow'] as const
const side=ref<typeof sides[number]>('inflow')
const data=ref<{groups:Group[];date:string;seats:number;net:number|null;hotExLeader:number|null}>()
const leader=computed(()=>data.value?.groups[1]?.inflow[0])
const base='/api/market-observation?watch=1',download='/api/market-observation?watch=download'
const error=ref(false)
const tone=(v:number|null)=>v===null||!v?'':v>0?'buy':'sell'
function money(v:number|null){
 if(v===null)return '—'
 return (v>0?'+':v<0?'−':'')+(v&&Math.abs(v)<1e7?'<0.001':(Math.abs(v)/1e10).toFixed(3))
}
function link(i:number,code='',direction=side.value){
 return base+'#'+new URLSearchParams({board:'all',metric:i?'hot':'org',code,date:data.value?.date??'',side:direction})
}
let controller:AbortController|undefined
async function refresh(){
 if(controller)return
 controller=new AbortController()
 try{
  const r=await fetch('/api/market-observation?watch=summary',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])})
  if(!r.ok)throw Error()
  const v=await r.json()
  if(v?.scope!=='all-1d'||v.groups?.length!==2||!v.date)throw Error()
  data.value=v;error.value=false
 }catch{error.value=true}finally{controller=undefined}
}
onMounted(refresh)
onUnmounted(()=>controller?.abort())
defineExpose({refresh})
</script>
<style scoped>
.watch{min-width:0;background:#162427;border:1px solid #345157;border-top:2px solid #78dedb;border-radius:7px;padding:7px 10px 8px;font-size:12px;container-type:inline-size}
header,footer,.label,.totals{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px}
a{color:#e6f0ef;text-decoration:none}.entry{font-size:13px;font-weight:650}button{padding:3px 5px;color:#b9cbcd;font-size:11px;cursor:pointer;border-radius:4px}
button[aria-pressed=true]{color:#102021;background:#8fe5de}
footer,small{font-size:11px;color:#a6bcbe}footer{margin:4px 0}footer a,.label{color:#97e2df}
.totals{font-size:11px;background:#102022;padding:4px 5px;margin:4px 0;border-radius:4px}
.totals b{font-size:12px;margin-left:2px}
.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.stock{display:grid;grid-template-columns:10px minmax(0,1fr) auto;align-items:center;gap:3px;line-height:22px;border-bottom:1px solid #263739}
.stock span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}a:hover,a:focus-visible{background:#30474b}
.buy{color:#ff826e}.sell{color:#44d7b4}b{font-variant-numeric:tabular-nums;font-weight:600}
@container(max-width:365px){.columns{gap:7px}.stock,.label{font-size:11px}}
</style>
