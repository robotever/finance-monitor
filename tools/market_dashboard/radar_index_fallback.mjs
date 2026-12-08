import {loadRadarIndex} from '../../functions/_lib/market-radar.js'
import {INDEXES} from '../../src/features/market-radar/model.mjs'
import {createLocalHttp} from './local_home_http.mjs'
import {upstreamText} from '../../functions/_lib/upstream.js'
import {parseDaily} from '../../src/features/market-watch/model.mjs'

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
let nasdaqQuote
try{
 const url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=us.IXIC,day,,,60,qfq'
 const quote=parseDaily(JSON.parse(await upstreamText(url,{fetcher,headers:{Referer:'https://gu.qq.com/'}})),'us.IXIC')
 if(quote.marketDate<=date)nasdaqQuote=quote
}catch{}
process.stdout.write(JSON.stringify({indexBars,nasdaqQuote}))
