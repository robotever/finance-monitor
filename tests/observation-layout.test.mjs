import test from 'node:test'
import assert from 'node:assert/strict'
import {layout,swap,events} from '../src/features/market-observation/layout.mjs'

test('workspace keeps all cards, ignores broken preferences and can swap',()=>{
 const base=layout()
 assert.equal(base.order.length,12)
 const moved=swap(base,'attention','strategy')
 assert.equal(moved.order[0],'attention')
 assert.deepEqual(layout({...moved,order:['attention','attention','old',...moved.order]}),moved)
 assert.deepEqual(layout({order:1,widths:{strategy:'invalid'}}),base)
 assert.deepEqual(swap(moved,'strategy','attention'),base)
})
test('daily institution ranking excludes missing, three-day and negative entries',()=>{
 const rows=[3,1,7,8,2,6,9,-11,null].map((netCny,i)=>({code:String(i),rangeDays:i===6?3:1,netCny}))
 assert.deepEqual(events(rows).map(x=>x.netCny),[8,7,6,3,2])
 assert.equal(rows[0].netCny,3)
})
