<template>
 <section id="market-observation" class="market-observation terminal-panel" aria-labelledby="market-observation-title" :aria-busy="loading">
  <ModuleHeader title="市场观测" title-id="market-observation-title" :time-text="data ? `快照 · ${timeText(data.snapshotAt)}` : undefined" :datetime="data?.snapshotAt" time-title="来源快照时间（北京时间）；刷新读取最新已发布数据" :loading="loading" @refresh="refreshAll">市场观测 <button class="layout-toggle" :aria-pressed="editing" @click="editing=!editing;cancel()">{{editing?'完成布局':'调整布局'}}</button>
   <span v-if="data && pulse.counts" class="pulse">
    <span class="counts"><span class="rise">涨 {{pulse.counts[0]}}</span> 平 {{pulse.counts[1]}} <span class="fall">跌 {{pulse.counts[2]}}</span>
     <span class="balance" aria-hidden="true"><i v-for="(n,i) in pulse.counts" :key="i" :style="{flex:n}"/></span>
    </span>
    <span v-if="pulse.rise!=null && pulse.fall!=null">涨停 <b class="rise">{{pulse.rise}}</b> · 跌停 <b class="fall">{{pulse.fall}}</b></span>
    <span v-if="pulse.change!=null">成交额{{pulse.basis}} <b>{{pulse.change>0?'+':''}}{{pulse.change.toFixed(2)}}%</b></span>
   </span>
  </ModuleHeader>
  <div class="observation-body">
   <div v-if="editing" class="instructions">
    <span>拖动卡片标题或依次点选两张卡片换位</span>
    <button class="quiet-button" :disabled="!undo.length" @click="revert">撤销</button>
    <button class="quiet-button" @click="save(layout())">恢复默认</button>
   </div>
   <p v-if="unsaved" role="status">浏览器禁止保存布局，本次调整仅在当前页面生效。</p>
   <div ref="grid" class="observation-grid">
    <div v-for="column in observationColumns" :key="column.id" class="tile" :data-tile="column.id"
     :class="{picked:pick===column.id,target:target===column.id}"
     :style="{'--span':preferences.widths[column.id]}">
     <div class="tile-content">
      <div v-if="editing" class="tile-tools">
       <button class="handle" :aria-pressed="pick===column.id" @pointerdown="start($event,column.id)" @pointermove="move" @pointerup="end" @pointercancel="cancel" @keydown.esc="cancel" @click="keyboard($event,column.id)">⠿ {{names[column.id]}}</button>
       <select :aria-label="names[column.id]+'宽度'" :value="preferences.widths[column.id]" @change="resize(column.id,$event)">
        <option value="1">单列</option><option value="2">双列</option><option value="6">整行</option>
       </select>
      </div>
      <MarketResearchRadar v-if="column.id==='radar'" ref="radars"/>
     <StrategyEnvironment v-if="column.id === 'strategy'" ref="strategyEnvironments" :intraday="data?.strategyMatch"/>
     <EtfCapitalObservation v-if="column.id === 'etf'" ref="etfObservations"/>
     <p v-if="column.id === 'turnover' && !data" class="observation-card observation-empty" role="status">{{loading ? '正在读取市场观测数据…' : (error || '市场观测数据尚未发布')}}<button v-if="!loading" class="quiet-button" @click="refresh">重试</button></p>
     <template v-if="data">
     <p v-if="column.id === 'turnover' && (error || data.cached)" class="observation-status" role="status">{{error || '当前显示缓存快照，时间见标题栏'}}</p>
     <article v-for="group in column.groups" :key="group.id" class="observation-card" :data-observation-group="group.id" :aria-labelledby="`observation-${group.id}`">
     <header><h3 :id="`observation-${group.id}`">{{titles[group.id]}}</h3><time :datetime="group.id === 'turnover' && data.turnover ? data.turnover.asOf : group.asOf">{{timeText(group.id === 'turnover' && data.turnover ? data.turnover.asOf : group.asOf)}}</time></header>
     <MarketTurnover v-if="group.id === 'turnover' && data.turnover" :data="data.turnover"/>
     <details v-if="group.id === 'turnover' && data.turnover" class="observation-card-detail"><summary>成交集中度与历史量能</summary><dl class="observation-metrics"><div v-for="metric in group.metrics" :key="metric.id" class="observation-metric"><dt>{{metric.label}}</dt><dd :title="metricTitle(metric)"><strong>{{numberText(metric.value)}}</strong><span v-if="metric.value !== null" class="metric-unit">{{metric.unit}}</span></dd><span class="metric-date">{{modeText(metric.mode)}} · {{timeText(metric.date)}}</span></div></dl></details>
     <dl v-else class="observation-metrics">
      <div v-for="metric in group.metrics" :key="metric.id" class="observation-metric" :data-metric="metric.id">
       <dt>{{metric.label}}</dt>
       <dd :title="metricTitle(metric)"><strong>{{numberText(metric.value)}}</strong><span v-if="metric.value !== null" class="metric-unit">{{metric.unit}}</span><span v-else class="sr-only">{{missingReason(metric.reason)}}</span></dd>
       <span class="metric-date">{{modeText(metric.mode)}} · {{timeText(metric.date)}}</span>
      </div>
     </dl>
     <details v-if="group.id === 'breadth' && data.details.distribution.length" class="observation-card-detail" data-observation-detail="distribution">
      <summary>涨跌分布</summary>
      <div class="observation-distribution" role="img" aria-label="各涨跌区间股票家数">
       <div v-for="(bin, index) in data.details.distribution" :key="bin.label" :class="{'distribution-down': index < 3, 'distribution-up': index > 3}"><span>{{bin.count}}</span><i :style="{height: `${Math.max(2, bin.count / distributionMax * 48)}px`}"/><small>{{bin.label}}</small></div>
      </div>
     </details>
     <details v-if="group.id === 'relay'" class="observation-card-detail" data-observation-detail="relay">
      <summary>封板与昨日涨停明细</summary>
      <p>{{timeText(data.details.relay.date)}}：涨停 {{numberText(data.details.relay.upCount)}} 家，跌停 {{numberText(data.details.relay.downCount)}} 家，炸板 {{numberText(data.details.relay.openCount)}} 家，触板 {{numberText(data.details.relay.touchedCount)}} 家。</p>
      <p v-if="data.details.relay.ladder.length">连板梯队：{{data.details.relay.ladder.map(row => `${row.boards}板 ${row.count}家`).join(' · ')}}</p>
      <p>昨日涨停样本（{{timeText(data.details.relay.yesterdayLimitUp.date)}}）：{{data.details.relay.yesterdayLimitUp.matched}} / {{data.details.relay.yesterdayLimitUp.expected}} 家；今日平均涨幅 {{percentText(data.details.relay.yesterdayLimitUp.meanReturn)}}，晋级率 {{percentText(data.details.relay.yesterdayLimitUp.promotionRate)}}。</p>
      <section v-if="data.details.relay.reasonBreadth" class="relay-reasons" aria-labelledby="relay-reasons-title">
       <h4 id="relay-reasons-title">涨停原因分布</h4>
       <p>{{data.details.relay.reasonBreadth.date}} 涨停池 · {{data.details.relay.reasonBreadth.annotated}} / {{data.details.relay.reasonBreadth.sample}} 家有原因标签</p>
       <ul v-if="data.details.relay.reasonBreadth.tags.length" class="relay-reason-list">
        <li v-for="tag in data.details.relay.reasonBreadth.tags" :key="tag.label"><span>{{tag.label}}</span><strong>{{tag.count}} 家</strong></li>
       </ul>
       <p v-else>本批暂无可统计的原因标签。</p>
       <p>同花顺标注 · 个股可计入多个标签。</p>
      </section>
     </details>
    </article>
     </template>
     <MarginObservation v-if="column.id === 'margin'" ref="marginObservations"/>
     <DragonTop v-if="column.id==='concept'" :top="data?.dragonTop" :loading="loading"/>
     <DragonWatch v-if="column.id==='watch'" ref="watches"/>
     <MarketAttention v-if="column.id==='attention'" :data="data?.attention"/>
     <ObservationRanks v-if="column.id==='events' && data" title="龙虎榜与异动" unit="机构净额 · 亿元" :columns="eventRanks">
   <details class="observation-detail" data-observation-detail="events">
    <summary>完整龙虎榜与异动明细</summary>
    <section aria-labelledby="observation-dragon-title">
     <h3 id="observation-dragon-title">龙虎榜 <time :datetime="data.details.dragonTiger.date">{{timeText(data.details.dragonTiger.date)}}</time><span>前一交易日披露</span></h3>
     <p v-if="data.details.dragonTiger.note">{{data.details.dragonTiger.note}}</p>
     <div v-if="data.details.dragonTiger.rows.length" class="observation-table-wrap"><table data-observation-table="dragon-tiger"><caption class="sr-only">龙虎榜机构净额、榜单总买卖额，单位亿元，分别保留上榜周期</caption><thead><tr><th scope="col">证券</th><th scope="col">周期</th><th scope="col">机构净额（亿）</th><th scope="col">榜单总买入（亿）</th><th scope="col">榜单总卖出（亿）</th></tr></thead><tbody><tr v-for="(row, index) in dragonRows" :key="`${row.code}-${row.rangeDays}-${index}`"><th scope="row">{{row.name || '名称未提供'}} <small v-if="row.code">{{row.code}}</small></th><td>{{row.rangeDays == null ? '—' : `${row.rangeDays}日`}}</td><td>{{currencyText(row.netCny)}}</td><td>{{currencyText(row.buyCny)}}</td><td>{{currencyText(row.sellCny)}}</td></tr></tbody></table></div>
     <p v-else>{{data.details.dragonTiger.status === 'failed' ? '龙虎榜来源暂未更新。' : '该日暂无可展示记录。'}}</p>
     <button v-if="data.details.dragonTiger.rows.length > 20" class="quiet-button" :aria-expanded="dragonExpanded" @click="dragonExpanded = !dragonExpanded">{{dragonExpanded ? '收起' : `展开全部 ${data.details.dragonTiger.rows.length} 条`}}</button>
    </section>
    <section aria-labelledby="observation-abnormal-title">
     <h3 id="observation-abnormal-title">异动记录 <time :datetime="data.details.abnormal.asOf">{{timeText(data.details.abnormal.asOf)}}</time></h3>
     <p v-if="data.details.abnormal.note">{{data.details.abnormal.note}}</p>
     <div v-if="data.details.abnormal.rows.length" class="observation-table-wrap"><table data-observation-table="abnormal"><thead><tr><th scope="col">证券</th><th scope="col">观察区间</th><th scope="col">异动</th></tr></thead><tbody><tr v-for="(row, index) in abnormalRows" :key="`${row.code}-${row.startDate}-${index}`"><th scope="row">{{row.name || '市场异动'}} <small v-if="row.code">{{row.code}}</small></th><td>{{timeText(row.startDate)}}<template v-if="row.endDate && row.endDate !== row.startDate"> — {{timeText(row.endDate)}}</template></td><td>{{row.label}}</td></tr></tbody></table></div>
     <p v-else>{{data.details.abnormal.status === 'failed' ? '异动来源暂未更新。' : '当前暂无可展示记录。'}}</p>
     <button v-if="data.details.abnormal.rows.length > 20" class="quiet-button" :aria-expanded="abnormalExpanded" @click="abnormalExpanded = !abnormalExpanded">{{abnormalExpanded ? '收起' : `展开全部 ${data.details.abnormal.rows.length} 条`}}</button>
    </section>
   </details>
     </ObservationRanks>
     </div>
    </div>
   </div>
   <details v-if="data" class="observation-detail" data-observation-detail="methodology">
    <summary>统计口径与来源</summary>
    <p>范围：{{data.scope.name}}。应有 {{data.scope.expected}} 家，收到 {{data.scope.received}} 家，有效交易 {{data.scope.active}} 家，排除 {{data.scope.excluded}} 家。历史匹配 {{data.scope.historyMatched}} / {{data.scope.historyExpected}} 家，截至 {{timeText(data.scope.historyAsOf)}}。</p>
    <p>市场广度观察涨跌家数与分布；趋势覆盖使用已完成交易日的均线与新高新低；量能结构比较相同时间口径的成交额；封板与接力观察涨停封住情况及昨日涨停样本的今日表现。盘中、日线及前收盘分别标注，分母和可用样本见各指标提示。刷新读取已发布快照，不触发重新采集。</p>
    <p>交易日 {{timeText(data.marketDate)}}；前一交易日 {{timeText(data.previousMarketDate)}}。快照与日线日期可以不同，龙虎榜使用前一交易日披露数据。缺失值显示“—”，不按零计入。</p>
    <p v-for="note in data.notes" :key="note">{{note}}</p>
    <div class="observation-sources"><div v-for="(source, index) in sourceRows" :key="`${source.id}-${source.url}`" data-observation-source><a :href="source.url" target="_blank" rel="noopener noreferrer">{{sourceName(source.id, index)}}</a><time :datetime="source.asOf">{{timeText(source.asOf)}}</time></div></div>
    <ul v-if="missingMetrics.length" class="observation-missing"><li v-for="metric in missingMetrics" :key="metric.id">{{metric.label}}：{{missingReason(metric.reason)}}</li></ul>
   </details>
  </div>
 </section>
</template>

<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref, shallowRef} from 'vue'
import {marketPulse} from '@/features/market-observation/scan.mjs'
import {layout,swap,events,type Layout} from '@/features/market-observation/layout.mjs'
import ObservationRanks from './ObservationRanks.vue'
import MarketResearchRadar from './MarketResearchRadar.vue'
import ModuleHeader from './ModuleHeader.vue'
import MarketTurnover from './MarketTurnover.vue'
import DragonWatch from './DragonWatch.vue'
import DragonTop from './DragonTop.vue'
import MarketAttention from './MarketAttention.vue'
import MarginObservation from './MarginObservation.vue'
import EtfCapitalObservation from './EtfCapitalObservation.vue'
import StrategyEnvironment from './StrategyEnvironment.vue'
import {validateMarketObservation,type MarketObservationPayload as Payload} from '@/features/market-observation/model.mjs'

type Metric = {id:string;label:string;value:number|null;unit:string;date:string;mode:'intraday'|'daily'|'previous-close';sample:number|null;reason:string|null}
const data=shallowRef<Payload|null>(null), loading=ref(false), error=ref(''), dragonExpanded=ref(false), abnormalExpanded=ref(false)
const titles={breadth:'市场广度',trend:'趋势覆盖',turnover:'量能结构',relay:'封板与接力'}
const names:Record<string,string>={...titles,strategy:'综合研判',etf:'ETF资金观察',margin:'融资余额',watch:'机构与游资',concept:'龙虎榜概念净额',attention:'个股热度',events:'龙虎榜与异动',radar:'市场风向'}
const storageKey='fm.observation.layout.v1'
function restore(){
 try{return layout(JSON.parse(localStorage.getItem(storageKey)??'null'))}catch{return layout()}
}
const pulse=computed(()=>marketPulse(data.value))
const undo=ref<Layout[]>([])
function revert(){
 const previous=undo.value.pop()
 if(previous)save(previous,false)
}
const preferences=ref(restore()),editing=ref(false),unsaved=ref(false)
const observationColumns=computed(()=>preferences.value.order.map(id=>({id,groups:data.value?.groups.filter(g=>g.id===id)??[]})))
const grid=ref<HTMLElement>(),pick=ref(''),target=ref('')
let drag:{id:number;x:number;y:number;moving:boolean}|undefined
function cancel(){drag=undefined;pick.value='';target.value=''}
function save(value:Layout,remember=true){
 if(remember && JSON.stringify(value)!==JSON.stringify(preferences.value)){
  undo.value.push(preferences.value)
  if(undo.value.length>30)undo.value.shift()
 }
 preferences.value=value
 cancel()
 try{localStorage.setItem(storageKey,JSON.stringify(value));unsaved.value=false}catch{unsaved.value=true}
}
function resize(id:string,e:Event){
 save({...preferences.value,widths:{...preferences.value.widths,[id]:Number((e.target as HTMLSelectElement).value)}})
}
function select(id:string){
 if(!pick.value){pick.value=id;return}
 save(swap(preferences.value,pick.value,id))
}
function keyboard(e:MouseEvent,id:string){if(e.detail===0)select(id)}
function start(e:PointerEvent,id:string){
 if(!e.isPrimary||e.button!==0)return
 if(pick.value){select(id);return}
 ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,moving:false}
 pick.value=id
}
function move(e:PointerEvent){
 if(!drag||drag.id!==e.pointerId)return
 if(!drag.moving&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return
 drag.moving=true
 target.value=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-tile]')?.dataset.tile??''
 if(e.clientY<45||e.clientY>innerHeight-45)window.scrollBy(0,e.clientY<45?-18:18)
}
function end(e:PointerEvent){
 if(!drag||drag.id!==e.pointerId)return
 if(drag.moving){
  if(target.value)select(target.value)
  else cancel()
 }
 drag=undefined
}
let observer:ResizeObserver
onMounted(()=>{
 observer=new ResizeObserver(entries=>{
  for(const entry of entries){
   const tile=entry.target.parentElement
   if(tile)tile.style.gridRowEnd='span '+Math.max(1,Math.ceil((entry.contentRect.height+9)/3))
  }
 })
 grid.value?.querySelectorAll('.tile-content').forEach(el=>observer.observe(el))
})
onUnmounted(()=>observer?.disconnect())
const eventRanks=computed(()=>{
 const x=data.value?.details
 if(!x)return []
 const daily=events(x.dragonTiger.rows),peak=daily[0]?.netCny||1
 return [
  {name:'一日净买入',date:timeText(x.dragonTiger.date),empty:x.dragonTiger.status==='failed'?'来源未更新':'暂无净买入',
   rows:daily.map(row=>({name:row.name||row.code||'—',value:'+'+currencyText(row.netCny),bar:100*(row.netCny??0)/peak,hint:(row.code??'')+' '+(row.name??'')}))},
  {name:'近期异动',date:timeText(x.abnormal.asOf),empty:x.abnormal.status==='failed'?'来源未更新':'暂无异动',
   rows:[...x.abnormal.rows].sort((a,b)=>b.startDate.localeCompare(a.startDate)).slice(0,5).map(row=>({name:row.name||row.code||'—',value:row.label,hint:[row.name,row.code,row.label,row.startDate,row.endDate].join(' ')}))}
 ]
})
const distributionMax=computed(()=>Math.max(1,...(data.value?.details.distribution.map(row=>row.count) ?? [])))
const dragonRows=computed(()=>data.value?.details.dragonTiger.rows.slice(0,dragonExpanded.value?undefined:20) ?? [])
const abnormalRows=computed(()=>data.value?.details.abnormal.rows.slice(0,abnormalExpanded.value?undefined:20) ?? [])
const sourceRows=computed(()=>{
 const rows=new Map<string,Payload['sources'][number]>()
 for(const source of data.value?.sources ?? []){
  const url=new URL(source.url)
  for(const parameter of ['limit','offset','page','page_size'])url.searchParams.delete(parameter)
  const key=`${source.id}|${url.href}`,existing=rows.get(key)
  if(!existing || new Date(source.asOf).getTime() > new Date(existing.asOf).getTime())rows.set(key,source)
 }
 return [...rows.values()]
})
const missingMetrics=computed(()=>data.value?.groups.flatMap(group=>group.metrics).filter(metric=>metric.value === null) ?? [])
let controller:AbortController|undefined, timer:ReturnType<typeof setInterval>|undefined, alive=true
function numberText(value:number|null,digits=1){return value === null ? '—' : value.toLocaleString('zh-CN',{maximumFractionDigits:digits})}
function currencyText(value:number|null){return value === null ? '—' : numberText(value / 1e8, 2)}
function percentText(value:number|null){return value === null ? '—' : `${numberText(value)}%`}
function timeText(value:string){
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value.slice(5).replace('-', '/')
 const parsed=new Date(value)
 return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(parsed) : '—'
}
function modeText(mode:Metric['mode']){return {intraday:'盘中',daily:'日线', 'previous-close':'前收盘'}[mode]}
function missingReason(reason:string|null){
 const reasons:Record<string,string>={MISSING:'来源暂未提供',SOURCE_UNAVAILABLE:'来源暂未更新',INSUFFICIENT_HISTORY:'历史样本不足',INSUFFICIENT_COVERAGE:'有效样本不足',NO_SAMPLE:'暂无符合条件样本',NO_SNAPSHOT:'尚无行情快照',DATE_MISMATCH:'来源日期未对齐'}
 if(!reason)return '来源暂未提供'
 return reasons[reason] || (/[\u4e00-\u9fff]/.test(reason) ? reason : '当前可用数据不足，暂不计算')
}
function metricTitle(metric:Metric){return `${modeText(metric.mode)} · ${metric.date}${metric.sample === null ? '' : ` · 有效样本 ${metric.sample} 家`}${metric.value === null ? ` · ${missingReason(metric.reason)}` : ''}`}
function sourceName(id:string,index:number){
 const names:Record<string,string>={hithink:'同花顺行情','hithink-finance':'同花顺行情','hithink-daily':'同花顺日线',eastmoney:'东方财富','dragon-tiger':'龙虎榜',abnormal:'市场异动','prices/snapshot':'全A股行情快照','special-data/limit-up-statistics':'涨停与封板统计','special-data/limit-up-pool':'涨停样本','special-data/limit-down-pool':'跌停样本','special-data/dragon-tiger-list':'机构龙虎榜','special-data/abnormal-monitor-list':'市场异动监控','hithink-readonly-daily-history':'同花顺已完成日线'}
 return names[id] || `数据来源 ${index+1}`
}
const radars=ref<InstanceType<typeof MarketResearchRadar>[]>([])
const watches=ref<InstanceType<typeof DragonWatch>[]>([])
let retry:ReturnType<typeof setTimeout>|undefined
let retried=false
function retryInitial(){
 if(retried||data.value||document.hidden)return
 retried=true
 retry=setTimeout(()=>{if(alive&&!data.value&&!document.hidden)void refresh()},5000)
}
async function refresh(){
 clearTimeout(retry)
 if(loading.value)return
 void watches.value[0]?.refresh()
 loading.value=true;controller=new AbortController()
 try{
  const response=await fetch('/api/market-observation?top=1',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(32000)]),cache:'no-store'})
  if(!response.ok)throw new Error('UNAVAILABLE')
  const result=validateMarketObservation(await response.json())
  if(alive){data.value=result;error.value=''}
 }catch{if(alive)retryInitial();if(alive)error.value=data.value ? '刷新未成功，保留原快照及数据时间' : '市场观测数据暂未更新'}
 finally{if(alive)loading.value=false}
}
const etfObservations=ref<InstanceType<typeof EtfCapitalObservation>[]>([])
const marginObservations=ref<InstanceType<typeof MarginObservation>[]>([])
const strategyEnvironments=ref<InstanceType<typeof StrategyEnvironment>[]>([])
function refreshAll(){
 void radars.value[0]?.refresh()
 void strategyEnvironments.value[0]?.refresh()
 void etfObservations.value[0]?.refresh()
 void marginObservations.value[0]?.refresh()
 void refresh()
}
function visible(){if(!document.hidden)void refresh()}
onMounted(()=>{void refresh();timer=setInterval(visible,300000);document.addEventListener('visibilitychange',visible)})
onUnmounted(()=>{clearTimeout(retry);alive=false;controller?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible)})
defineExpose({refresh})
</script>

<style scoped>
.relay-reasons{border-top:1px solid #2c4044;margin-top:8px;padding-top:6px}.relay-reasons h4{margin:0;color:#a6e2d6;font-size:12px}.relay-reason-list{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:4px}.relay-reason-list li{display:flex;justify-content:space-between;gap:6px;padding:3px 6px;border:1px solid #2e5050;border-radius:4px;font-size:10px;overflow-wrap:anywhere}.relay-reason-list strong{color:#99e3d6;white-space:nowrap}
.pulse{display:inline-flex;align-items:center;gap:20px;vertical-align:middle;margin-left:24px;color:#a8bec3;font-size:12px;font-weight:450;font-variant-numeric:tabular-nums}
.counts{display:grid;grid-template-columns:repeat(3,auto);gap:3px 14px}
.balance{display:flex;grid-column:1/-1;border-radius:3px;overflow:hidden;height:3px;background:#769398}
.balance i:first-child{background:#ff907c}.balance i:last-child{background:#50d7b4}
.rise{color:#ff927f}.fall{color:#50d7b4}.pulse b{font-weight:600}
.instructions span{margin-right:auto}.instructions button{white-space:nowrap}.instructions button:disabled{opacity:.45}
@container observation (max-width:1030px){.pulse>span:not(.counts){display:none}}
@container observation (max-width:680px){.pulse{display:none}}
.market-observation{container:observation / inline-size}
.observation-body{min-width:0;padding:0 12px 10px}
[data-observation-detail="events"][open]{max-height:min(65vh,560px);overflow:auto}
[data-observation-detail="events"]>summary{position:sticky;top:0;background:#172529;padding-block:4px;z-index:1}
.observation-grid{--cols:1;display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));grid-auto-rows:3px;grid-auto-flow:row dense;column-gap:9px;align-items:start}
.tile{min-width:0;grid-column:span min(var(--cols),var(--span))}
.tile-content{display:flow-root;min-width:0}
.tile-content>*{margin:0}
@container observation (min-width:700px){.observation-grid{--cols:2}}
@container observation (min-width:1050px){.observation-grid{--cols:3}}
@container observation (min-width:1400px){.observation-grid{--cols:4}}
@container observation (min-width:1800px){.observation-grid{--cols:5}}
@container observation (min-width:2220px){.observation-grid{--cols:6}}
.layout-toggle,.tile-tools button,.tile-tools select{font-size:11px;font-weight:500;color:#a6e2d6;background:#1a3033;border:1px solid #365659;border-radius:4px;padding:4px 7px;cursor:pointer}
.layout-toggle{vertical-align:middle;margin-left:6px}
.layout-toggle[aria-pressed=true],.layout-toggle:hover{color:#c6fa92;border-color:#94c77e}
.tile-tools,.instructions{display:flex;align-items:center;gap:6px;margin-bottom:5px}
.instructions{justify-content:space-between;color:#a7d6e4;font-size:12px}
.tile-tools .handle{text-align:left;cursor:grab;flex:1;touch-action:none;user-select:none;min-height:32px}
.tile-tools select{min-height:32px}
.picked .handle{background:#324e34;color:#c6fa92}
.target .tile-content,.picked .tile-content{outline:2px solid #a4ef6d;outline-offset:1px;border-radius:6px}
.target .tile-content{outline-color:#76dfdf}
.observation-card{
 --accent:#82e6e4;background:#172529;border:1px solid #345157;
 border-top:2px solid var(--accent);border-radius:7px;min-width:0;padding:8px 10px;
}
.observation-card[data-observation-group="trend"]{--accent:#b9ef7e}
.observation-card[data-observation-group="relay"]{--accent:#ff9b7f}
.observation-card[data-observation-group="turnover"]{--accent:#ffd181}
.observation-card h3,.observation-metric strong{color:var(--accent)}
.observation-card>header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px}.observation-card h3{font-size:13px;font-weight:600;margin:0}.observation-card header time{font-size:10px;color:#7899b0;white-space:nowrap}.observation-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,96px),1fr));gap:6px 9px;max-width:620px;margin:0}.observation-metric{min-width:0}.observation-metric dt{font-size:11px;color:#b5c9cd;line-height:1.35}.observation-metric dd{margin:1px 0;color:#e0ecf4;white-space:nowrap}.observation-metric strong{font-size:18px;line-height:1.2;font-weight:600;font-variant-numeric:tabular-nums}.metric-unit{font-size:10px;color:#8eacc1;margin-left:4px}.metric-date{display:block;font-size:9px;line-height:1.35;color:#a8bfc2}.observation-status{font-size:10px;color:#cfb98d;padding:0 0 8px;margin:0}.observation-card-detail,.observation-detail{font-size:10px;color:#89a9bf;border-top:1px solid #233c50;margin-top:6px;padding-top:5px}.observation-card-detail summary,.observation-detail summary{cursor:pointer;width:fit-content;line-height:1.6}.observation-card-detail p,.observation-detail p{font-size:10px;line-height:1.8;margin:7px 0}.observation-detail h3{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0 6px;font-size:11px;font-weight:500;color:#bcd3e3}.observation-detail h3 time,.observation-detail h3 span{font-size:10px;color:#7899b0;font-weight:400}.observation-table-wrap{overflow-x:auto}.observation-detail table{width:100%;border-collapse:collapse;font-size:10px;font-variant-numeric:tabular-nums}.observation-detail th,.observation-detail td{text-align:right;border-bottom:1px solid #20364a;padding:6px 8px;white-space:nowrap}.observation-detail th:first-child,.observation-detail td:first-child{text-align:left;padding-left:0}.observation-detail th{font-weight:400;color:#a2bed0}.observation-detail small{font-size:9px;color:#708ea4;margin-left:4px}.observation-sources>div{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid #20364a}.observation-sources a{color:#9dc1dc;text-decoration:none}.observation-sources a:hover{text-decoration:underline}.observation-missing{padding-left:15px;line-height:1.8}.observation-empty{padding:24px 14px;text-align:center;color:#7f9db1;font-size:12px}.observation-empty button{margin-left:9px}.observation-distribution{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;align-items:end;margin-top:10px;min-height:82px}.observation-distribution>div{display:flex;align-items:center;flex-direction:column;justify-content:end;gap:3px;color:#8ba4b5;font-size:9px;min-width:0}.observation-distribution i{display:block;width:70%;max-width:30px;background:#647f94;border-radius:2px 2px 0 0}.observation-distribution .distribution-down i{background:#397e74}.observation-distribution .distribution-up i{background:#ae666b}.observation-distribution small{font-size:8px;white-space:nowrap}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:600px){
 .observation-body{padding-inline:10px}
 .observation-detail th,.observation-detail td{padding-inline:5px}
}
</style>
