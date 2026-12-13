import {validateWatch} from './watch-model.mjs'
import {validateTurnover} from './turnover.mjs'
import {validDate} from '../cross-market-risk/parsers.mjs'
import {STRATEGY_IDS} from '../strategy-environment/model.mjs'
export const MARKET_OBSERVATION_VERSION='market-observation-v1'
export const OBSERVATION_METRICS={breadth:['upShare','upCount','downCount','medianChange'],trend:['ma20Share','ma60Share','high20Share','low20Share','high60Share','low60Share'],turnover:['turnoverCny','top10pctShare','dailyVolumeRatio20','dailyVolumePercentile'],relay:['upCount','downCount','sealRate','yesterdayReturn','promotionRate']}
const check=x=>{if(!x)throw Error('INVALID_MARKET_OBSERVATION')}
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<1e16
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000
const text=(x,max=500)=>typeof x==='string'&&x.length<=max
function shape(x,required,optional=[]){check(x&&typeof x==='object'&&!Array.isArray(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k)))}
function date(x){check(validDate(x));return x}
function instant(x){check(text(x,50)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&validDate(x.slice(0,10))&&Number.isFinite(Date.parse(x)));return Date.parse(x)}
function asOf(x,observed){if(validDate(x)){check(x<=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(observed)));return x;}check(instant(x)<=observed+300000);return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(x))}
const approx=(a,b)=>Math.abs(a-b)<1e-6
export const ATTENTION_LISTS=['day','hour','surgeDay','surgeHour']
const stockCode=x=>typeof x==='string'&&/^\d{6}\.(SH|SZ|BJ)$/.test(x)
function validateAttention(data,now){
 shape(data,['version','collectedAt','lists','history'])
 const collected=instant(data.collectedAt)
 check(data.version==='market-attention-v1'&&collected<=now+300000)
 shape(data.lists,[],ATTENTION_LISTS);check(Object.keys(data.lists).length>0)
 for(const board of Object.values(data.lists)){
  shape(board,['asOf','rows']);check(instant(board.asOf)<=collected+300000&&Array.isArray(board.rows)&&board.rows.length<=20)
  const codes=new Set();let lastRank=0
  for(const row of board.rows){
   shape(row,['code','name','rank','heat','rankChange'])
   check(stockCode(row.code)&&!codes.has(row.code)&&text(row.name,60)&&row.name.length>0&&count(row.rank)&&row.rank>lastRank&&row.rank<=100)
   check(row.heat===null||typeof row.heat==='string'&&/^\d{1,20}(?:\.\d{1,8})?$/.test(row.heat))
   check(row.rankChange===null||Number.isSafeInteger(row.rankChange)&&Math.abs(row.rankChange)<=100000)
   lastRank=row.rank;codes.add(row.code)
  }
 }
 shape(data.history,[],(data.lists.day?.rows??[]).slice(0,3).map(row=>row.code))
 const shanghaiDay=offset=>new Date(collected+8*3600000+offset*86400000).toISOString().slice(0,10)
 const start=shanghaiDay(-29),end=shanghaiDay(0)
 for(const points of Object.values(data.history)){
  check(Array.isArray(points)&&points.length<=30);let last=''
  for(const p of points){shape(p,['date','rank']);check(validDate(p.date)&&p.date>=start&&p.date<=end&&p.date>last&&count(p.rank)&&p.rank>0);last=p.date}
 }
}
export function validateMarketObservation(p,now=Date.now()){
 shape(p,['schemaVersion','observedAt','marketDate','previousMarketDate','snapshotAt','scope','groups','details','sources','notes'],['cached','turnover','strategyMatch','attention','dragonFlow','dragonTop','hourlyPlan'])
 check(p.schemaVersion===MARKET_OBSERVATION_VERSION);const observed=instant(p.observedAt);check(observed<=now+300000)
 date(p.marketDate);date(p.previousMarketDate);check(p.previousMarketDate<p.marketDate&&asOf(p.snapshotAt,observed)===p.marketDate&&p.marketDate<=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(observed)))
 const s=p.scope;shape(s,['name','expected','received','active','excluded','historyMatched','historyExpected','historyAsOf']);check(text(s.name,150)&&[s.expected,s.received,s.active,s.excluded,s.historyMatched,s.historyExpected].every(count)&&s.expected>0&&s.expected===s.received&&s.active+s.excluded===s.received&&s.historyMatched<=s.historyExpected&&s.historyExpected<=s.received);date(s.historyAsOf);check(s.historyAsOf<=p.marketDate)
 check(Array.isArray(p.groups)&&p.groups.length===4&&new Set(p.groups.map(g=>g.id)).size===4)
 const vals={}
 for(const g of p.groups){shape(g,['id','title','asOf','metrics']);check(Object.hasOwn(OBSERVATION_METRICS,g.id)&&text(g.title,80));asOf(g.asOf,observed);const expected=OBSERVATION_METRICS[g.id];check(Array.isArray(g.metrics)&&g.metrics.length===expected.length&&new Set(g.metrics.map(m=>m.id)).size===expected.length)
  vals[g.id]={}
  for(const m of g.metrics){shape(m,['id','label','value','unit','date','mode','sample','reason']);check(expected.includes(m.id)&&text(m.label,100)&&['intraday','daily','previous-close'].includes(m.mode)&&(m.sample===null||count(m.sample)&&m.sample<=s.received)&&(m.reason===null||text(m.reason,300)));const day=asOf(m.date,observed);check(day<=p.marketDate)
   const unit=['upCount','downCount'].includes(m.id)?'家':m.id==='turnoverCny'?'亿元':m.id==='dailyVolumeRatio20'?'倍':'%';check(m.unit===unit&&(m.value===null||finite(m.value)))
   if(m.value!==null){check(m.sample===null||m.sample>0);if(unit==='家')check(count(m.value)&&m.value<=s.received);else if(!['medianChange','yesterdayReturn'].includes(m.id))check(m.value>=0&&(unit!=='%'||m.value<=100))}
   if(g.id==='trend'){check(m.mode==='daily'&&day===s.historyAsOf)}
   if(['dailyVolumeRatio20','dailyVolumePercentile'].includes(m.id))check(m.mode==='daily'&&day===s.historyAsOf)
   vals[g.id][m.id]=m.value
  }
 }
 shape(p.details,['distribution','relay','dragonTiger','abnormal']);const d=p.details
 check(Array.isArray(d.distribution)&&d.distribution.length<=20&&d.distribution.every(r=>{shape(r,['label','count']);return text(r.label,40)&&count(r.count)})&&d.distribution.reduce((a,r)=>a+r.count,0)===s.active)
 if(s.active&&vals.breadth.upShare!==null&&vals.breadth.upCount!==null)check(approx(vals.breadth.upShare,vals.breadth.upCount/s.active*100))
 if(vals.breadth.upCount!==null&&vals.breadth.downCount!==null)check(vals.breadth.upCount+vals.breadth.downCount<=s.active)
 const r=d.relay;shape(r,['date','asOf','status','sourceSealRate','upCount','downCount','openCount','touchedCount','ladder','yesterdayLimitUp'],['downAsOf','upPoolAsOf','reasonBreadth']);check(r.date===p.marketDate&&['ok','failed'].includes(r.status));asOf(r.asOf,observed)
 if(r.reasonBreadth!==undefined){
  const b=r.reasonBreadth;shape(b,['date','asOf','sample','annotated','tags'])
  check(b.date===r.date&&asOf(b.asOf,now)>=b.date&&count(b.sample)&&count(b.annotated)&&b.annotated<=b.sample)
  check(Array.isArray(b.tags)&&b.tags.length<=8&&new Set(b.tags.map(tag=>tag.label)).size===b.tags.length)
  let previous=b.annotated
  for(const tag of b.tags){shape(tag,['label','count']);check(text(tag.label,80)&&tag.label.length>0&&count(tag.count)&&tag.count>0&&tag.count<=previous);previous=tag.count}
 }
 for(const key of ['downAsOf','upPoolAsOf'])if(r[key]!==undefined)asOf(r[key],observed)
 for(const key of ['upCount','downCount','openCount','touchedCount'])check(r[key]===null||count(r[key])&&r[key]<=s.received)
 check(r.sourceSealRate===null||finite(r.sourceSealRate)&&r.sourceSealRate>=0&&r.sourceSealRate<=1)
 if(r.sourceSealRate!==null&&vals.relay.sealRate!==null)check(approx(r.sourceSealRate*100,vals.relay.sealRate))
 if(r.upCount!==null&&r.openCount!==null&&r.touchedCount!==null)check(r.upCount+r.openCount===r.touchedCount)
 check(Array.isArray(r.ladder)&&r.ladder.length<=100&&new Set(r.ladder.map(x=>x.boards)).size===r.ladder.length)
 for(const row of r.ladder){shape(row,['boards','count']);check(Number.isSafeInteger(row.boards)&&row.boards>=2&&row.boards<100&&count(row.count))}
 const y=r.yesterdayLimitUp;shape(y,['date','expected','matched','meanReturn','promotionRate'],['poolAsOf']);check(y.date===p.previousMarketDate&&count(y.expected)&&count(y.matched)&&y.matched<=y.expected&&(y.meanReturn===null||finite(y.meanReturn))&&(y.promotionRate===null||finite(y.promotionRate)&&y.promotionRate>=0&&y.promotionRate<=100));if(y.poolAsOf!==undefined)asOf(y.poolAsOf,observed)
 const dt=d.dragonTiger;shape(dt,['date','asOf','status','rows','note']);check(dt.date===p.previousMarketDate&&['ok','failed'].includes(dt.status)&&(dt.note===null||text(dt.note,600)));asOf(dt.asOf,observed);check(Array.isArray(dt.rows)&&dt.rows.length<=2000)
 for(const row of dt.rows){shape(row,['code','name','netCny','buyCny','sellCny'],['rangeDays']);check((row.code===null||/^\d{6}\.(SH|SZ|BJ)$/.test(row.code))&&(row.name===null||text(row.name,100))&&[row.netCny,row.buyCny,row.sellCny].every(v=>v===null||finite(v))&&(row.rangeDays===undefined||row.rangeDays===null||count(row.rangeDays)))}
 const ab=d.abnormal;shape(ab,['asOf','status','rows'],['note']);check(['ok','failed'].includes(ab.status)&&(ab.note===undefined||ab.note===null||text(ab.note,600)));asOf(ab.asOf,observed);check(Array.isArray(ab.rows)&&ab.rows.length<=2000)
 for(const row of ab.rows){shape(row,['code','name','startDate','endDate','label']);check((row.code===null||text(row.code,30))&&(row.name===null||text(row.name,100))&&text(row.label,150));date(row.startDate);if(row.endDate!==null){date(row.endDate);check(row.endDate>=row.startDate)}}
 check(Array.isArray(p.sources)&&p.sources.length>0&&p.sources.length<=200)
 for(const source of p.sources){shape(source,['id','url','asOf']);check(text(source.id,150));const u=new URL(source.url);check(u.protocol==='https:'&&u.hostname==='fuyao.aicubes.cn'&&!u.port&&!u.username&&!u.password&&!u.hash&&(u.pathname==='/'||u.pathname.startsWith('/api/')||u.pathname.startsWith('/docs/')));for(const key of u.searchParams.keys())check(!/key|token|secret|signature/i.test(key));asOf(source.asOf,observed)}
 check(Array.isArray(p.notes)&&p.notes.length<=30&&p.notes.every(n=>text(n,1200))&&(p.cached===undefined||typeof p.cached==='boolean'))
 if(p.turnover!==undefined){validateTurnover(p.turnover,now);check(p.turnover.date<=p.marketDate&&(p.turnover.date<p.marketDate||p.turnover.previousDate===p.previousMarketDate))}
 if(p.strategyMatch!==undefined){
  const m=p.strategyMatch
  shape(m,['version','marketDate','snapshotAt','indexQuoteAt','state','matched','sample','expected','breadthPct','breadthChangePp','breakoutHeld','breakoutSample','turnoverRatio','industryCoverage'])
  check(m.version==='strategy-intraday-v1'&&m.marketDate===p.marketDate&&m.snapshotAt===p.snapshotAt&&['偏强','修复','震荡','偏弱','系统性下跌','证据不足'].includes(m.state))
  if(m.indexQuoteAt!==null)check(asOf(m.indexQuoteAt,observed)===m.marketDate&&Math.abs(instant(m.indexQuoteAt)-instant(m.snapshotAt))<=300000)
  check([m.sample,m.expected,m.breakoutHeld,m.breakoutSample].every(count)&&m.expected>0&&m.sample<=m.expected&&m.sample<=s.active&&m.breakoutHeld<=m.breakoutSample&&m.breakoutSample<=m.sample)
  for(const [value,min,max] of [[m.breadthPct,0,100],[m.breadthChangePp,-100,100],[m.turnoverRatio,0,1e16],[m.industryCoverage,0,1]])check(m.sample===0?value===null:value===null||finite(value)&&value>=min&&value<=max)
  check(Array.isArray(m.matched)&&new Set(m.matched).size===m.matched.length&&m.matched.every(id=>STRATEGY_IDS.includes(id)))
  if(m.matched.length)check(!['证据不足','系统性下跌'].includes(m.state)&&m.indexQuoteAt!==null&&m.sample>=1000&&m.sample/m.expected>=.8&&m.breadthPct!==null&&m.breadthChangePp!==null)
 }
 function validateTop(top){
  shape(top,['date','inflow','outflow'])
  check(validDate(top.date))
  const names=new Set()
  for(const [rows,sign] of [[top.inflow,1],[top.outflow,-1]]){
   check(Array.isArray(rows)&&rows.length<=5)
   let limit=Infinity
   for(const row of rows){
    check(Array.isArray(row)&&row.length===2)
    const [name,cents]=row
    check(text(name,100)&&name.trim()&&name!=='未分类'&&!names.has(name))
    check(Number.isSafeInteger(cents)&&sign*cents>0&&sign*cents<=limit)
    names.add(name);limit=sign*cents
   }
  }
 }
 if(p.dragonTop!==undefined)validateTop(p.dragonTop)
 if(p.hourlyPlan!==undefined){
  check(Array.isArray(p.hourlyPlan)&&p.hourlyPlan.length<=30)
  let previous=Infinity
  const seen=new Set()
  for(const row of p.hourlyPlan){
   const base=['version','day','slot','snapshotAt','generatedAt','strategy','plan']
   if(row.version===2){
    shape(row,[...base,'allocation','used','mode','add','cut','selection'])
    const ready=row.mode==='模型综合研判'
    check(ready||row.mode==='资料或模型未就绪')
    const a=row.allocation
    check(Array.isArray(a)&&a.length===(ready?5:0)&&a.every(n=>count(n)&&n<=100)&&a.reduce((x,y)=>x+y,0)===(ready?100:0))
    check(Array.isArray(row.used)&&row.used.length<=13&&new Set(row.used).size===row.used.length)
    check(row.used.every(x=>['盘面','前次','宏观','汇率','板块','风格','资金','龙虎榜','选股','政策','快讯','知识库','反证'].includes(x)))
    check(!ready||(row.used.length>=5&&row.used.includes('盘面')&&row.add&&row.cut&&row.selection))
    check(text(row.add,100)&&text(row.cut,100)&&text(row.selection,32)&&text(row.strategy,42)&&text(row.plan,180))
   }else{
    check(row.version===1)
    shape(row,base)
    check(text(row.strategy,24)&&text(row.plan,120))
   }
   const time=instant(row.snapshotAt),created=instant(row.generatedAt),id=row.day+row.slot
   check(date(row.day)===row.snapshotAt.slice(0,10)&&row.snapshotAt.endsWith('+08:00')&&time<=instant(p.snapshotAt))
   check((time<previous||(time===previous&&row.slot==='回看'&&seen.has(row.day+'复研')))&&created>=time&&created<=now+300000&&!seen.has(id))
   check(['09:35','10:30','11:30','13:00','14:00','15:00','回看','复研'].includes(row.slot))
   seen.add(id);previous=time
  }
 }
 if(p.dragonFlow!==undefined){
  const f=p.dragonFlow
  shape(f,['date','count','gzip','version'],['top','watch'])
  if(f.watch!==undefined)validateWatch(f.watch,f.date)
  if(f.top!==undefined){validateTop(f.top);check(f.top.date===f.date)}
  check(f.version===1&&validDate(f.date)&&Number.isInteger(f.count)&&f.count>=200&&f.count<=265&&text(f.gzip,840000)&&/^H4sI[A-Za-z0-9+/]+=*$/.test(f.gzip))
 }
 if(p.attention!==undefined)validateAttention(p.attention,now)
 check(new TextEncoder().encode(JSON.stringify(p)).length<1000000);return p
}
