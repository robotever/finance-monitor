import test from 'node:test'
import assert from 'node:assert/strict'
import {dailyPerformance,deriveRadar,INDEXES} from '../src/features/market-radar/model.mjs'
const now=Date.parse('2026-11-30T06:56:00Z')
const rows=[{date:'2026-11-26',close:100,volume:100},{date:'2026-11-27',close:105,volume:200},{date:'2026-11-30',close:90,volume:300}]
test('completed daily return uses previous trading close, excludes unfinished intraday bar',()=>{const p=dailyPerformance(rows,'china',now,'ok');assert.equal(p.date,'2026-11-27');assert.equal(p.previousDate,'2026-11-26');assert.equal(p.status,'ok');assert.ok(Math.abs(p.return1d-5)<1e-10)})
test('daily fall and zero unchanged remain signed actual returns',()=>{assert.ok(dailyPerformance(rows,'china',Date.parse('2026-11-30T08:00:00Z'),'ok').return1d<0);assert.equal(dailyPerformance(rows.map(r=>({...r,close:100})),'china',now,'ok').return1d,0)})
test('missing prior session, invalid close, failed source and old bar cannot claim daily performance',()=>{for(const [input,status,reason] of [[rows.filter(r=>r.date!=='2026-11-26'),'ok','gap'],[rows.map(r=>r.date==='2026-11-26'?{...r,close:0}:r),'ok','gap'],[rows,'failed','failed'],[rows.slice(0,1),'ok','stale']]){const p=dailyPerformance(input,'china',now,status);assert.equal(p.return1d,null);assert.equal(p.status,reason)}})
test('US Thanksgiving previous session is Nov25, not missing Nov26; date separate from macro',()=>{const p=dailyPerformance([{date:'2026-11-25',close:100},{date:'2026-11-27',close:101}],'us',now,'ok');assert.equal(p.previousDate,'2026-11-25');assert.equal(p.status,'ok');assert.ok(Math.abs(p.return1d-1)<1e-10)})
test('new observation is added to every object without changing score model version',()=>{const data=Object.fromEntries(INDEXES.map(d=>[d.id,{status:'ok',bars:rows}])),p=deriveRadar(data,{},now);assert.equal(p.version,'market-radar-v2');for(const row of [p.global,p.ashare,...p.styles])assert.ok(Object.hasOwn(row,'dailyPerformance'));assert.equal(p.global.dailyPerformance.date,'2026-11-27')})

test('failed refresh invalidates both score and new daily price while preserving real dates',async()=>{
 const {unavailableRadarObject}=await import('../src/features/market-radar/model.mjs')
 const p={id:'ashare',strength:68,heat:82,risk:25,change1d:{strength:20},change5d:{strength:5},history:[{date:'2026-11-27'}],dailyPerformance:dailyPerformance(rows,'china',now,'ok')}
 const gone=unavailableRadarObject(p);assert.equal(gone.strength,null);assert.equal(gone.dailyPerformance.return1d,null);assert.equal(gone.dailyPerformance.status,'failed');assert.equal(gone.dailyPerformance.date,'2026-11-27');assert.equal(gone.history.length,0);assert.equal(p.dailyPerformance.status,'ok')
 const old=unavailableRadarObject({strength:68,heat:80,risk:20,history:[]});assert.equal(old.strength,null);assert.equal(old.dailyPerformance,undefined)
})
