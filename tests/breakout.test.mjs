import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,prepare,run,workbench} from '../tools/breakout/engine.mjs'
function scenario(nextOpen=101){
 const d=Array.from({length:90},(_,i)=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10))
 const bars=d.map((date,i)=>{
  if(i===61)return ['TEST',date,100,104,99,103,30]
  if(i===62)return ['TEST',date,nextOpen,Math.max(104,nextOpen),99,100,10]
  return ['TEST',date,100,101,99,100,10]
 })
 return {data:prepare(bars,d.map(date=>[date,100])),interval:{start:d[60],end:d[73]},d}
}
test('close breaks prior highs, executes next open, exits after maximum hold and reports costs and false breakout',()=>{
 const {data,interval,d}=scenario()
 const result=run(data,interval,{...defaults,hold:4,positions:1})
 const trade=result.trades[0]
 assert.equal(trade.signal,d[61]);assert.equal(trade.buyDate,d[62]);assert.equal(trade.exitDate,d[66])
 assert.equal(trade.buy,101);assert.equal(trade.falseBreak,true)
 assert.ok(result.metrics.cost>0);assert.ok(result.metrics.total<0)
 assert.equal(result.metrics.tradeCount,1);assert.equal(result.metrics.falseRate,1)
})
test('opening price constraint rejects next-open entry without later chase',()=>{
 const {data,interval}=scenario(110)
 const result=run(data,interval,defaults)
 assert.equal(result.metrics.blocked,1);assert.equal(result.trades.length,0)
})
test('sensitivity recomputes and nominal result and overlap match applied parameters',()=>{
 const {data,interval}=scenario()
 const result=workbench(data,interval,defaults)
 assert.equal(result.sensitivity.cells.length,3)
 assert.equal(result.sensitivity.cells[1][1],result.metrics.sharpe)
 assert.equal(result.eventBars['TEST@'+result.trades[0].buyDate].length>0,true)
})
