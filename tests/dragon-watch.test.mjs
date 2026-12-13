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
