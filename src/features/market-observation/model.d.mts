import type {TurnoverPayload} from './turnover.mjs'
import type {IntradayStrategy} from '../strategy-environment/intraday.mjs'
export type AttentionListId='day'|'hour'|'surgeDay'|'surgeHour'
export type AttentionRow={code:string;name:string;rank:number;heat:string|null;rankChange:number|null}
export type AttentionPoint={date:string;rank:number}
export type MarketAttentionPayload={version:'market-attention-v1';collectedAt:string;lists:Partial<Record<AttentionListId,{asOf:string;rows:AttentionRow[]}>>;history:Record<string,AttentionPoint[]>}
export const ATTENTION_LISTS:readonly AttentionListId[]
export type ObservationMetric={id:string;label:string;value:number|null;unit:string;date:string;mode:'intraday'|'daily'|'previous-close';sample:number|null;reason:string|null}
export type ObservationGroup={id:'breadth'|'trend'|'turnover'|'relay';title:string;asOf:string;metrics:ObservationMetric[]}
export type MarketObservationPayload={schemaVersion:'market-observation-v1';observedAt:string;marketDate:string;previousMarketDate:string;snapshotAt:string;scope:{name:string;expected:number;received:number;active:number;excluded:number;historyMatched:number;historyExpected:number;historyAsOf:string};groups:ObservationGroup[];details:{distribution:{label:string;count:number}[];relay:{date:string;asOf:string;status:string;sourceSealRate:number|null;upCount:number|null;downCount:number|null;openCount:number|null;touchedCount:number|null;ladder:{boards:number;count:number}[];reasonBreadth?:{date:string;asOf:string;sample:number;annotated:number;tags:{label:string;count:number}[]};yesterdayLimitUp:{date:string;expected:number;matched:number;meanReturn:number|null;promotionRate:number|null}};dragonTiger:{date:string;asOf:string;status:string;rows:{code:string|null;name:string|null;netCny:number|null;buyCny:number|null;sellCny:number|null;rangeDays?:number|null}[];note:string|null};abnormal:{asOf:string;status:string;rows:{code:string|null;name:string|null;startDate:string;endDate:string|null;label:string}[];note?:string|null}};sources:{id:string;url:string;asOf:string}[];notes:string[];cached?:boolean;turnover?:TurnoverPayload;strategyMatch?:IntradayStrategy;attention?:MarketAttentionPayload;dragonTop?:{date:string;inflow:[string,number][];outflow:[string,number][]}}
export const MARKET_OBSERVATION_VERSION:'market-observation-v1'
export const OBSERVATION_METRICS:Record<string,string[]>
export function validateMarketObservation(p:unknown,now?:number):MarketObservationPayload
