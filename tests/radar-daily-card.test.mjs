import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {createSSRApp,h} from 'vue'
import {renderToString} from 'vue/server-renderer'
let server
before(async()=>{server=await createServer({server:{middlewareMode:true,hmr:false,ws:false,watch:null},appType:'custom'})})
after(async()=>{await server?.close()})
const item=()=>({id:'ashare',name:'A股市场',status:'ok',date:'2026-11-27',strength:68,heat:82,risk:25,scoreVersion:'radar-score-v2',return5:4.35,volumeRatio:1.2,change1d:null,change5d:null,history:[],factors:{strength:[],heat:[],risk:[]},inputEvidence:{date:'2026-11-27',up:5382,down:181,flat:13,total:5576,mainNetFlow:109250678857,turnover:2017263065681.5,fundRatio:5.4158,fundMatched:5576,fundExpected:5576,sources:[],scope:'全A'},dailyPerformance:{date:'2026-11-27',previousDate:'2026-11-26',expectedDate:'2026-11-27',close:4951.92,return1d:6.6,status:'ok'}})
async function render(value){const m=await server.ssrLoadModule('/src/components/RadarScoreCard.vue');return renderToString(createSSRApp({render:()=>h(m.default,{item:value,showDate:true})}))}
test('daily gain and breadth are visible separately from unchanged trend score',async()=>{const html=await render(item());assert.match(html,/当日表现/);assert.match(html,/\+6\.60%/);assert.match(html,/趋势强度/);assert.match(html,/>68</);assert.match(html,/上涨占比/);assert.match(html,/96\.52%/);assert.match(html,/11-27/);assert.match(html,/11-26/)})
test('global market day is explicitly SP500 and independent of macro common date',async()=>{const p=item();p.id='global';p.date='2026-11-25';p.inputEvidence=null;const html=await render(p);assert.match(html,/标普单日/);assert.match(html,/环境强度/);assert.match(html,/11-27/);assert.match(html,/11-25/)})
test('old response and failed daily data never reuse five-day return as single-day gain',async()=>{for(const change of [p=>delete p.dailyPerformance,p=>{p.dailyPerformance.status='stale';p.dailyPerformance.return1d=6.6}]){const p=item();change(p);const html=await render(p);assert.doesNotMatch(html,/\+6\.60%/);assert.match(html,/单日涨幅未更新/);assert.doesNotMatch(html,/单日表现基准/);assert.match(html,/>68</)}})
