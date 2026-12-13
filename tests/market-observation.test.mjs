import test from 'node:test'
import assert from 'node:assert/strict'
import {validateMarketObservation,MARKET_OBSERVATION_VERSION} from '../src/features/market-observation/model.mjs'
import {fixture} from './fixtures/market-observation.mjs'

test('preserves zeros, negative institutional amounts and announced future range ends',()=>{const b=fixture();assert.equal(validateMarketObservation(b),b);assert.equal(b.groups[0].metrics[1].value,1);assert.equal(b.details.dragonTiger.rows[0].netCny,-100)})
test('rejects incomplete capture, duplicate groups and impossible units',()=>{for(const change of [b=>b.scope.received=9,b=>b.groups[1].id='breadth',b=>b.groups[0].metrics[0].value=101,b=>b.groups[0].metrics[1].value=.5,b=>b.groups[2].metrics[0].unit='元',b=>b.snapshotAt='2099-01-01T00:00:00Z',b=>b.privateKey='must-never-publish']){const b=fixture();change(b);assert.throws(()=>validateMarketObservation(b))}})
test('does not accept stale daily dates disguised as this session or leaked URL credentials',()=>{for(const change of [b=>b.previousMarketDate='2026-11-27',b=>b.sources[0].url+='&apikey=secret',b=>b.sources[0].url='http://fuyao.aicubes.cn/api/a-share/prices/snapshot',b=>b.details.dragonTiger.date='2026-11-24',b=>b.details.distribution[0].count=12]){const b=fixture();change(b);assert.throws(()=>validateMarketObservation(b))}})
test('missing detail source distinguished from verified empty result',()=>{const b=fixture();b.details.dragonTiger.status='failed';b.details.dragonTiger.rows=[];b.details.dragonTiger.note='来源未更新';b.groups[1].metrics[0].value=null;b.groups[1].metrics[0].reason='历史不足';assert.ok(validateMarketObservation(b));assert.equal(b.groups[1].metrics[0].value,null)})

test('a numeric indicator cannot claim a zero-sized sample',()=>{const p=fixture();p.groups[2].metrics[3].value=100;p.groups[2].metrics[3].sample=0;assert.throws(()=>validateMarketObservation(p))})

test('intraday strategy is optional and tied to the same validated quote capture',()=>{
 const p=fixture();p.strategyMatch={version:'strategy-intraday-v1',marketDate:p.marketDate,snapshotAt:p.snapshotAt,indexQuoteAt:null,
  state:'证据不足',matched:[],sample:1,expected:3,breadthPct:100,breadthChangePp:20,breakoutHeld:0,breakoutSample:1,turnoverRatio:.9,industryCoverage:.7}
 assert.equal(validateMarketObservation(p),p)
 for(const change of [m=>m.marketDate='2026-11-01',m=>m.snapshotAt=m.marketDate,m=>m.matched=['range_reentry'],m=>m.breakoutHeld=2,m=>m.indexQuoteAt=m.marketDate]){
  const bad=structuredClone(p);change(bad.strategyMatch);assert.throws(()=>validateMarketObservation(bad))
 }
})

test('attention preserves a separately dated provider list and rejects mismatched history and extra data',()=>{
 const p=fixture(), asOf='2026-11-24T11:00:00+08:00'
 const row={code:'600797.SH',name:'浙大网新',rank:1,heat:'100.5',rankChange:7}
 p.attention={version:'market-attention-v1',collectedAt:asOf,lists:{day:{asOf,rows:[row]}},history:{'600797.SH':[{date:'2026-11-24',rank:1500}]}}
 assert.equal(validateMarketObservation(p),p)
 for(const change of [a=>a.lists.day.rows.push({...row,code:'000001.SZ'}),a=>a.lists.day.rows[0].heat='invalid',a=>a.history['600797.SH'].push({date:'2026-11-25',rank:4}),a=>a.history['000001.SZ']=[],a=>a.raw={}]){
  const invalid=structuredClone(p);change(invalid.attention);assert.throws(()=>validateMarketObservation(invalid))
 }
})

test('reason counts retain separate sampling and source dates',()=>{
 const p=fixture(),reasonBreadth={date:p.marketDate,asOf:'2026-11-28T15:00:00+08:00',sample:20,annotated:16,tags:[{label:'储能',count:12},{label:'算力',count:10}]}
 p.details.relay.reasonBreadth=reasonBreadth
 assert.equal(validateMarketObservation(p),p)
 for(const change of [r=>r.annotated=21,r=>r.tags[0].count=17,r=>r.date=p.previousMarketDate,r=>r.tags[1].label=r.tags[0].label]){
  const invalid=structuredClone(p);change(invalid.details.relay.reasonBreadth);assert.throws(()=>validateMarketObservation(invalid))
 }
})

test('hourly decision history is bounded and separate from market and dragon views',async()=>{
 const p=fixture()
 const row={version:1,day:p.marketDate,slot:'14:00',snapshotAt:'2026-11-26T14:35:00+08:00',generatedAt:'2026-11-26T14:36:00+08:00',strategy:'低波防守',plan:'复核候选'}
 p.hourlyPlan=[row]
 const {onRequestGet}=await import('../functions/api/market-observation.js')
 const env={MARKET_DB:{prepare:()=>({first:async()=>({payload_json:JSON.stringify(p)})})}}
 const read=async q=>(await onRequestGet({env,request:new Request('https://example.org/api/market-observation'+q)})).json()
 assert.deepEqual(await read('?plan=1'),[row])
 assert.equal((await read('?top=1')).hourlyPlan,undefined)
 for(const rows of [[row,row],[{...row,raw:1}],[{...row,day:'2026-11-25'}]]){
  assert.throws(()=>validateMarketObservation({...p,hourlyPlan:rows}))
 }
})

test('research preserves earlier reading and rejects invalid weights and private fields',()=>{
 const p=fixture()
 const row={version:1,day:p.marketDate,slot:'回看',snapshotAt:'2026-11-26T14:35:00+08:00',generatedAt:'2026-11-26T14:36:00+08:00',strategy:'观察',plan:'复核'}
 const full={...row,version:2,slot:'复研',allocation:[10,10,20,20,40],mode:'模型综合研判',add:'确认',cut:'退出',selection:'观望',used:['盘面','资金','板块','宏观','知识库']}
 validateMarketObservation({...p,hourlyPlan:[full,row]})
 for(const delta of [{allocation:[1,2,3,4,5]},{inputs:{}},{used:['盘面']},{selection:''}]){
  assert.throws(()=>validateMarketObservation({...p,hourlyPlan:[{...full,...delta}]}))
 }
})
