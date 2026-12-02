import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequestGet,onRequestPost} from '../functions/api/market-radar/etf.js'
import {CORE_ETFS} from '../src/features/etf-observation/model.mjs'
function bundle(){return {schemaVersion:'etf-observation-v1',capBasis:'circulating-a-share',generatedAt:new Date().toISOString(),sessions:['2026-11-19','2026-11-20'],funds:CORE_ETFS.map(f=>({...f,points:[{date:'2026-11-19',shares:100000000,nav:4,splitFactor:null},{date:'2026-11-20',shares:110000000,nav:4.01,splitFactor:null}]})),marketCaps:[{date:'2026-11-19',value:4e13},{date:'2026-11-20',value:4e13}],indexCloses:[{date:'2026-11-19',value:100},{date:'2026-11-20',value:100}],sources:[{id:'SSE',url:'https://www.sse.com.cn/'}]}}
function database(){let data=null;return {prepare(sql){return {args:[],bind(...a){this.args=a;return this},async first(){return data?{payload_json:JSON.stringify(data)}:null},async run(){if(sql.startsWith('INSERT'))data=JSON.parse(this.args[2]);return {success:true}}}},get data(){return data}}}
function req(p,token='secret'){return new Request('https://newsmonitor.pages.dev/api/market-radar/etf',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(p)})}
test('unauthorized and invalid identity cannot store',async()=>{const db=database(),env={MARKET_DB:db,MARKET_DASHBOARD_PUBLISH_TOKEN:'secret'};assert.equal((await onRequestPost({request:req(bundle(),'bad'),env})).status,401);const b=bundle();b.capBasis='free-float';assert.equal((await onRequestPost({request:req(b),env})).status,400);assert.equal(db.data,null)})
test('publish/read same contract, obsolete publication rejected',async()=>{const db=database(),env={MARKET_DB:db,MARKET_DASHBOARD_PUBLISH_TOKEN:'secret'},b=bundle();assert.equal((await onRequestGet({env})).status,503);assert.equal((await onRequestPost({request:req(b),env})).status,200);const got=await (await onRequestGet({env})).json();assert.deepEqual(got,b);b.generatedAt='2026-11-21T10:00:00Z';assert.equal((await onRequestPost({request:req(b),env})).status,409)})

test('publishing a refreshed core cannot erase a previously confirmed board',async()=>{
 const db=database(),env={MARKET_DB:db,MARKET_DASHBOARD_PUBLISH_TOKEN:'secret'},b=bundle(),star=bundle()
 star.generatedAt=b.generatedAt;star.capBasis='star-board-circulating-a-share'
 const codes=['588000.SH','588080.SH','588060.SH','588050.SH']
 star.funds.forEach((f,i)=>Object.assign(f,{code:codes[i],exchange:'SSE'}));b.boards={star}
 assert.equal((await onRequestPost({request:req(b),env})).status,200)
 const incomplete=structuredClone(b);delete incomplete.boards
 assert.equal((await onRequestPost({request:req(incomplete),env})).status,409)
 assert.deepEqual((await (await onRequestGet({env})).json()).boards.star,star)
})

test('margin has an independent read and cannot be dropped by an older publisher',async()=>{
 const {onRequestGet:readMargin}=await import('../functions/api/market-radar/margin.js')
 const db=database(),env={MARKET_DB:db,MARKET_DASHBOARD_PUBLISH_TOKEN:'secret'},b=bundle()
 const points=Array.from({length:21},(_,i)=>({date:`2026-10-${String(i+1).padStart(2,'0')}`,balanceCny:2e12,marketCapCny:1e14}))
 b.margin={version:'margin-observation-v1',generatedAt:b.generatedAt,points}
 assert.equal((await readMargin({env})).status,503)
 assert.equal((await onRequestPost({request:req(b),env})).status,200)
 assert.deepEqual(await (await readMargin({env})).json(),b.margin)
 delete b.margin
 assert.equal((await onRequestPost({request:req(b),env})).status,409)
})

test('new margin basis cannot regress to total cap on a later publication',async()=>{
 const db=database(),env={MARKET_DB:db,MARKET_DASHBOARD_PUBLISH_TOKEN:'secret'},b=bundle()
 const points=Array.from({length:21},(_,i)=>({date:`2026-10-${String(i+1).padStart(2,'0')}`,balanceCny:2e12,marketCapCny:1e14}))
 b.margin={version:'margin-observation-v2',generatedAt:b.generatedAt,points}
 assert.equal((await onRequestPost({request:req(b),env})).status,200)
 b.margin.version='margin-observation-v1'
 assert.equal((await onRequestPost({request:req(b),env})).status,409)
})
