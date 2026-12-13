import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reading,mixDelta,marketPulse} from '../src/features/market-observation/scan.mjs'
const row={day:'2026-12-11',slot:'10:30',snapshotAt:'2026-12-11T10:33:00+08:00',strategy:'观察'}
const at=t=>Date.parse('2026-12-11T'+t+':00+08:00')
test('new slot, lunch, prior day, model outage do not authorize expired plans',()=>{
 assert.equal(reading(row,at('10:45')).blocked,false)
 assert.ok(reading(row,at('10:32')).blocked)
 assert.ok(reading(row,at('13:01')).blocked)
 assert.ok(reading(row,at('15:01')).blocked)
 assert.ok(reading({...row,strategy:'综合研判暂停'},at('10:45')).blocked)
 assert.match(reading(row,at('12:00')).label,/午间/)
 assert.ok(reading(row,at('12:00')).blocked)
 assert.equal(reading({...row,slot:'11:30',snapshotAt:'2026-12-11T11:31:00+08:00'},at('12:00')).blocked,false)
 assert.equal(reading(row,at('10:45')+86400000).label,'历史记录')
})
test('allocation compares only adjacent valid same-day intraday results',()=>{
 const a={...row,allocation:[30,5,40,10,15]},b={...row,slot:'09:35',snapshotAt:'2026-12-11T09:38:00+08:00',allocation:[25,5,45,10,15]}
 assert.deepEqual(mixDelta([a,b]),[5,0,-5,0,0])
 for(const other of [{...b,day:'2026-12-10'},{...b,allocation:[]},{...b,slot:'复研'},a])assert.equal(mixDelta([a,other]),null)
})
test('zero is not missing, invalid counts are not printed',()=>{
 const d={scope:{active:100},groups:[{id:'breadth',metrics:[{id:'upCount',value:0},{id:'downCount',value:90}]}]}
 assert.deepEqual(marketPulse(d).counts,[0,10,90])
 d.scope.active=10
 assert.equal(marketPulse(d).counts,null)
})
