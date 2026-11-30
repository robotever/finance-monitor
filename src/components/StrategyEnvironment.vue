<template>
 <aside class="strategy-environment" aria-labelledby="strategy-environment-title" :aria-busy="loading" data-strategy-environment>
  <header class="environment-header">
   <h3 id="strategy-environment-title">四策略环境观察</h3>
   <span role="status" :class="{'environment-warning':error || outdated || data?.state==='证据不足'}">{{updateStatus}}</span>
  </header>
  <template v-if="data">
   <div class="environment-result">
    <time :datetime="data.marketDate">{{data.marketDate}} 收盘</time>
    <strong data-strategy-summary>{{matchText}}</strong>
   </div>
   <details v-if="data.breakout.recent.length" class="environment-history">
    <summary>查看历史数据</summary>
    <table>
     <caption>近 {{data.breakout.recent.length}} 个交易日突破留存</caption>
     <thead><tr><th scope="col">交易日</th><th scope="col">守线 / 突破</th><th scope="col">留存率</th></tr></thead>
     <tbody><tr v-for="row in data.breakout.recent.slice().reverse()" :key="row.date">
      <th scope="row"><time :datetime="row.date">{{row.date}}</time></th>
      <td>{{row.total ? n(row.held) + ' / ' + n(row.total) : '—'}}</td>
      <td>{{row.percent === null ? '—' : row.percent.toFixed(1) + '%'}}</td>
     </tr></tbody>
    </table>
   </details>
  </template>
 </aside>
</template>

<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,shallowRef} from 'vue'
import {loadStrategyEnvironment,isStrategyEnvironmentOutdated,type StrategyEnvironmentPayload} from '@/features/strategy-environment/model.mjs'
const data=shallowRef<StrategyEnvironmentPayload|null>(null),loading=ref(false),error=ref(''),clock=ref(Date.now())
const outdated=computed(()=>data.value ? isStrategyEnvironmentOutdated(data.value,clock.value) : false)
const updateStatus=computed(()=>{
 if(loading.value)return '读取中'
 if(error.value)return '更新失败'
 const snapshot=data.value
 if(!snapshot)return '暂无数据'
 if(outdated.value)return snapshot.expectedMarketDate>snapshot.marketDate
  ? `待更新至 ${snapshot.expectedMarketDate.slice(5)}` : '待更新'
 if(snapshot.state==='证据不足')return '数据未齐'
 return snapshot.status==='partial' ? '已更新 · 部分数据缺项' : '已更新'
})
const matchText=computed(()=>{
 const snapshot=data.value
 if(!snapshot||outdated.value||snapshot.state==='证据不足')return '匹配：待判定'
 const matches=snapshot.strategies.filter(row=>row.matched).map(row=>row.name)
 return matches.length ? `匹配：${matches.join('、')}` : '暂无优先匹配'
})
let controller:AbortController|undefined,timer:ReturnType<typeof setInterval>|undefined,alive=true
function n(value:number|null){return value===null ? '—' : value.toLocaleString('zh-CN')}
async function refresh(){
 if(loading.value)return
 clock.value=Date.now();loading.value=true;controller=new AbortController()
 try{const result=await loadStrategyEnvironment({signal:AbortSignal.any([controller.signal,AbortSignal.timeout(32000)])});if(alive){data.value=result;error.value=''}}
 catch{if(alive)error.value='更新失败'}
 finally{if(alive)loading.value=false}
}
function visible(){clock.value=Date.now();if(!document.hidden)void refresh()}
onMounted(()=>{void refresh();timer=setInterval(visible,300000);document.addEventListener('visibilitychange',visible)})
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
.environment-history table{width:100%;margin-top:5px;border-collapse:collapse;font-variant-numeric:tabular-nums}
.environment-history caption{text-align:left;padding:2px 0;color:#a7d6e4}
.environment-history th,.environment-history td{text-align:right;padding:3px 4px;border-bottom:1px solid #345157;font-weight:400}
.environment-history th:first-child{text-align:left;padding-left:0}
</style>
