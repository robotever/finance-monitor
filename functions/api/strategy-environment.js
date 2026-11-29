import {authorized,readBoundedJson,errorResponse,jsonResponse} from '../_lib/market-dashboard.js'
import {readStrategyEnvironment} from '../_lib/strategy-environment.js'
import {validateStrategyEnvironment} from '../../src/features/strategy-environment/model.mjs'
export async function onRequestGet({env}){const p=await readStrategyEnvironment(env.MARKET_DB);return p?jsonResponse(p):errorResponse('STRATEGY_ENVIRONMENT_UNAVAILABLE',503)}
export async function onRequestPost({request,env}){
 if(!env.MARKET_DB||!env.MARKET_DASHBOARD_PUBLISH_TOKEN)return errorResponse('SERVICE_UNAVAILABLE',503)
 try{if(!await authorized(request,env.MARKET_DASHBOARD_PUBLISH_TOKEN))return errorResponse('UNAUTHORIZED',401)}catch{return errorResponse('UNAUTHORIZED',401)}
 let p;try{p=validateStrategyEnvironment(await readBoundedJson(request,200000))}catch{return errorResponse('INVALID_STRATEGY_ENVIRONMENT',400)}
 try{
  const old=await readStrategyEnvironment(env.MARKET_DB)
  if(old&&(p.marketDate<old.marketDate||Date.parse(p.cutoffAt)<Date.parse(old.cutoffAt)||Date.parse(p.observedAt)<Date.parse(old.observedAt)))return errorResponse('OBSOLETE_STRATEGY_ENVIRONMENT',409)
  const r=await env.MARKET_DB.prepare('INSERT INTO strategy_environment_latest(id,market_date,cutoff_at,observed_at,payload_json) VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET market_date=excluded.market_date,cutoff_at=excluded.cutoff_at,observed_at=excluded.observed_at,payload_json=excluded.payload_json WHERE excluded.market_date>=strategy_environment_latest.market_date AND julianday(excluded.cutoff_at)>=julianday(strategy_environment_latest.cutoff_at) AND julianday(excluded.observed_at)>=julianday(strategy_environment_latest.observed_at)').bind(p.marketDate,p.cutoffAt,p.observedAt,JSON.stringify(p)).run()
  if(r.meta?.changes===0)return errorResponse('OBSOLETE_STRATEGY_ENVIRONMENT',409)
  if(r.success===false)return errorResponse('STORAGE_UNAVAILABLE',503)
  return jsonResponse({ok:true,marketDate:p.marketDate,cutoffAt:p.cutoffAt})
 }catch{return errorResponse('STORAGE_UNAVAILABLE',503)}
}
