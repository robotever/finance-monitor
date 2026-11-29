import test from 'node:test'
import assert from 'node:assert/strict'
import {validateStrategyEnvironment,loadStrategyEnvironment} from '../src/features/strategy-environment/model.mjs'

import {fixture} from './fixtures/strategy-environment.mjs'

const now=Date.parse('2026-11-29T10:00:00Z')
test('strategy environment preserves valid research readings and missing evidence',()=>{const p=fixture();assert.equal(validateStrategyEnvironment(p,now),p);p.index.ma60=null;p.strategies.forEach(row=>row.matched=false);p.strategies[0].conditions[0].passed=null;p.volume.medianRatio=null;assert.equal(validateStrategyEnvironment(p,now),p)})
test('rejects unknown contracts, nonfinite values, invalid dates, enums and ratios',()=>{
 for(const change of [p=>p.schemaVersion='v0',p=>p.ruleVersion='v0',p=>p.raw={},p=>p.index.extra=1,p=>p.index.close=NaN,p=>p.volume.medianRatio=Infinity,p=>p.marketDate='2026-02-30',p=>p.cutoffAt='2026-11-27T16:00:00+08:00',p=>p.status='live',p=>p.state='上涨',p=>p.coverage.ratio=1.1,p=>p.breadth.percent=101,p=>p.breakout.held=84,p=>p.coverage.valid=5543,p=>p.strategies[1].id='trend_expansion',p=>p.strategies[0].conditions[0].passed='yes',p=>p.industries.asOf='2026-11-28',p=>p.observedAt='2099-01-01T00:00:00Z',p=>p.breadth.previousPercent=1]){const p=fixture();change(p);assert.throws(()=>validateStrategyEnvironment(p,now))}
})
test('rejects unsafe source links and auxiliary evidence after market cutoff',()=>{
 for(const url of ['javascript:alert(1)','http://example.com','file:///private/state','https://user:pass@example.com','https://example.com/?token=secret','https://127.0.0.1/data']){const p=fixture();p.sources[0].url=url;assert.throws(()=>validateStrategyEnvironment(p,now))}
 const p=fixture();p.auxiliary=[{label:'美元',status:'available',value:'100',asOf:'2026-11-27T16:00:00+08:00',reason:''}];assert.throws(()=>validateStrategyEnvironment(p,now))
})
test('accepts zero breakout samples only with a missing ratio',()=>{const p=fixture();p.breakout={held:0,total:0,percent:null,recent:[]};p.strategies.forEach(row=>row.matched=false);assert.ok(validateStrategyEnvironment(p,now));p.breakout.percent=0;assert.throws(()=>validateStrategyEnvironment(p,now))})
test('stale or insufficient evidence cannot claim a preferred strategy',()=>{for(const change of [p=>p.status='stale',p=>p.state='证据不足',p=>p.state='系统性下跌',p=>p.coverage.valid=10]){const p=fixture();change(p);assert.throws(()=>validateStrategyEnvironment(p,now))}})
test('independent reader requests only the snapshot and rejects unsuccessful response',async()=>{
 let requested;const p=fixture();const result=await loadStrategyEnvironment({fetcher:async(url,options)=>{requested={url,options};return {ok:true,json:async()=>p}},now});assert.equal(result,p);assert.equal(requested.url,'/api/strategy-environment');assert.equal(requested.options.cache,'no-store');assert.equal(requested.options.method,'GET');
 await assert.rejects(loadStrategyEnvironment({fetcher:async()=>({ok:false}),now}));await assert.rejects(loadStrategyEnvironment({fetcher:async()=>({ok:true,json:async()=>({})}),now}))
})

test('next completed Shanghai weekday suppresses old priority, weekends preserve Friday and morning preserves last close',async()=>{
 const {isStrategyEnvironmentOutdated}=await import('../src/features/strategy-environment/model.mjs')
 const p=fixture()
 assert.equal(isStrategyEnvironmentOutdated(p,Date.parse('2026-11-29T10:00:00Z')),false)
 assert.equal(isStrategyEnvironmentOutdated(p,Date.parse('2026-11-30T06:59:00Z')),false)
 assert.equal(isStrategyEnvironmentOutdated(p,Date.parse('2026-11-30T07:00:00Z')),true)
 assert.equal(isStrategyEnvironmentOutdated({...p,status:'stale'},Date.parse('2026-11-29T10:00:00Z')),true)
})

test('source metadata permits official SPA links and calendar capture date while auxiliary stays cutoff bounded',()=>{
 const p=fixture();p.sources=[{name:'中证指数',url:'https://www.csindex.com.cn/#/indices/family/detail?indexCode=000985',asOf:p.marketDate},{name:'交易日历',url:'https://fuyao.aicubes.cn/',asOf:'2026-11-29'}];assert.ok(validateStrategyEnvironment(p,now))
})

test('matched recommendations require complete core numeric evidence',()=>{
 for(const [section,key] of [['index','close'],['index','return5d'],['breadth','changePp']]){
  const p=fixture();p.strategies[3].matched=true;p.strategies[3].conditions=p.strategies[3].conditions.map(c=>({...c,passed:true}));p[section][key]=null
  assert.throws(()=>validateStrategyEnvironment(p))
 }
})

test('strategy-specific missing retention prevents priority even when supplied conditions claim pass',()=>{const p=fixture();p.breakout={held:0,total:0,percent:null,recent:[]};assert.throws(()=>validateStrategyEnvironment(p))})

test('fresh official-calendar checked close takes precedence over weekday fallback on holidays',async()=>{
 const {isStrategyEnvironmentOutdated}=await import('../src/features/strategy-environment/model.mjs')
 const p=fixture();p.observedAt='2026-11-30T07:15:00Z' // producer checked official calendar after local close
 assert.equal(isStrategyEnvironmentOutdated(p,Date.parse('2026-11-30T08:00:00Z')),false)
 p.observedAt='2026-11-30T06:59:00Z'
 assert.equal(isStrategyEnvironmentOutdated(p,Date.parse('2026-11-30T08:00:00Z')),true)
})
