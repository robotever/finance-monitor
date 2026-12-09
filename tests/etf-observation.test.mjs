import test from 'node:test'
import assert from 'node:assert/strict'
import {CORE_ETFS,validateEtfBundle,deriveEtfObservation,parseSseShares,parseSzseShares} from '../src/features/etf-observation/model.mjs'
import {restoreEtfSnapshot,saveEtfSnapshot,fetchEtfSnapshot} from '../src/features/etf-observation/snapshot.mjs'
const dates=Array.from({length:25},(_,i)=>new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10))
function bundle(){return {schemaVersion:'etf-observation-v1',capBasis:'circulating-a-share',generatedAt:'2026-11-22T12:00:00Z',sessions:[...dates],funds:CORE_ETFS.map((f,i)=>({...f,points:dates.map((date,n)=>({date,shares:100000000+n*1000000,nav:2+i,splitFactor:null}))})),marketCaps:dates.map(date=>({date,value:1e12})),indexCloses:dates.map(date=>({date,value:100})),sources:[{id:'SSE',url:'https://www.sse.com.cn/market/funddata/volumn/etfvolumn/'}]}}
test('same-day NAV assets and cap ratio; no raw share addition as money',()=>{const v=deriveEtfObservation(bundle());assert.equal(v.assetsCny,124000000*14);assert.equal(v.ratioPct,v.assetsCny/1e12*100);assert.equal(v.flow1d,1e6*14);assert.equal(v.flow5d,5e6*14);assert.equal(v.flow20d,20e6*14);assert.equal(v.funds[0].change5d,5e6)})
test('missing NAV or denominator leaves exact date gaps, never carries forward',()=>{const b=bundle();b.marketCaps.pop();b.funds[0].points.at(-2).nav=null;const v=deriveEtfObservation(b);assert.equal(v.ratioPct,null);assert.equal(v.series.at(-2).assetsCny,null);assert.equal(v.flow5d,null);assert.equal(v.series.at(-2).ratioPct,null)})
test('missing share session does not bridge or shorten 5/20-day windows',()=>{const b=bundle();b.funds[1].points.splice(-3,1);const v=deriveEtfObservation(b);assert.equal(v.flow5d,null);assert.equal(v.funds[1].change5d,5e6)})
test('split-like share/NAV discontinuity suppresses fake net subscription',()=>{const b=bundle(),r=b.funds[0].points;r.at(-1).shares=r.at(-2).shares*2;r.at(-1).nav=r.at(-2).nav/2;assert.equal(deriveEtfObservation(b).funds[0].flow1d,null);r.at(-1).splitFactor=2;assert.equal(deriveEtfObservation(b).funds[0].flow1d,0)})
test('identity, dates, units, duplicate records and future data fail validation',()=>{for(const alter of [b=>b.funds[0].code='159919.SZ',b=>b.funds.pop(),b=>b.sessions.reverse(),b=>b.funds[0].points[0].shares=-1,b=>b.marketCaps.push({...b.marketCaps[0]}),b=>b.funds[0].points[0].nav=0,b=>b.sessions.push('2099-01-01')]){const b=bundle();alter(b);assert.throws(()=>validateEtfBundle(b,new Date('2026-11-22T15:00:00Z').getTime()))}})
test('SSE and SZSE use original effective dates and exact 万份 conversion',()=>{assert.deepEqual(parseSseShares({result:[{SEC_CODE:'510300',STAT_DATE:'2026-11-20',TOT_VOL:'5518488.77'}]},'510300.SH'),[{date:'2026-11-20',shares:55184887700}]);assert.deepEqual(parseSzseShares([{metadata:{},data:[{zqdm:'159919 ',size_date:'2026-11-20',current_size:'2,156,781.66'}]}],'159919.SZ'),[{date:'2026-11-20',shares:21567816600}]);assert.throws(()=>parseSseShares({result:[{SEC_CODE:'510330',STAT_DATE:'2026-11-20',TOT_VOL:'1'}]},'510300.SH'))})

test('small splits and split-plus-subscription require explicit adjustment, no fabricated flow',()=>{for(const q of [1.1,1.25,1.375]){const b=bundle(),r=b.funds[0].points;r.at(-1).shares=r.at(-2).shares*q;r.at(-1).nav=r.at(-2).nav/1.25;assert.equal(deriveEtfObservation(b).funds[0].flow1d,null)}const b=bundle(),r=b.funds[0].points;r.at(-2).nav=null;assert.equal(deriveEtfObservation(b).funds[0].flow1d,null)})
test('benchmark gap suspends flow estimates, without removing shares or ratio',()=>{const b=bundle();b.indexCloses.pop();const v=deriveEtfObservation(b);assert.equal(v.flow1d,null);assert.ok(v.ratioPct>0);assert.ok(v.funds[0].shares>0)})

test('board views keep distinct fixed baskets and use the whole-board denominator',()=>{
 const b=bundle(), star=bundle()
 star.capBasis='star-board-circulating-a-share';star.marketCaps.forEach(p=>p.value=2e12)
 const codes=['588000.SH','588080.SH','588060.SH','588050.SH']
 star.funds.forEach((f,i)=>Object.assign(f,{code:codes[i],exchange:'SSE'}))
 b.boards={star}
 assert.equal(deriveEtfObservation(b,'star').ratioPct,deriveEtfObservation(bundle()).ratioPct/2)
 assert.deepEqual(deriveEtfObservation(b,'star').funds.map(f=>f.code),codes)
 assert.equal(deriveEtfObservation(b,'chinext'),null)
 assert.equal(deriveEtfObservation(b).funds[0].code,'510300.SH')
 star.capBasis='circulating-a-share';assert.throws(()=>validateEtfBundle(b))
})

test('a later page can restore the validated ETF view without changing clearance dates',()=>{
 let stored
 const storage={getItem:()=>stored,setItem:(_,value)=>{stored=value}}
 const original=bundle()
 saveEtfSnapshot(original,storage)
 const saved=restoreEtfSnapshot(storage)
 assert.equal(saved.cached,true)
 assert.equal(saved.generatedAt,original.generatedAt)
 assert.equal(deriveEtfObservation(saved).date,dates.at(-1))
 assert.equal(deriveEtfObservation(saved).series.length,dates.length)
 stored='{broken'
 assert.equal(restoreEtfSnapshot(storage),null)
})

test('ETF refresh retries a transient response but rejects stale or invalid replacements',async()=>{
 const signal=new AbortController().signal
 const original=bundle()
 let attempts=0
 const result=await fetchEtfSnapshot(signal,null,async()=>++attempts===1?new Response(null,{status:503}):Response.json(original))
 assert.equal(attempts,2)
 assert.deepEqual(result,original)
 const old=bundle();old.generatedAt='2026-11-21T12:00:00Z'
 await assert.rejects(fetchEtfSnapshot(signal,original,async()=>Response.json(old)))
 await assert.rejects(fetchEtfSnapshot(signal,original,async()=>Response.json({})))
})
