<template>
 <aside class="strategy-environment" aria-labelledby="strategy-environment-title" :aria-busy="loading" data-strategy-environment>
  <header class="environment-header"><h3 id="strategy-environment-title">四策略环境观察</h3><button class="environment-refresh" :disabled="loading" :aria-label="loading ? '正在读取四策略环境快照' : '刷新四策略环境快照'" title="只读取已发布快照，不触发采集" @click="refresh">{{loading ? '读取中…' : '刷新'}}</button></header>
  <template v-if="data">
   <div class="environment-date"><span>T日 <time :datetime="data.marketDate">{{data.marketDate}}</time></span><span :class="{'environment-warning':data.status!=='ready'||outdated}">{{outdated ? '跨日待更新 · 暂停优先匹配' : statusText[data.status]}}</span></div>
   <div class="environment-state"><strong>{{data.state}}</strong><span>日频研究 · 独立于原评分</span></div>
   <p class="environment-preferred" data-strategy-summary>{{outdated ? '上期快照 / 待核验最新收盘日' : matched.length ? `匹配：${matched.map(row=>row.name).join('、')}` : '可观察 / 暂无优先'}}</p>
   <p v-if="!outdated && data.summary !== `研究优先观察：${matched.map(row=>row.name).join('、')}`" class="environment-summary">{{data.summary}}</p>
   <p class="environment-coverage">完整可比 {{n(data.coverage.valid,0)}} / {{n(data.coverage.expected,0)}} 家 · {{n(data.coverage.ratio*100)}}%<br>排除 {{n(data.coverage.excluded,0)}} 家 · 收盘截点 {{dateTime(data.cutoffAt)}}</p>
   <p v-if="outdated" class="environment-warning">已跨过后续工作日收盘，当前仅保留上期读数；节假日以正式交易日历为准，等待快照核验。</p>
   <p v-if="error" class="environment-warning" role="status">{{error}}</p>
   <details class="environment-details">
    <summary>指标、触发条件与缺项</summary>
    <section><h4>指数与扩散</h4><dl class="environment-metrics">
     <div><dt>中证全指 000985</dt><dd>{{n(data.index.close,2)}}</dd></div><div><dt>MA20 / MA60</dt><dd>{{n(data.index.ma20,2)}} / {{n(data.index.ma60,2)}}</dd></div>
     <div><dt>指数5日 / MA20变化</dt><dd>{{pct(data.index.return5d)}} / {{pct(data.index.ma20Change5d)}}</dd></div>
     <div><dt>站上MA20 · 同一批样本</dt><dd>{{n(data.breadth.above,0)}} / {{n(data.breadth.total,0)}} · {{pct(data.breadth.percent)}}</dd></div>
     <div><dt>5日前 → T日</dt><dd>{{n(data.breadth.previousAbove,0)}} → {{n(data.breadth.above,0)}} 家 · {{signed(data.breadth.changePp)}}pp</dd></div>
     <div><dt>昨日突破 · 今日守原线</dt><dd>{{n(data.breakout.held,0)}} / {{n(data.breakout.total,0)}} · {{pct(data.breakout.percent)}}</dd></div>
    </dl>
    <p v-if="data.breakout.recent.length" class="environment-note">近批留存：<span v-for="row in data.breakout.recent" :key="row.date">{{row.date.slice(5)}} {{n(row.held,0)}}/{{n(row.total,0)}}（{{pct(row.percent)}}）<br></span></p>
    <p>成交额中位倍数 <strong>{{n(data.volume.medianRatio,2)}} 倍</strong> · {{n(data.volume.sample,0)}} 家；单股对前20日中位额再取横截面中位数，量能本身无方向。</p>
    </section>
    <section><h4>行业扩散 · 等权同样本</h4><p>{{data.industries.classification}} · 分类截至 {{data.industries.asOf || '缺项'}}；覆盖 {{n(data.industries.matched,0)}}/{{n(data.industries.total,0)}} 家（{{data.industries.coverage===null ? '—' : n(data.industries.coverage*100)+'%'}}）。有效行业 {{n(data.industries.eligibleCount,0)}}，强扩散 {{n(data.industries.strongCount,0)}}。</p>
     <ul class="environment-industries"><li v-for="row in data.industries.leaders" :key="row.name"><strong>{{row.name}}</strong> · {{n(row.sample,0)}} 家<br>5日 {{pct(row.return5d)}} / 相对全指 {{pct(row.relativeReturn5d)}}<br>宽度 {{pct(row.breadthPercent)}} · 变化 {{signed(row.breadthChangePp)}}pp</li></ul>
     <p v-for="note in data.industries.notes" :key="note">{{note}}</p>
    </section>
    <section><h4>四套固定研究规则</h4><div v-for="row in data.strategies" :key="row.id" class="environment-strategy" :data-strategy="row.id"><h5>{{row.name}}<span :class="{'environment-match':row.matched&&!outdated}">{{outdated ? '上期条件 · 待更新' : row.matched ? '匹配' : '未匹配'}}</span></h5><ul><li v-for="(condition,index) in row.conditions" :key="index"><span class="environment-condition" :class="{'environment-match':condition.passed===true}">{{condition.passed===null ? '缺项' : condition.passed ? '通过' : '未通过'}}</span> {{condition.label}}<p>{{condition.detail}}</p></li></ul></div></section>
    <section v-if="data.conflicts.length"><h4>并存与冲突</h4><p v-for="line in data.conflicts" :key="line">{{line}}</p></section>
    <section><h4>外围与政策辅助</h4><ul class="environment-auxiliary"><li v-for="(row,index) in data.auxiliary" :key="index">{{row.label}}：{{row.status==='available' ? row.value : '缺项'}}<span v-if="row.asOf"> · {{dateTime(row.asOf)}}</span><p>{{row.reason}}</p></li></ul></section>
    <section><h4>时间、来源与限制</h4><p>生成 {{dateTime(data.observedAt)}}；应有收盘日 {{data.expectedMarketDate}}。刷新只读已发布快照。</p><p>池日期 {{data.coverage.poolDate}}；{{data.coverage.poolMode==='current_release_reconstruction_not_strict_PIT' ? '当前冻结目录事后重建，非严格当时可见样本（PIT）' : data.coverage.poolMode}}</p><p v-for="line in data.limitations" :key="line">{{line}}</p><p>研究阈值未证实收益预测能力；不自动交易，不改变选股参数。</p><ul class="environment-sources"><li v-for="(source,index) in data.sources" :key="index"><a :href="source.url" target="_blank" rel="noopener noreferrer">{{source.name}}</a><span> · {{source.asOf || '日期缺项'}}</span></li></ul><p>规则 {{data.ruleVersion}}</p></section>
   </details>
  </template>
  <p v-else class="environment-empty" role="status">{{loading ? '正在读取独立环境快照…' : (error || '环境快照尚未发布')}}</p>
 </aside>
</template>

<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,shallowRef} from 'vue'
import {loadStrategyEnvironment,isStrategyEnvironmentOutdated,type StrategyEnvironmentPayload} from '@/features/strategy-environment/model.mjs'
const data=shallowRef<StrategyEnvironmentPayload|null>(null),loading=ref(false),error=ref(''),clock=ref(Date.now())
const outdated=computed(()=>data.value ? isStrategyEnvironmentOutdated(data.value,clock.value) : false)
const matched=computed(()=>outdated.value ? [] : data.value?.strategies.filter(row=>row.matched) ?? [])
const statusText={ready:'已发布',partial:'部分证据缺项',stale:'快照滞后 · 禁用优先匹配'}
let controller:AbortController|undefined,timer:ReturnType<typeof setInterval>|undefined,alive=true
function n(value:number|null,digits=1){return value===null ? '—' : value.toLocaleString('zh-CN',{maximumFractionDigits:digits})}
function pct(value:number|null){return value===null ? '—' : `${n(value)}%`}
function signed(value:number|null){return value===null ? '—' : `${value>0?'+':''}${n(value)}`}
function dateTime(value:string){if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value))+' 北京时间'}
async function refresh(){
 if(loading.value)return
 clock.value=Date.now();loading.value=true;controller=new AbortController()
 try{const result=await loadStrategyEnvironment({signal:AbortSignal.any([controller.signal,AbortSignal.timeout(32000)])});if(alive){data.value=result;error.value=''}}
 catch{if(alive)error.value=data.value ? '读取未成功，保留原快照及时间' : '环境快照尚未发布或暂不可用；其他市场指标继续更新'}
 finally{if(alive)loading.value=false}
}
function visible(){clock.value=Date.now();if(!document.hidden)void refresh()}
onMounted(()=>{void refresh();timer=setInterval(visible,300000);document.addEventListener('visibilitychange',visible)})
onUnmounted(()=>{alive=false;controller?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible)})
defineExpose({refresh})
</script>

<style scoped>
.strategy-environment{min-width:0;background:#101f30;border:1px solid #2b455d;border-radius:7px;padding:11px 12px;color:#92afc3;font-size:11px;line-height:1.7;overflow-wrap:anywhere;align-self:start}.environment-header{display:flex;align-items:center;justify-content:space-between;gap:10px}.environment-header h3{color:#c7deed;font-size:13px;font-weight:500;margin:0}.environment-refresh{color:#a6c8df;background:transparent;border:1px solid #385369;border-radius:4px;padding:1px 7px;cursor:pointer;font:inherit;font-size:10px}.environment-refresh:disabled{opacity:.55;cursor:wait}.environment-refresh:focus-visible,summary:focus-visible{outline:2px solid #80b8df;outline-offset:3px}.environment-date{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;color:#7899b0;font-size:10px;margin-top:7px}.environment-state{display:flex;align-items:baseline;gap:10px;margin-top:7px}.environment-state>strong{color:#d7e8f5;font-size:22px;font-weight:600}.environment-state>span{font-size:9px;color:#7899b0}.environment-preferred{color:#b8d8ec;font-size:12px;margin:5px 0}.environment-summary{margin:5px 0;color:#9fbcd0}.environment-coverage{font-size:10px;color:#7899b0;margin:7px 0 0}.environment-warning{color:#d0b782}.environment-details{border-top:1px solid #294257;padding-top:7px;margin-top:10px;font-size:10px}.environment-details>summary{cursor:pointer;color:#a5c4da;line-height:1.8}.environment-details section{border-top:1px solid #21384d;margin-top:8px;padding-top:7px}.environment-details h4{font-size:11px;color:#bdd5e6;font-weight:500;margin:0 0 5px}.environment-details p{margin:5px 0;line-height:1.8}.environment-metrics{margin:0}.environment-metrics>div{display:flex;justify-content:space-between;flex-wrap:wrap;gap:0 8px;padding:3px 0}.environment-metrics dt{color:#8facbf}.environment-metrics dd{margin:0;color:#bfd5e5;font-variant-numeric:tabular-nums}.environment-note>span{display:inline}.environment-industries,.environment-auxiliary,.environment-sources{list-style:none;padding:0;margin:5px 0}.environment-industries li{padding:5px 0;border-bottom:1px solid #21384d}.environment-industries strong{font-weight:500;color:#bad2e3}.environment-strategy{padding:4px 0}.environment-strategy h5{display:flex;justify-content:space-between;gap:10px;color:#bcd3e3;margin:3px 0;font-size:11px;font-weight:500}.environment-strategy h5>span{font-size:10px;color:#809eb3}.environment-strategy ul{padding-left:14px;margin:5px 0}.environment-strategy li{margin:5px 0}.environment-strategy li p{color:#7696af;margin:1px 0}.environment-condition{color:#9ba9b4;font-size:9px}.environment-match{color:#93c9b7!important}.environment-auxiliary p{color:#7696af}.environment-sources a{color:#9dc1dc;text-decoration:none}.environment-sources a:hover{text-decoration:underline}.environment-empty{color:#839fb4;font-size:11px;margin:12px 0 5px}@media(max-width:600px){.strategy-environment{padding:10px}.environment-state>strong{font-size:20px}}
</style>
