<template>
 <section class="margin-observation" aria-labelledby="margin-title" :aria-busy="loading">
  <header><h3 id="margin-title">融资余额</h3><div class="margin-actions"><span v-if="data" class="margin-unit">亿元</span><time :datetime="data?.date">{{ data?.date ?? '待更新' }}</time><button type="button" aria-label="刷新融资余额" :disabled="loading" @click="refresh">{{ loading ? '刷新中…' : '刷新' }}</button></div></header>
  <p v-if="error" class="margin-status" role="status">{{ error }}</p>
  <template v-if="data">
   <dl class="margin-metrics" aria-label="沪深融资余额及增减，单位亿元">
    <div><dt>当日余额</dt><dd data-margin-balance>{{ formatTurnover(data.balanceCny) }}</dd></div>
    <div v-for="(change,i) in data.changes" :key="periods[i]"><dt>{{periods[i]}}日增减</dt><dd :class="{positive:change!==null&&change>0,negative:change!==null&&change<0}">{{ formatTurnover(change,true) }}</dd></div>
   </dl>
   <div class="margin-chart">
    <div class="margin-chart-header"><h4>融资余额 / 沪深 A 股总市值 <strong>{{ pct(data.ratioPct) }}</strong></h4><div class="margin-actions" role="group" aria-label="融资历史范围"><button v-for="range in ranges" :key="range.months" type="button" :aria-pressed="months===range.months" @click="setRange(range.months)">{{range.label}}</button></div></div>
    <svg v-if="plot.path" viewBox="0 0 640 230" role="img" tabindex="0" aria-label="融资余额占沪深 A 股总市值历史走势图，用左右键查看交易日" @pointermove="pointAt" @pointerleave="cursor=null" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
     <g v-for="tick in plot.ticks" :key="tick.value"><line x1="90" x2="624" :y1="tick.y" :y2="tick.y"/><text x="80" :y="tick.y+4" text-anchor="end">{{tick.value.toFixed(2)}}%</text></g>
     <path class="margin-line" :d="plot.path"/>
     <template v-if="marker"><line class="margin-marker" :x1="marker.x" :x2="marker.x" y1="20" y2="192"/><circle :cx="marker.x" :cy="marker.y" r="4"/></template>
     <text x="90" y="219">{{series[0]?.date}}</text><text x="624" y="219" text-anchor="end">{{series.at(-1)?.date}}</text>
    </svg>
    <p v-else class="margin-status">该区间暂无同日总市值比例</p>
    <div v-if="reading" class="margin-reading"><time :datetime="reading.date">{{reading.date}}</time><strong>{{pct(reading.value)}}</strong><span>余额 {{formatTurnover(reading.balanceCny)}} 亿</span></div>
   </div>
   <details class="margin-method"><summary>数据来源与口径</summary><p>沪市＋深市融资余额，按披露交易日更新。分母为同日沪深 A 股总市值，含限售股份。1、5、20 日增减取对应交易日余额之差。</p><a href="https://data.eastmoney.com/rzrq/total.html" target="_blank" rel="noopener noreferrer">融资余额</a><a href="https://www.sse.com.cn/market/stockdata/overview/day/" target="_blank" rel="noopener noreferrer">上交所</a><a href="https://www.szse.cn/market/overview/index.html" target="_blank" rel="noopener noreferrer">深交所</a></details>
  </template>
  <p v-else-if="!error" class="margin-status" role="status">正在读取融资余额…</p>
 </section>
</template>

<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,shallowRef} from 'vue'
import {deriveMarginObservation,type MarginView} from '@/features/margin-observation/model.mjs'
import {chartGeometry,formatTurnover,rangeStart} from '@/features/market-observation/turnover-chart.mjs'

const data=shallowRef<MarginView|null>(null),loading=ref(false),error=ref(''),months=ref(12),cursor=ref<number|null>(null)
const periods=[1,5,20],ranges=[{months:3,label:'3月'},{months:6,label:'6月'},{months:12,label:'1年'}]
const series=computed(()=>{const rows=data.value?.series??[];return rows.slice(rangeStart(rows,months.value))})
const plot=computed(()=>chartGeometry(series.value,true))
const index=computed(()=>cursor.value??series.value.length-1)
const reading=computed(()=>series.value[index.value])
const marker=computed(()=>plot.value.coordinates[index.value])
const pct=(value:number|null)=>value===null?'—':`${value.toFixed(3)}%`
let controller:AbortController|undefined,timer:ReturnType<typeof setInterval>|undefined,alive=true
function setRange(range:number){months.value=range;cursor.value=null}
function step(by:number){cursor.value=Math.min(series.value.length-1,Math.max(0,index.value+by))}
function pointAt(event:PointerEvent){
 const svg=event.currentTarget as SVGSVGElement
 const transform=svg.getScreenCTM()
 if(!transform)return
 const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse())
 cursor.value=Math.max(0,Math.min(series.value.length-1,Math.round((point.x-90)/534*(series.value.length-1))))
}
async function refresh(){
 if(loading.value)return
 loading.value=true;controller=new AbortController()
 try{
  const response=await fetch('/api/market-radar/margin',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])})
  if(!response.ok)throw Error('MARGIN_UNAVAILABLE')
  const value=deriveMarginObservation(await response.json())
  if(alive){data.value=value;error.value='';cursor.value=null}
 }catch{if(alive)error.value=data.value?'刷新未成功，保留上次披露数据':'融资余额暂未取得'}
 finally{if(alive)loading.value=false}
}
onMounted(()=>{void refresh();timer=setInterval(()=>{if(!document.hidden)void refresh()},300000)})
onUnmounted(()=>{alive=false;controller?.abort();clearInterval(timer)})
defineExpose({refresh})
</script>

<style scoped>
.margin-observation{min-width:0;background:#172529;border:1px solid #345157;border-top:2px solid #82e6e4;border-radius:7px;padding:8px 10px;color:#c6d9e8;font-variant-numeric:tabular-nums}
.margin-observation header,.margin-chart-header,.margin-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.margin-observation header,.margin-chart-header{justify-content:space-between}.margin-observation h3{margin:0;color:#82e6e4;font-size:13px;font-weight:600}.margin-observation time,.margin-unit{color:#8eacbd;font-size:10px}
.margin-observation button{background:#122b3d;border:1px solid #2c4a60;border-radius:4px;padding:3px 6px;color:#b5d1df;font-size:10px;cursor:pointer}.margin-observation button[aria-pressed="true"]{background:#22506a;border-color:#5195b0;color:#d5f6ff}.margin-observation :is(button,svg):focus-visible{outline:2px solid #82e6e4;outline-offset:2px}
.margin-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:6px 0}.margin-metrics>div{border:1px solid #294257;border-radius:5px;background:#102637;padding:5px}.margin-metrics dt,.margin-reading,.margin-status,.margin-method{font-size:10px;color:#9bb7c8}.margin-metrics dd{margin:2px 0 0;font-size:clamp(11px,3.8cqi,14px);white-space:nowrap}.margin-metrics .positive{color:#ef9294}.margin-metrics .negative{color:#71c6aa}
.margin-chart{border:1px solid #294257;border-radius:6px;padding:5px;background:#102637}.margin-chart h4{margin:0;color:#a6c1ce;font-size:11px;font-weight:400}.margin-chart h4 strong,.margin-reading strong{color:#82e6e4}.margin-chart svg{display:block;width:100%;height:auto}.margin-chart svg text{font-size:16px;fill:#9eb8c9}.margin-chart svg line{stroke:#2c4b60;stroke-dasharray:4 4}.margin-chart svg .margin-marker{stroke:#9bb7c8}.margin-line{fill:none;stroke:#82e6e4;stroke-width:2;vector-effect:non-scaling-stroke}.margin-chart circle{fill:#82e6e4}.margin-reading{display:flex;justify-content:center;flex-wrap:wrap;gap:8px}.margin-method{margin-top:5px;line-height:1.6}.margin-method a{margin-right:8px;color:#9ad5e3}.margin-method summary{cursor:pointer}.margin-status{margin:5px 0}
</style>
