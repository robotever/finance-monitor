import {errorResponse,jsonResponse} from '../../_lib/market-dashboard.js'
import {readEtfObservation} from '../../_lib/etf-observation.js'

export async function onRequestGet({env}){
 const margin=(await readEtfObservation(env.MARKET_DB))?.margin
 return margin?jsonResponse(margin):errorResponse('MARGIN_OBSERVATION_UNAVAILABLE',503)
}
