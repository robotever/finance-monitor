export const STRATEGY_ENVIRONMENT_VERSION='strategy-environment-v1'
export const STRATEGY_IDS=['trend_expansion','double_yang_resilience','defensive_vol','range_reentry']
const check=value=>{if(!value)throw Error('INVALID_STRATEGY_ENVIRONMENT')}
const number=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<1e12
const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=100000
const text=(value,max=1000)=>typeof value==='string'&&value.length<=max&&!/(?:\/Users\/|\/private\/|file:\/\/|[A-Z]:\\)/.test(value)
const nullable=(value,predicate=number)=>value===null||predicate(value)
const percent=value=>number(value)&&value>=0&&value<=100
const fraction=value=>number(value)&&value>=0&&value<=1
const approx=(a,b)=>Math.abs(a-b)<1e-5
function shape(value,keys){check(value&&typeof value==='object'&&!Array.isArray(value)&&keys.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>keys.includes(key)))}
function day(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(`${value}T00:00:00Z`))&&new Date(`${value}T00:00:00Z`).toISOString().slice(0,10)===value);return value}
function instant(value){check(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value));day(value.slice(0,10));check(Number.isFinite(Date.parse(value)));return Date.parse(value)}
function strings(value){check(Array.isArray(value)&&value.length<=40&&value.every(row=>text(row,1500)))}
function sampleRatio(row,numerator,denominator,key,scale=100){check(nullable(row[numerator],count)&&nullable(row[denominator],count)&&nullable(row[key],scale===1?fraction:percent));if(row[numerator]===null||row[denominator]===null){check(row[key]===null);return}check(row[numerator]<=row[denominator]);check(row[denominator]===0?row[key]===null:row[key]!==null&&approx(row[key],row[numerator]/row[denominator]*scale))}
function sourceUrl(value){check(text(value,500));const url=new URL(value);check(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&url.hostname.includes('.')&&!/^(?:localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname)&&!url.hostname.endsWith('.local'));for(const key of url.searchParams.keys())check(!/key|token|secret|signature|password/i.test(key))}
export function validateStrategyEnvironment(p,now=Date.now()){
 shape(p,['schemaVersion','ruleVersion','marketDate','expectedMarketDate','observedAt','cutoffAt','status','state','summary','coverage','index','breadth','breakout','volume','industries','strategies','conflicts','limitations','sources','auxiliary'])
 check(p.schemaVersion===STRATEGY_ENVIRONMENT_VERSION&&p.ruleVersion==='research-v1');day(p.marketDate);day(p.expectedMarketDate);check(p.marketDate<=p.expectedMarketDate)
 const observed=instant(p.observedAt),cutoff=instant(p.cutoffAt);check(observed<=now+300000&&cutoff<=observed&&p.cutoffAt===`${p.marketDate}T15:00:00+08:00`)
 check(['ready','partial','stale'].includes(p.status)&&['偏强','修复','震荡','偏弱','系统性下跌','证据不足'].includes(p.state)&&text(p.summary,1000))
 if(p.marketDate<p.expectedMarketDate)check(p.status==='stale')
 const c=p.coverage;shape(c,['expected','valid','excluded','ratio','poolDate','poolMode']);check([c.expected,c.valid,c.excluded].every(count)&&c.expected>0&&c.valid+c.excluded===c.expected&&fraction(c.ratio)&&approx(c.ratio,c.valid/c.expected)&&text(c.poolMode,500));day(c.poolDate)
 const index=p.index;shape(index,['code','close','ma20','ma60','return5d','ma20Change5d']);check(index.code==='000985'&&[index.close,index.ma20,index.ma60].every(value=>nullable(value,v=>number(v)&&v>0))&&[index.return5d,index.ma20Change5d].every(value=>nullable(value)))
 const b=p.breadth;shape(b,['above','total','percent','previousAbove','previousPercent','changePp']);sampleRatio(b,'above','total','percent');sampleRatio({above:b.previousAbove,total:b.total,percent:b.previousPercent},'above','total','percent');check(b.total===c.valid&&nullable(b.changePp));if(b.percent!==null&&b.previousPercent!==null)check(b.changePp!==null&&approx(b.changePp,b.percent-b.previousPercent));else check(b.changePp===null)
 const breakout=p.breakout;shape(breakout,['held','total','percent','recent']);sampleRatio(breakout,'held','total','percent');check(breakout.total===null||breakout.total<=c.valid);check(Array.isArray(breakout.recent)&&breakout.recent.length<=10);const dates=new Set()
 for(const row of breakout.recent){shape(row,['date','held','total','percent']);day(row.date);check(row.date<=p.marketDate&&!dates.has(row.date));dates.add(row.date);sampleRatio(row,'held','total','percent')}
 const volume=p.volume;shape(volume,['medianRatio','sample']);check(nullable(volume.medianRatio,v=>number(v)&&v>=0)&&nullable(volume.sample,count)&&(volume.sample===null||volume.sample<=c.valid));if(volume.medianRatio!==null)check(volume.sample>0)
 const i=p.industries;shape(i,['classification','asOf','matched','total','coverage','leaders','strongCount','eligibleCount','notes']);check(text(i.classification,300));if(i.asOf!==null){day(i.asOf);check(i.asOf<=p.marketDate)}sampleRatio(i,'matched','total','coverage',1);check(i.total===c.valid&&nullable(i.strongCount,count)&&nullable(i.eligibleCount,count));if(i.strongCount!==null&&i.eligibleCount!==null)check(i.strongCount<=i.eligibleCount)
 check(Array.isArray(i.leaders)&&i.leaders.length<=100);for(const row of i.leaders){shape(row,['name','sample','breadthPercent','breadthChangePp','return5d','relativeReturn5d']);check(text(row.name,100)&&count(row.sample)&&row.sample<=c.valid&&nullable(row.breadthPercent,percent)&&[row.breadthChangePp,row.return5d,row.relativeReturn5d].every(value=>nullable(value)))}strings(i.notes)
 check(Array.isArray(p.strategies)&&p.strategies.length===4&&new Set(p.strategies.map(row=>row.id)).size===4)
 for(const row of p.strategies){shape(row,['id','name','matched','conditions']);check(STRATEGY_IDS.includes(row.id)&&text(row.name,80)&&typeof row.matched==='boolean'&&Array.isArray(row.conditions)&&row.conditions.length>0&&row.conditions.length<=20);for(const condition of row.conditions){shape(condition,['label','passed','detail']);check(text(condition.label,150)&&nullable(condition.passed,v=>typeof v==='boolean')&&text(condition.detail,1000))}if(row.matched)check(row.conditions.every(condition=>condition.passed===true)&&p.status!=='stale'&&!['证据不足','系统性下跌'].includes(p.state)&&c.valid>=1000&&c.ratio>=0.8)}
 for(const row of p.strategies.filter(s=>s.matched)){
  check([index.close,index.ma20,index.ma60,index.return5d,index.ma20Change5d,b.percent,b.changePp].every(number))
  const systemic=index.close<index.ma20&&index.close<index.ma60&&index.return5d<=-5&&b.percent<15&&b.changePp<=0;check(!systemic)
  const retain=breakout.total>=30&&number(breakout.percent),industryReady=i.coverage>=.8&&i.asOf!==null
  const strong=i.leaders.filter(r=>r.sample>=20&&r.relativeReturn5d>=2&&r.breadthPercent>=50&&r.breadthChangePp>0).length
  const resilient=i.leaders.filter(r=>r.sample>=20&&r.relativeReturn5d>=2&&r.breadthPercent>=30).length
  if(row.id==='trend_expansion')check(index.close>index.ma20&&index.ma20>index.ma60&&b.percent>=50&&b.changePp>=0&&retain&&breakout.percent>=60&&number(volume.medianRatio)&&volume.medianRatio>=1)
  if(row.id==='double_yang_resilience')check(industryReady&&strong>=3)
  if(row.id==='defensive_vol')check(industryReady&&index.close<index.ma60&&resilient>=3)
  if(row.id==='range_reentry')check(Math.abs(index.close-index.ma20)<=index.ma20*.03&&Math.abs(index.ma20Change5d)<=2&&b.changePp>=3&&retain&&breakout.percent>=50)
 }
 strings(p.conflicts);strings(p.limitations)
 check(Array.isArray(p.sources)&&p.sources.length<=20);for(const source of p.sources){shape(source,['name','url','asOf']);check(text(source.name,150));sourceUrl(source.url);if(source.asOf!==null){if(/^\d{4}-\d{2}-\d{2}$/.test(source.asOf)){day(source.asOf);check(source.asOf<=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(observed)))}else check(instant(source.asOf)<=observed)}}
 check(Array.isArray(p.auxiliary)&&p.auxiliary.length<=20);for(const row of p.auxiliary){shape(row,['label','value','asOf','status','reason']);check(text(row.label,150)&&nullable(row.value,v=>text(v,300))&&['available','missing'].includes(row.status)&&text(row.reason,1000));if(row.status==='available'){check(row.value!==null&&row.asOf!==null&&instant(row.asOf)<=cutoff)}else{check(row.value===null);if(row.asOf!==null)check(instant(row.asOf)<=cutoff)}}
 check(new TextEncoder().encode(JSON.stringify(p)).length<=100000);return p
}
export async function loadStrategyEnvironment({fetcher=fetch,signal,now=Date.now()}={}){
 const response=await fetcher('/api/strategy-environment',{method:'GET',cache:'no-store',signal});if(!response.ok)throw Error('STRATEGY_ENVIRONMENT_UNAVAILABLE');return validateStrategyEnvironment(await response.json(),now)
}

// A fresh post-close producer has checked the official calendar, including holidays.
// If it has not, use a conservative weekday fallback and suppress old priority.
export function isStrategyEnvironmentOutdated(payload,now=Date.now()){
 if(payload.status==='stale')return true
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now))
 const part=type=>parts.find(row=>row.type===type).value
 const localDay=`${part('year')}-${part('month')}-${part('day')}`
 const phaseStart=Date.parse(localDay+(Number(part('hour'))>=15?'T15:00:00+08:00':'T00:00:00+08:00'))
 if(Date.parse(payload.observedAt)>=phaseStart&&payload.expectedMarketDate===payload.marketDate)return false
 const completed=new Date(`${localDay}T00:00:00Z`)
 if(Number(part('hour'))<15)completed.setUTCDate(completed.getUTCDate()-1)
 while([0,6].includes(completed.getUTCDay()))completed.setUTCDate(completed.getUTCDate()-1)
 return payload.marketDate<completed.toISOString().slice(0,10)
}
