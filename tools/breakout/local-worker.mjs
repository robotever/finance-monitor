import {parentPort,workerData} from 'node:worker_threads'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {prepare,parameters,workbench} from './engine.mjs'

const day=86400000
function timestamp(date){
 const ms=Date.parse(date+'T00:00:00+08:00')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(ms)||shanghaiDay(ms)!==date)throw Error('日期无效')
 return ms
}
const shanghaiDay=ms=>new Date(ms+8*3600000).toISOString().slice(0,10)
const indexPath='/api/a-share-index/prices/historical'
const sourcePaths=['/api/dump/market-dumps/daily-k/download-url','/api/dump/market-dumps/adjustment-factors/download-url',indexPath]
const {query,project,offline}=workerData
const cli=process.env.HITHINK_FINANCE_CLI||join(project,'tools/npm-global/node_modules/.bin/hithink-finance')
const privateRoot=join(project,'state/breakout-workbench')
async function benchmark(start,end){
 const from=timestamp(start),to=timestamp(end)+day-1
 const cache=join(privateRoot,`csi300-${start}-${end}.json`)
 if(existsSync(cache)){
  try{const data=JSON.parse(readFileSync(cache,'utf8'));if(Date.now()-data.fetchedAt<3600000||offline)return data.rows}catch{}
 }
 if(offline)throw Error('离线缓存缺少这个区间的沪深300基准')
 const key=process.env.HITHINK_FINANCE_API_KEY
 let items
 if(key){
  const url=new URL(indexPath,'https://fuyao.aicubes.cn')
  url.search=new URLSearchParams({thscode:'000300.SH',interval:'1d',start:String(from),end:String(to)})
  const response=await fetch(url,{headers:{'X-api-key':key},redirect:'error',signal:AbortSignal.timeout(25000)})
  if(!response.ok)throw Error('沪深300指数请求失败')
  const result=await response.json()
  if(result.code!==0)throw Error('沪深300指数响应未通过校验')
  items=result.data?.item
 }else{
  const result=JSON.parse(execFileSync(cli,['index','history','--thscode','000300.SH','--start-ms',String(from),'--end-ms',String(to),'--format','json'],{timeout:40000,stdio:['ignore','pipe','pipe'],maxBuffer:4e6}))
  if(!result.ok||result.meta?.truncated)throw Error('沪深300指数历史不可用')
  items=result.data?.item
 }
 const rows=items?.map(r=>[shanghaiDay(r.date_ms),r.close_price]).sort((a,b)=>a[0].localeCompare(b[0]))
 if(!rows?.length||new Set(rows.map(r=>r[0])).size!==rows.length||rows.some(r=>r[0]<start||r[0]>end||!Number.isFinite(r[1])||r[1]<=0))throw Error('沪深300日线不完整')
 try{writeFileSync(cache,JSON.stringify({fetchedAt:Date.now(),rows}),{mode:0o600})}catch{}
 return rows
}
async function execute(){
 const p=parameters(query),start=timestamp(query.start),requestedEnd=timestamp(query.end)
 if(requestedEnd<=start||requestedEnd-start>366*day)throw Error('真实回测每次支持最多366个自然日')
 const dbs=[join(privateRoot,'market.duckdb'),join(project,'data/hithink/market.duckdb')].filter(existsSync)
 if(!dbs.length)throw Error('本机同花顺行情库尚未就绪')
 const from=shanghaiDay(start-300*day)
 const localNow=new Date(Date.now()+8*3600000)
 const cutoff=localNow.getUTCHours()>=16?shanghaiDay(Date.now()):shanghaiDay(Date.now()-day)
 const end=query.end<cutoff?query.end:cutoff
 const bench=await benchmark(from,end)
 const last=bench.at(-1)[0]
 if(last<query.start)throw Error('所选区间没有完整日线')
 const expectedSessions=bench.map(r=>r[0]).join(',')
 const sessionsSql=`SELECT string_agg(date::VARCHAR, ',' ORDER BY date) AS days FROM
 (SELECT DISTINCT date FROM raw_kline_daily WHERE date BETWEEN DATE '${from}' AND DATE '${end}')`
 // Prefer the dedicated dump if complete. A newer shared library may cover
 // sessions the dump lacks. Use one database for the entire run.
 const db=dbs.find(candidate=>{
  try{
   const response=JSON.parse(execFileSync(cli,['--db',candidate,'db','query','--sql',sessionsSql,'--format','json'],{timeout:30000,stdio:['ignore','pipe','pipe']}))
   return response.ok&&response.data?.[0]?.days===expectedSessions
  }catch{return false}
 })
 if(!db)throw Error('本机同花顺日线与沪深300的交易日历未对齐，请检查数据范围')
 const sql=`SELECT r.thscode,r.date,r.open*f.forward_factor,r.high*f.forward_factor,r.low*f.forward_factor,r.close*f.forward_factor,r.volume
 FROM raw_kline_daily r JOIN calc_adjust_factor_daily f USING(date,thscode)
 WHERE r.date BETWEEN DATE '${from}' AND DATE '${last}' AND r.volume>0
 AND f.forward_factor>0 AND regexp_full_match(r.thscode,'[0-9]{6}\\.(SH|SZ|BJ)')
 ORDER BY r.thscode,r.date`
 const tmp=mkdtempSync(join(tmpdir(),'breakout-bars-'))
 try{
  const file=join(tmp,'panel.csv')
  const response=JSON.parse(execFileSync(cli,['--db',db,'db','export','--sql',sql,'--output',file,'--file-format','csv','--format','json'],{timeout:150000,stdio:['ignore','pipe','pipe']}))
  if(!response.ok)throw Error('日线导出失败')
  const lines=readFileSync(file,'utf8').trimEnd().split('\n')
  const rows=lines.slice(1).map(line=>{const [id,date,...n]=line.split(',');return [id,date,...n.map(Number)]})
  const result=workbench(prepare(rows,bench),{start:query.start,end:last},p)
  return {...result,mode:'real',sources:sourcePaths,requestedEnd:query.end}
 }finally{rmSync(tmp,{recursive:true,force:true})}
}
try{parentPort.postMessage(await execute())}catch(e){
 parentPort.postMessage({error:e.status!==undefined?'同花顺数据读取失败，请查看本地服务状态':String(e.message).split('\n')[0].slice(0,140)})
}
