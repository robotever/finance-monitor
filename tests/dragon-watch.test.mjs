import test from 'node:test'
import assert from 'node:assert/strict'
import {validateWatch,watchSummary} from '../src/features/market-observation/watch-model.mjs'
const row=['600001.SH','样本',1,5,-4,null,0]
const w={date:'2026-12-11',daily:[[row],[row],[row]],three:[[],[],[]],seats:[['示例',100,[[1,row[0],0]]]]}
test('watch rejects date mismatch, leaked fields and orphan links',()=>{
 assert.equal(validateWatch(w,w.date),w)
 assert.throws(()=>validateWatch(w,'2026-12-10'))
 assert.throws(()=>validateWatch({...w,extra:true},w.date))
 assert.throws(()=>validateWatch({...w,seats:[['示例',1,[[3,row[0],1]]]]},w.date))
})
test('unreported is distinct from flat and neither enters signed rankings',()=>{
 const s=watchSummary(w)
 assert.equal(s.groups[0].total,null)
 assert.equal(s.groups[1].total,0)
 assert.deepEqual(s.groups[1].inflow,[])
 assert.equal(s.seats,1)
})
import {watchResponse} from '../src/features/market-observation/watch-page.mjs'
test('standalone document is safe to open locally and missing snapshots fail closed',async()=>{
 assert.equal(watchResponse({},'1').status,503)
 const hostile={...w,seats:[['</script><img src=x>',-4,[[1,row[0],0]]]]}
 const response=watchResponse({date:w.date,watch:hostile},'download')
 assert.match(response.headers.get('Content-Disposition'),/dragon-tiger-watch.html/)
 const html=await response.text()
 assert.doesNotMatch(html,/<img|fetch\(|XMLHttpRequest|<script src|X-api-key/i)
 assert.match(html,/非投资建议/)
})
test('daily summary and both top fives use only the all board and exclude one positive leader',()=>{
 const rows=Array.from({length:13},(_,i)=>[String(600000+i)+'.SH','股票'+i,0,0,2,i-6,6-i])
 const summary=watchSummary({...w,daily:[rows,[row],[row]]})
 assert.equal(summary.scope,'all-1d')
 assert.equal(summary.net,26)
 const [org,hot]=summary.groups
 assert.equal(org.count,13)
 assert.equal(hot.total,0)
 assert.deepEqual(org.inflow.map(r=>r[2]),[6,5,4,3,2])
 assert.deepEqual(hot.outflow.map(r=>r[2]),[-6,-5,-4,-3,-2])
 assert.equal(org.outflow[0][0],'600000.SH')
 assert.equal(hot.inflow[0][0],'600000.SH')
 assert.equal(summary.hotExLeader,-6)
})
test('leader adjustment preserves zeros, excludes one tied stock, and skips unavailable comparisons',()=>{
 const summary=values=>watchSummary({...w,daily:[values.map((v,i)=>[String(600001+i)+'.SH','股票'+i,0,0,0,null,v]),[],[]]})
 assert.equal(summary([100,100,-25]).hotExLeader,75)
 assert.equal(summary([100,0,null]).hotExLeader,0)
 for(const values of [[],[null],[0,-12],[10,null]])assert.equal(summary(values).hotExLeader,null)
})
