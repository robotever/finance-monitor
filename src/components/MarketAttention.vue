<template>
 <ObservationRanks id="market-attention" title="个股热度" unit="同花顺 · 热度前五" :columns="ranks">
 <details class="observation-detail attention">
  <summary>完整热榜与排名走势</summary>
  <div class="attention-body">
   <div class="attention-controls" role="group" aria-label="热度榜类型">
    <button v-for="id in ATTENTION_LISTS" :key="id" type="button" class="quiet-button" :aria-pressed="id === selected" @click="selected = id">{{ labels[id] }}</button>
   </div>
   <p class="attention-source"><a href="https://fuyao.aicubes.cn/docs/api-reference/hot-list-data/" target="_blank" rel="noopener noreferrer">同花顺热榜</a><time v-if="board" :datetime="board.asOf">{{ formatTime(board.asOf) }} 北京时间</time></p>
   <div v-if="board?.rows.length" class="attention-table" tabindex="0" aria-label="个股热度榜单">
    <table><thead><tr><th scope="col">排名</th><th scope="col">证券</th><th scope="col">热度</th><th scope="col">升降</th></tr></thead>
     <tbody><tr v-for="row in board.rows" :key="row.code"><td>{{ row.rank }}</td><th scope="row">{{ row.name }}<small>{{ row.code }}</small></th><td>{{row.heat ?? '—'}}</td><td :class="{rising: row.rankChange != null && row.rankChange > 0, falling: row.rankChange != null && row.rankChange < 0}">{{ row.rankChange == null ? '—' : row.rankChange > 0 ? `↑${row.rankChange}` : row.rankChange < 0 ? `↓${-row.rankChange}` : '持平' }}</td></tr></tbody>
    </table>
   </div>
   <p v-else role="status">{{ board ? '该时点暂无上榜记录。' : '此榜尚未取得有效快照。' }}</p>
   <section v-if="leaders.length" class="attention-history" aria-labelledby="attention-history-title">
    <header><h4 id="attention-history-title">近 30 日排名</h4><label>24 小时榜前 3 名<select v-model="chosen" aria-label="排名走势证券"><option v-for="row in leaders" :key="row.code" :value="row.code">{{ row.name }}</option></select></label></header>
    <template v-if="points.length">
     <svg viewBox="0 0 320 112" role="img" :aria-label="`自然日排名，首日 ${points[0]?.rank}，末日 ${last?.rank}，第 1 名在上方`">
      <path d="M42,12 H310 M42,52 H310 M42,92 H310" class="attention-grid"/>
      <text x="3" y="16">第1名</text><text x="3" y="96">{{ bottom }}</text>
      <path :d="line" class="attention-line"/>
      <circle v-for="point in points" :key="point.date" :cx="x(point.date)" :cy="y(point.rank)" r="2.5"><title>{{ point.date }} · 第 {{ point.rank }} 名</title></circle>
      <text x="42" y="109">{{ dateLabel(start) }}</text><text x="310" y="109" text-anchor="end">{{dateLabel(end)}}</text>
     </svg>
     <p><time :datetime="last?.date">{{ last?.date }}</time> · 第 {{ last?.rank }} 名 · {{ points.length }} 个有效点</p>
    </template>
    <p v-else>该证券暂无可核验的排名走势。</p>
   </section>
   <p class="attention-footnote">关注度按榜单各自时点显示，与行情快照时间独立。</p>
  </div>
 </details>
 </ObservationRanks>
</template>

<script setup lang="ts">
import ObservationRanks from './ObservationRanks.vue'
import {computed,ref,watch} from 'vue'
import {ATTENTION_LISTS,type AttentionListId,type MarketAttentionPayload} from '@/features/market-observation/model.mjs'

const props=defineProps<{data?:MarketAttentionPayload}>()
const labels:Record<AttentionListId,string>={day:'24小时',hour:'小时',surgeDay:'日飙升',surgeHour:'小时飙升'}
const selected=ref<AttentionListId>('day'),chosen=ref('')
const board=computed(()=>props.data?.lists[selected.value])
const leaders=computed(()=>props.data?.lists.day?.rows.slice(0,3)??[])
watch(leaders,rows=>{if(!rows.some(row=>row.code===chosen.value))chosen.value=rows[0]?.code??''},{immediate:true})
const points=computed(()=>props.data?.history[chosen.value]??[])
const last=computed(()=>points.value.at(-1))
const dayMs=86400000
const end=computed(()=>props.data?new Date(Date.parse(props.data.collectedAt)+8*3600000).toISOString().slice(0,10):'')
const start=computed(()=>end.value?new Date(Date.parse(end.value)-29*dayMs).toISOString().slice(0,10):'')
const bottom=computed(()=>Math.max(2,...points.value.map(point=>point.rank)))
const x=(date:string)=>42+268*(Date.parse(date)-Date.parse(start.value))/(29*dayMs)
const y=(rank:number)=>12+80*(rank-1)/(bottom.value-1)
const line=computed(()=>points.value.map((point,index,series)=>{
 const previous=series[index-1]
 return `${previous&&Date.parse(point.date)-Date.parse(previous.date)===dayMs?'L':'M'}${x(point.date)},${y(point.rank)}`
}).join(' '))
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const formatTime=(value:string)=>clock.format(new Date(value))
const dateLabel=(date:string)=>date.slice(5)
const ranks=computed(()=> (['day','hour'] as const).map(id=>{
 const list=props.data?.lists[id], rows=list?.rows.slice(0,5)??[]
 const peak=Math.max(1,...rows.map(row=>Number(row.heat)||0))
 return {name:id==='day'?'24小时榜':'小时榜',date:list?formatTime(list.asOf):'',empty:list?'暂无上榜记录':'暂无快照',
  rows:rows.map(row=>{
   const n=Number(row.heat)
   return {name:row.name,value:row.heat==null?'—':n>=10000?(n/10000).toFixed(1)+'万':String(n),
    hint:row.code+' '+row.name+' · '+(row.heat??'—'),bar:100*n/peak}
  })}
}))
</script>

<style scoped>
.attention{border-top:1px solid #345157;padding-top:5px;margin-top:6px}.attention summary{cursor:pointer;color:#a7d6e4;font-size:11px;justify-content:space-between;align-items:center;gap:8px}.attention summary span,.attention-source,.attention-footnote{color:#8eaaa9;font-size:11px}.attention-body{padding-top:8px}.attention-controls{display:flex;gap:4px;flex-wrap:wrap}.attention-controls button{padding:3px 6px;border:1px solid #3a595a;border-radius:4px;color:#b5d1d0;background:#192a2d;font:inherit;font-size:11px;cursor:pointer}.attention-controls button:focus-visible,.attention-table:focus-visible,.attention-history select:focus-visible{outline:2px solid #80e7d6;outline-offset:2px}.attention-controls [aria-pressed=true]{color:#e5fffa;border-color:#76ccbf;background:#244745}.attention-source{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;margin:7px 0}.attention-source a{color:#9edfd7}.attention-table{overflow:auto;max-height:240px;border:1px solid #2c4044;border-radius:4px}.attention-table table{width:100%;border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums}.attention-table td,.attention-table th{padding:5px 6px;text-align:right;border-bottom:1px solid #273c40;white-space:nowrap}.attention-table th:nth-child(2),.attention-table tbody th{text-align:left}.attention-table thead th{position:sticky;top:0;background:#1a282b;color:#a6c4c3;font-weight:500}.attention-table tbody th{color:#dae9e7;font-weight:500}.attention-table small{display:block;color:#86a3a4;font-size:9px}.rising{color:#ff9b88}.falling{color:#6ddfc0}.attention-history{margin-top:8px;border-top:1px solid #2c4044;padding-top:6px}.attention-history header{display:flex;gap:5px;align-items:center;justify-content:space-between;flex-wrap:wrap}.attention-history h4{margin:0;color:#d4ede9;font-size:12px}.attention-history label,.attention-history p{font-size:10px;color:#99b5b4}.attention-history select{margin-left:4px;color:#d4ede9;background:#203438;border:1px solid #395c5b;border-radius:4px;max-width:135px}.attention-history svg{width:100%;display:block}.attention-history svg text{fill:#9ebdbb;font-size:9px}.attention-history svg circle{fill:#80e7d6}.attention-grid,.attention-line{fill:none;stroke-width:1}.attention-grid{stroke:#344e50;stroke-dasharray:3 2}.attention-line{stroke:#80e7d6;stroke-width:1.75}.attention-footnote{margin-bottom:0}
</style>
