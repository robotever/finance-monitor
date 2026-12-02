import {validDate} from '../cross-market-risk/parsers.mjs'

const check=(condition)=>{if(!condition)throw Error('INVALID_MARGIN_OBSERVATION')}
const within=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max
function shape(value,keys){check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key)))}
export function validateMarginObservation(data,now=Date.now()){
 shape(data,['version','generatedAt','points'])
 const time=Date.parse(data.generatedAt)
 check(['margin-observation-v1','margin-observation-v2'].includes(data.version)&&typeof data.generatedAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(data.generatedAt)&&Number.isFinite(time)&&time<=now+300000&&Array.isArray(data.points)&&data.points.length>=21&&data.points.length<=275)
 const lastDay=new Date(time+8*3600000).toISOString().slice(0,10)
 let prior=''
 for(const row of data.points){
  shape(row,['date','balanceCny','marketCapCny'])
  check(validDate(row.date)&&row.date>prior&&row.date<=lastDay&&(row.balanceCny===null||within(row.balanceCny,1e10,2e13))&&(row.marketCapCny===null||within(row.marketCapCny,2e13,6e14)))
  prior=row.date
 }
 check(data.points.at(-1).balanceCny!==null)
 return data
}
export function deriveMarginObservation(input){
 const data=validateMarginObservation(input),last=data.points.at(-1)
 const changes=[1,5,20].map(n=>{
  const comparison=data.points.at(-1-n)?.balanceCny
  return comparison==null?null:last.balanceCny-comparison
 })
 const series=data.points.map(({date,balanceCny,marketCapCny})=>({date,value:data.version==='margin-observation-v1'||balanceCny===null||marketCapCny===null?null:balanceCny/marketCapCny*100,balanceCny,marketCapCny}))
 return {date:last.date,balanceCny:last.balanceCny,changes,series,ratioPct:series.at(-1).value}
}
