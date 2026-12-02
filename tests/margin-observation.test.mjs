import test from 'node:test'
import assert from 'node:assert/strict'
import {deriveMarginObservation,validateMarginObservation} from '../src/features/margin-observation/model.mjs'
function fixture(){return {version:'margin-observation-v2',generatedAt:'2026-11-25T01:00:00Z',points:Array.from({length:22},(_,i)=>({date:`2026-11-${String(i+1).padStart(2,'0')}`,balanceCny:2e12+i*1e8,marketCapCny:1e14}))}}
test('changes use exact trading-session offsets and ratio uses same-day total cap',()=>{
 const p=fixture(),v=deriveMarginObservation(p)
 assert.deepEqual(v.changes,[1e8,5e8,20e8]);assert.ok(Math.abs(v.series.at(-1).value-2.0021)<1e-10)
 p.points.at(-6).balanceCny=null;p.points.at(-1).marketCapCny=null
 const gap=deriveMarginObservation(p);assert.deepEqual(gap.changes,[1e8,null,20e8]);assert.equal(gap.series.at(-1).value,null)
})
test('future sessions, duplicates and imaginary or incompatible amounts are rejected',()=>{
 for(const tamper of [p=>p.points[1].date=p.points[0].date,p=>p.points.at(-1).date='2099-12-03',p=>p.points.at(-1).marketCapCny=100,p=>p.points.at(-1).balanceCny=Infinity]){const p=fixture();tamper(p);assert.throws(()=>validateMarginObservation(p))}
})

test('legacy total-cap snapshots preserve balances but are unsuitable for the current ratio',()=>{
 const p=fixture();p.version='margin-observation-v1'
 const d=deriveMarginObservation(p);assert.deepEqual(d.changes,[1e8,5e8,20e8]);assert.equal(d.ratioPct,null);assert.ok(d.series.every(row=>row.value===null))
})
