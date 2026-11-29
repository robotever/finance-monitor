import test from 'node:test'
import assert from 'node:assert/strict'
import {selectAuxiliary} from '../tools/market_dashboard/strategy_environment_auxiliary.mjs'
test('auxiliary respects actual capture cutoff, daily close and expiry',()=>{
 const snapshot={capturedAt:'2026-11-27T03:00:00Z',data:{vix:[{date:'2026-11-26',value:22.3},{date:'2026-11-27',value:24}]}}
 const result=selectAuxiliary([snapshot],'2026-11-27T15:00:00+08:00')
 assert.equal(result[0].status,'available');assert.match(result[0].value,/22.3/);assert.doesNotMatch(result[0].value,/24/)
 assert.equal(selectAuxiliary([{...snapshot,capturedAt:'2026-11-27T08:00:00Z'}],'2026-11-27T15:00:00+08:00')[0].status,'missing')
 assert.equal(selectAuxiliary([{capturedAt:'2026-11-27T03:00:00Z',data:{vix:[{date:'2026-11-10',value:30}]}}],'2026-11-27T15:00:00+08:00')[0].status,'missing')
})
test('policy and unavailable roles remain explicit; no extrapolation from other series',()=>{
 const r=selectAuxiliary([],'2026-11-27T15:00:00+08:00');assert.equal(r.length,5);assert.ok(r.every(x=>x.status==='missing'&&x.value===null));assert.match(r[4].reason,/政策/)
})

test('official AJAX policy directory parses real fields, keeps original URL and filters generic administration',async()=>{
 const {parsePolicies}=await import('../tools/market_dashboard/strategy_environment_auxiliary.mjs')
 const rows=parsePolicies([{TITLE:'关于推动资本市场改革的通知',URL:'https://www.gov.cn/zhengce/content/202611/test.htm',DOCRELPUBTIME:'2026-11-26'},{TITLE:'基金会管理条例',URL:'https://www.gov.cn/zhengce/content/202611/other.htm',DOCRELPUBTIME:'2026-11-26'}])
 assert.equal(rows.length,1);assert.equal(rows[0].url,'https://www.gov.cn/zhengce/content/202611/test.htm')
 const s={capturedAt:'2026-11-26T10:00:00Z',data:{},policies:rows}
 assert.equal(selectAuxiliary([s],'2026-11-26T15:00:00+08:00')[4].status,'missing')
 assert.equal(selectAuxiliary([s],'2026-11-27T15:00:00+08:00')[4].status,'available')
 assert.match(selectAuxiliary([s],'2026-11-27T15:00:00+08:00')[4].reason,/https:\/\/www.gov.cn/)
})
