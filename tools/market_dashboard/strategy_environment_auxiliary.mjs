// Context only. Actual capture time gates use; a later historical download is never PIT evidence.
import {fetchRiskSource} from '../../functions/_lib/cross-market-risk.js'
import {readFile,writeFile,mkdir,rename,readdir,unlink} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const defs=[['vix','波动 VIX'],['dollar','美元指数'],['us10y','美国10年期国债收益率'],['cnh','美元/离岸人民币']]
const policyUrl='https://www.gov.cn/zhengce/zuixin/ZUIXINZHENGCE.json'
export function selectAuxiliary(snapshots,cutoffAt){
 const cutoff=Date.parse(cutoffAt),sorted=[...snapshots].filter(s=>Number.isFinite(Date.parse(s.capturedAt))&&Date.parse(s.capturedAt)<=cutoff).sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt))
 const result=defs.map(([id,label])=>{
  for(const s of sorted){
   if(cutoff-Date.parse(s.capturedAt)>96*3600000)continue
   // Date-only daily bars require the entire UTC day to have ended before capture.
   const row=(s.data?.[id]??[]).filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(r.value)&&Date.parse(r.date+'T00:00:00Z')+86400000<=Date.parse(s.capturedAt)&&cutoff-Date.parse(r.date+'T00:00:00Z')<=144*3600000).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)
   if(row)return {label,value:`${row.value}（${row.date}日线）`,asOf:s.capturedAt,status:'available',reason:'实际抓取于收盘截断前；仅作辅助背景，不参与四策略触发。日线结束后才采用，非实时行情。'}
  }
  return {label,value:null,asOf:null,status:'missing',reason:'没有收盘截断前抓取且未过期的合格快照；不将事后下载的历史值冒充当时已知。'}
 })
 const policy=sorted.flatMap(s=>(s.policies??[]).filter(r=>Date.parse(r.availableAt)<=cutoff&&cutoff-Date.parse(r.availableAt)<7*86400000).map(r=>({...r,capturedAt:s.capturedAt}))).at(0)
 result.push(policy?{label:'国内政策',value:policy.title,asOf:policy.capturedAt,status:'available',reason:`国务院政策库 ${policy.date}；仅有日期的条目次日后才采用，仅显示原文标题，不推断政策方向。原文：${policy.url}`}:{label:'国内政策',value:null,asOf:null,status:'missing',reason:'未找到收盘前已抓取、发布时间可核对且未过期的官方政策条目；不以新闻条数判断政策方向。'})
 return result
}
export function parsePolicies(input){
 if(!Array.isArray(input)||input.length>5000)return []
 const economic=/资本市场|证券|股票|证券投资基金|公募|私募|货币|利率|信贷|银行|房地产|住房|债券|财政|税收|税费|金融|外汇|投资|消费|产业|能源|科技|就业|进出口|贸易|经济|养老保险/
 return input.flatMap(row=>{
  const title=typeof row?.TITLE==='string'?row.TITLE.trim():null,url=row?.URL,date=row?.DOCRELPUBTIME
  if(typeof title!=='string'||!title||title.length>250||!economic.test(title)||typeof url!=='string'||!/^https:\/\/www\.gov\.cn\/zhengce\//.test(url)||!/20\d{2}-\d{2}-\d{2}/.test(date))return []
  const parsed=Date.parse(date+'T00:00:00+08:00');if(!Number.isFinite(parsed)||new Date(parsed+8*3600000).toISOString().slice(0,10)!==date)return []
  return [{title,url,date,availableAt:new Date(parsed+86400000).toISOString()}]
 }).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100)
}
export async function captureAuxiliary(directory,{now=Date.now(),force=false}={}){
 await mkdir(directory,{recursive:true,mode:0o700})
 const files=(await readdir(directory)).filter(x=>/^capture-\d+\.json$/.test(x)).sort(),snapshots=[]
 for(const file of files){try{const s=JSON.parse(await readFile(join(directory,file),'utf8'));if(s.capturedAt)snapshots.push(s)}catch{}}
 const last=Math.max(0,...snapshots.map(s=>Date.parse(s.capturedAt)).filter(Number.isFinite))
 if(force||now-last>=2*3600000){
  const records=await Promise.all(['vix','dollar','treasury','cnh'].map(async id=>{try{return await fetchRiskSource(id,{now})}catch{return {}}}))
  let policies=[],policyReceived=0
  try{const r=await fetch(policyUrl,{signal:AbortSignal.timeout(10000)});if(r.ok){const html=await r.text();if(html.length<2000000){const rows=JSON.parse(html);policyReceived=Array.isArray(rows)?rows.length:0;policies=parsePolicies(rows)}}}catch{}
  const snapshot={capturedAt:new Date(Date.now()).toISOString(),data:Object.assign({},...records),policies,policyMatched:policies.length,policyReceived}
  // capture timestamp is response completion, never request start/backdated now.
  const target=join(directory,`capture-${Date.now()}.json`);await writeFile(target+'.tmp',JSON.stringify(snapshot),{mode:0o600});await rename(target+'.tmp',target);snapshots.push(snapshot)
  for(const file of files.slice(0,-120))await unlink(join(directory,file)).catch(()=>{})
 }
 return snapshots
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const snapshots=await captureAuxiliary(process.argv[2]);process.stdout.write(JSON.stringify(selectAuxiliary(snapshots,process.argv[3])))
}
