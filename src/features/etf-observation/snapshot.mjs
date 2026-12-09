import {validateEtfBundle} from './model.mjs'

const key='finance-monitor:etf-observation:v1'

export function restoreEtfSnapshot(storage){
 try{
  const saved=(storage??globalThis.localStorage)?.getItem(key)
  return saved?{...validateEtfBundle(JSON.parse(saved)),cached:true}:null
 }catch{return null}
}

export function saveEtfSnapshot(bundle,storage){
 if(bundle.cached)return
 try{
  const {margin,...etfs}=bundle
  const target=storage??globalThis.localStorage
  target?.setItem(key,JSON.stringify(etfs))
 }catch{/* Storage may be disabled or full. */}
}

function older(next,current){
 return next.sessions.at(-1)<current.sessions.at(-1)||Date.parse(next.generatedAt)<Date.parse(current.generatedAt)
}

export async function fetchEtfSnapshot(signal,current,fetcher=fetch){
 for(let attempt=0;;attempt++){
  let response
  try{
   response=await fetcher('/api/market-radar/etf',{signal:AbortSignal.any([signal,AbortSignal.timeout(14000)]),cache:'no-store'})
  }catch(error){
   if(signal.aborted||attempt>0)throw error
   continue
  }
  if(attempt===0&&!signal.aborted&&(response.status>=500||response.status===429)){
   await response.body?.cancel().catch(()=>{})
   continue
  }
  if(!response.ok)throw Error('ETF_UNAVAILABLE')
  const next=validateEtfBundle(await response.json())
  if(current&&(older(next,current)||Object.entries(current.boards??{}).some(([id,board])=>!next.boards?.[id]||older(next.boards[id],board))))throw Error('ETF_OUTDATED')
  return next
 }
}
