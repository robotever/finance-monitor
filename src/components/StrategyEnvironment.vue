<template>
 <aside class="strategy-environment" aria-labelledby="strategy-environment-title" :aria-busy="loading" data-strategy-environment>
  <header class="environment-header">
   <h3 id="strategy-environment-title">综合研判</h3>
   <span role="status" :class="{'environment-warning':blocked}">{{status}}</span>
  </header>
  <div class="environment-result">
   <strong data-strategy-summary>{{blocked ? '暂停判断' : latest?.strategy || (loading?'读取中':'暂无记录')}}</strong>
   <time v-if="latest" :datetime="latest.snapshotAt">行情 {{latest.day.slice(5)}} {{latest.snapshotAt.slice(11,16)}}</time>
  </div>
  <p>{{blocked ? '本时段行情未确认，暂不沿用历史计划。' : latest?.plan}}</p>
  <template v-if="!blocked && latest?.allocation?.length">
   <div class="mix"><span v-for="(n,i) in latest.allocation" :key="i">{{assets[i]}}<b>{{n}}%</b><i :style="{width:n+'%'}"></i></span></div>
   <div v-if="changes!=null" class="delta">较 {{history[1]?.snapshotAt.slice(11,16)}} · {{changes ? changes+' 个百分点' : '配置未变'}}</div>
   <div class="caption">中性风险示例 · 1–5 个交易日 · 非投资建议</div>
   <p class="step"><b>确认</b>{{latest.add}}</p>
   <p class="step exit"><b>撤销</b>{{latest.cut}}</p>
   <p class="step"><b>选股</b>{{latest.selection}}</p>
   <details class="environment-history"><summary>{{latest.mode}} · {{latest.used?.length}} 组参考 · {{latest.generatedAt.slice(5,10)}} {{latest.generatedAt.slice(11,16)}} 北京</summary>
    <p>{{latest.used?.join(' · ')}}</p>
   </details>
  </template>
  <details v-if="history.length" class="environment-history">
   <summary>查看历史数据 · {{history.length}} 次</summary>
   <div class="records">
    <article v-for="row in history" :key="row.day+row.slot">
     <time :datetime="row.snapshotAt">{{row.day}} {{row.snapshotAt.slice(11,16)}} {{row.slot==='复研'?'复研 '+row.generatedAt.slice(5,10):row.slot==='回看'?'收盘回看':''}}</time>
     <b>{{row.strategy}}</b>
     <p>{{row.plan}}</p>
     <template v-if="row.allocation?.length">
      <p>示例 · {{row.allocation.map((n,i)=>assets[i]+n+'%').join(' ')}}</p>
      <p>确认 · {{row.add}}</p><p>撤销 · {{row.cut}}</p><p>选股 · {{row.selection}}</p>
     </template>
    </article>
   </div>
  </details>
 </aside>
</template>

<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,shallowRef} from 'vue'
import {reading,mixDelta} from '@/features/market-observation/scan.mjs'
import type {IntradayStrategy} from '@/features/strategy-environment/intraday.mjs'
defineProps<{intraday?:IntradayStrategy}>()
type Decision={day:string,slot:string,snapshotAt:string,generatedAt:string,strategy:string,plan:string,allocation?:number[],used?:string[],mode?:string,add?:string,cut?:string,selection?:string}
const assets=['宽基','行业','短债','黄金','现金']
const history=shallowRef<Decision[]>([]),loading=ref(false),error=ref(false),clock=ref(Date.now())
const latest=computed(()=>history.value[0])
const current=computed(()=>reading(latest.value,clock.value))
const blocked=computed(()=>error.value||current.value.blocked)
const status=computed(()=>error.value?'更新失败 · 仅供回看':!latest.value&&loading.value?'读取中':current.value.label)
const changes=computed(()=>{
 const delta=mixDelta(history.value)
 return delta?.map((v,i)=>v?assets[i]+(v>0?' +':' ')+v:'').filter(Boolean).join(' · ')
})
let controller:AbortController|undefined,timer:ReturnType<typeof setInterval>|undefined,alive=true
async function refresh(){
 if(loading.value)return
 clock.value=Date.now();loading.value=true;controller=new AbortController()
 try{
  const response=await fetch('/api/market-observation?plan=1',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])})
  if(!response.ok)throw Error()
  const rows=await response.json()
  if(!Array.isArray(rows)||!rows.every(r=>typeof r.plan==='string'&&typeof r.strategy==='string'&&Number.isFinite(Date.parse(r.snapshotAt))))throw Error()
  if(alive){history.value=rows;error.value=false}
 }catch{if(alive)error.value=true}
 finally{if(alive)loading.value=false}
}
function visible(){clock.value=Date.now();if(!document.hidden)void refresh()}
onMounted(()=>{void refresh();timer=setInterval(visible,60000);document.addEventListener('visibilitychange',visible)})
onUnmounted(()=>{alive=false;controller?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible)})
defineExpose({refresh})
</script>
<style scoped>
.strategy-environment{min-width:0;padding:8px 10px;border:1px solid #345157;border-top:2px solid #b9ef7e;border-radius:7px;background:#172529;align-self:start}
.environment-header,.environment-result{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px 8px}
.environment-header h3{margin:0;color:#b9ef7e;font-weight:600;font-size:13px}
.environment-header span,.environment-result time{font-size:10px;color:#a8bfc2}
.environment-header .environment-warning{color:#ffd181}
.environment-result{margin-top:4px}
.environment-result strong{font-size:11px;font-weight:600;color:#deeded}
.environment-history{margin-top:5px;font-size:10px;color:#b5c9cd}
.environment-history summary{cursor:pointer;width:fit-content;color:#a7d6e4}
.environment-history summary:focus-visible{outline:2px solid #82e6e4;outline-offset:3px}
.environment-result strong{color:#c6fa92;font-size:14px}
.strategy-environment p{font-size:12px;line-height:1.55;color:#dfefed;margin:3px 0}
.records{max-height:230px;overflow:auto}
.records article{padding:5px 0;border-top:1px solid #345157}
.records b{margin-left:6px;color:#c6fa92}
.mix{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:6px}
.mix span{position:relative;text-align:center;padding:4px 0;background:#203438;color:#b5cfd1;font-size:11px}
.mix b{display:block;color:#f2fffc;font-size:14px}
.mix i{position:absolute;bottom:0;left:0;height:2px;background:#a5e881}
.mix span:nth-child(n+3) i{background:#75d6dd}
.delta{font-size:11px;color:#a6e2d6;margin-top:4px}.caption{font-size:10px;color:#acc4c4;padding:3px 0}
.step b{color:#bbf986;margin-right:6px}
.exit b{color:#ffc480}
</style>
