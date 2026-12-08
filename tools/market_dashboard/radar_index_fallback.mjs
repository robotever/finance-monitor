import {loadRadarIndex} from '../../functions/_lib/market-radar.js'
import {INDEXES} from '../../src/features/market-radar/model.mjs'
import {createLocalHttp} from './local_home_http.mjs'

const date=process.argv[2]
const fetcher=createLocalHttp()
const indexBars={}
for(let offset=0;offset<INDEXES.length;offset+=3){
 await Promise.all(INDEXES.slice(offset,offset+3).map(async def=>{
  const result=await loadRadarIndex(def.id,{fetcher})
  const bars=result.bars.filter(row=>row.date<=date).slice(-320)
  if(result.status==='ok'&&bars.length>=61)indexBars[def.id]=bars
 }))
}
process.stdout.write(JSON.stringify(indexBars))
