<template>
 <article class="radar-card" :class="{'radar-card--compact':compact,'radar-card--unavailable':item.status!=='ok'}" :aria-label="item.name">
  <header><h3 :title="item.indexName??item.name">{{item.name}}</h3><time v-if="showDate&&item.date" :title="item.date">{{item.date.slice(5)}}</time></header>
  <div class="radar-card__daily" data-radar-daily :aria-label="`${item.name}单日表现`">
   <div><span>{{item.id==='global'?'标普单日':'当日表现'}}</span><time v-if="item.dailyPerformance?.date">{{item.dailyPerformance.date.slice(5)}} · 收盘</time></div>
   <strong :class="{'daily-up':dailyReturn!==null&&dailyReturn>0,'daily-down':dailyReturn!==null&&dailyReturn<0}">{{dailyReturn===null?'—':`${dailyReturn>0?'+':''}${dailyReturn.toFixed(2)}%`}}</strong>
   <small v-if="dailyReturn===null">单日涨幅未更新</small>
  </div>
  <div class="radar-card__axes"><div v-for="axis in axes" :key="axis.key" class="radar-score" :class="axis.key"><span :title="axis.key==='strength'?strengthTitle:undefined">{{axis.label}}</span><strong>{{item[axis.key]??'—'}}</strong><i aria-hidden="true"><b :style="{width:`${item[axis.key]??0}%`}"/></i></div></div>
  <div v-if="item.inputEvidence" class="radar-card__micro">
   <p><span v-if="advancingShare!==null">上涨占比 <b>{{advancingShare.toFixed(2)}}%</b></span><span>涨 <b>{{item.inputEvidence.up??'—'}}</b> · 跌 <b>{{item.inputEvidence.down??'—'}}</b> · 平 {{item.inputEvidence.flat??'—'}}</span></p>
   <p><span>主力净额</span><strong>{{money(item.inputEvidence.mainNetFlow)}}</strong><small v-if="item.inputEvidence.fundRatio!==null">{{item.inputEvidence.fundRatio.toFixed(2)}}% / 成交额</small></p>
  </div>
  <div v-if="!compact&&comparisons.length" class="radar-card__changes"><div class="radar-card__change-head"><span>变化 / 分</span><span v-for="axis in axes" :key="axis.key">{{axis.label}}</span></div><div v-for="c in comparisons" :key="c.key"><span>{{c.label}}</span><span v-for="axis in axes" :key="axis.key">{{delta(item[c.key]?.[axis.key])}}</span></div></div>
  <p v-else-if="compact" class="radar-card__direction">5日趋势变化 <strong>{{delta(item.change5d?.strength)}}分</strong></p>
  <div v-if="!compact&&item.history.length>1" class="radar-card__history"><svg viewBox="0 0 300 44" preserveAspectRatio="none" role="img" :aria-label="`${item.name}近${item.history.length}期强度轨迹`"><path :d="trajectory(item.history)" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg><span>{{item.history[0]?.date}} — {{item.history.at(-1)?.date}}</span></div>
  <details class="radar-card__evidence"><summary>依据</summary><template v-if="item.inputEvidence"><p>{{item.inputEvidence.scope}} · {{item.inputEvidence.sources.map(sourceName).join(' / ')}} · {{item.inputEvidence.date}}</p><p>有效交易样本 {{item.inputEvidence.total??'—'}}<template v-if="item.inputEvidence.fundExpected!==null"> · 资金覆盖 {{item.inputEvidence.fundMatched??'—'}}/{{item.inputEvidence.fundExpected}}</template></p><p v-if="item.inputEvidence.membershipAsOf">成份日期 {{item.inputEvidence.membershipAsOf}}<template v-if="item.inputEvidence.membershipMode==='current-members'"> · 按当前成份汇总；较早历史为近似重建</template></p></template><div v-if="compact&&comparisons.length" class="radar-card__changes"><div class="radar-card__change-head"><span>变化 / 分</span><span v-for="axis in axes" :key="axis.key">{{axis.label}}</span></div><div v-for="c in comparisons" :key="c.key"><span>{{c.label}}</span><span v-for="axis in axes" :key="axis.key">{{delta(item[c.key]?.[axis.key])}}</span></div></div><p>{{item.scoreVersion}} · 原始权重与分数保持不变</p><p v-if="dailyReturn!==null&&item.dailyPerformance?.previousDate">单日表现基准：{{item.dailyPerformance.previousDate.slice(5)}}收盘 → {{item.dailyPerformance.date?.slice(5)}}收盘；不参与趋势评分。</p><p>{{item.id==='global'?'行情与宏观：':'价格代理：'}}{{item.indexName??item.name}}<template v-if="item.code"> · {{item.code}}</template><template v-if="item.date"> · {{item.date}}</template></p><p v-if="item.return5!==null">5期收益 {{item.return5.toFixed(2)}}%<template v-if="item.volumeRatio!==null"> · 量比 {{item.volumeRatio.toFixed(2)}}倍</template></p><div v-for="axis in axes" :key="axis.key" class="radar-card__factors"><h4>{{axis.label}}</h4><div v-for="f in item.factors[axis.key]??[]" :key="f.key"><span>{{f.label}}</span><span>{{factorValue(f)}} · 权重{{Number(f.weight.toFixed(2))}}%</span></div></div></details>
 </article>
</template>
<script setup lang="ts">
import {computed} from 'vue'
import type {Axis,Factor,RadarObject,ScorePoint} from '@/features/market-radar/model.mjs'
const props=defineProps<{item:RadarObject;compact?:boolean;showDate?:boolean}>()
const axes=computed<{key:Axis;label:string}[]>(()=>[{key:'strength',label:props.item.id==='global'?'环境强度':'趋势强度'},{key:'heat',label:'热度'},{key:'risk',label:'风险'}])
const dailyReturn=computed(()=>{const p=props.item.dailyPerformance;return p?.status==='ok'&&typeof p.return1d==='number'&&Number.isFinite(p.return1d)?p.return1d:null})
const advancingShare=computed(()=>{const e=props.item.inputEvidence;return e&&typeof e.up==='number'&&typeof e.total==='number'&&e.total>0?e.up/e.total*100:null})
const strengthTitle=computed(()=>props.item.id==='global'?'标普趋势与波动、利率、美元环境的综合刻度':'5/20日收益、均线、广度与资金的综合刻度，不是单日涨幅')
const comparisons=computed(()=>([{key:'change1d',label:'1日'},{key:'change5d',label:'5日'}] as const).filter(c=>props.item[c.key]&&axes.value.some(axis=>props.item[c.key]?.[axis.key]!==null)))
const delta=(n:number|null|undefined)=>n===null||n===undefined?'—':(n>0?'+':'')+n
const sourceName=(s:string)=>({MX:'妙想',Hithink:'同花顺',CSI:'中证指数',Eastmoney:'东方财富公开行情'}[s]??s)
const money=(n:number|null)=>n===null?'—':(n>0?'+':'')+(Math.abs(n)>=1e8?(n/1e8).toFixed(2)+'亿':Math.abs(n)>=1e4?(n/1e4).toFixed(1)+'万':n.toFixed(0)+'元')
const factorValue=(f:Factor)=>f.value===null?'—':f.value.toFixed(f.unit==='倍'?2:1)+f.unit
function trajectory(points:ScorePoint[]){let pen=false;return points.map((p,i)=>{if(p.strength===null){pen=false;return ''}const text=`${pen?'L':'M'}${(3+i/Math.max(1,points.length-1)*294).toFixed(1)},${(41-p.strength*.38).toFixed(1)}`;pen=true;return text}).join(' ')}
</script>
<style scoped>
.radar-card{
 --accent:#82e6e4;
 min-width:0;padding:7px 9px;border:1px solid #345157;border-top:2px solid var(--accent);
 border-radius:7px;background:#172529;font-variant-numeric:tabular-nums;
}
.radar-card--compact{--accent:#b9ef7e}
.radar-card header{display:flex;justify-content:space-between;align-items:center;gap:5px}
.radar-card h3{margin:0;color:var(--accent);font-size:13px;font-weight:600;line-height:1.25}
.radar-card time{font-size:9px;color:#9ab0b6}
.radar-card__daily{
 display:flex;justify-content:space-between;align-items:baseline;gap:3px 7px;flex-wrap:wrap;
 padding:3px 0;border-bottom:1px solid #345157;
}
.radar-card__daily>div{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 5px}
.radar-card__daily>div>span{font-size:10px;color:#b5c9cd}
.radar-card__daily>strong{font-size:17px;line-height:1.2;color:#d9e7e7}
.radar-card__daily>small{font-size:9px;color:#9ab0b6}
.radar-card__daily>.daily-up{color:#ff9b8b}
.radar-card__daily>.daily-down{color:#75dbb5}
.radar-card__axes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:5px 0}
.radar-score{--score:#82e6e4;min-width:0}
.radar-score.heat{--score:#ffd181}
.radar-score.risk{--score:#ff9b7f}
.radar-score>span{display:block;font-size:10px;color:#b5c9cd;line-height:1.25}
.radar-score strong{display:block;font-size:18px;line-height:1.25;color:var(--score)}
.radar-score i{display:block;height:2px;margin-top:2px;background:#2d454a}
.radar-score b{display:block;height:100%;background:var(--score)}
.radar-card--unavailable .radar-score strong{color:#9ab0b6}
.radar-card__micro{margin:4px 0;border-top:1px solid #345157;padding-top:3px}
.radar-card__micro p{display:flex;align-items:baseline;gap:2px 6px;flex-wrap:wrap;font-size:10px;color:#b5c9cd;margin:1px 0;line-height:1.45}
.radar-card__micro b,.radar-card__micro strong{color:#deeded;font-weight:600}
.radar-card__micro small{font-size:9px}
.radar-card__changes>div{display:grid;grid-template-columns:1.1fr repeat(3,1fr);gap:5px;padding:2px 0;border-top:1px solid #345157;color:#bfd1d2;font-size:10px}
.radar-card__changes>div>span:not(:first-child){text-align:right}
.radar-card__changes .radar-card__change-head{color:#9ab0b6;font-size:9px}
.radar-card__history{margin-top:4px;color:#82e6e4}
.radar-card__history svg{width:100%;height:25px;display:block}
.radar-card__history>span{display:block;font-size:9px;color:#9ab0b6}
.radar-card__evidence{margin-top:5px;padding-top:4px;border-top:1px solid #345157;font-size:10px;color:#a2bed0}
.radar-card__evidence summary{cursor:pointer}
.radar-card__evidence p{font-size:10px;line-height:1.65;margin:6px 0}
.radar-card__factors h4{margin:8px 0 3px;color:#b5c9cd;font-size:10px;font-weight:600}
.radar-card__factors>div{display:flex;justify-content:space-between;gap:4px 8px;flex-wrap:wrap;padding:3px 0;border-bottom:1px solid #345157;font-size:9px}
.radar-card__direction{margin:3px 0;color:#9ab0b6;font-size:10px}
.radar-card__direction strong{color:#deeded}
@container radar (min-width:1260px){
 .radar-score{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:3px}
 .radar-score i{grid-column:1 / -1}
}
@container radar (min-width:1260px) and (max-width:1599px){
 .radar-card--compact{padding-block:5px}
 .radar-card--compact .radar-card__daily{padding-block:2px}
 .radar-card--compact .radar-card__axes{margin-block:3px}
 .radar-card--compact .radar-card__micro{margin-block:2px;padding-top:2px}
 .radar-card--compact .radar-card__direction{margin-block:1px;line-height:1.3}
 .radar-card--compact .radar-card__evidence{margin-top:3px;padding-top:2px}
}
</style>
