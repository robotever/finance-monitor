import type {StrategyEnvironmentPayload} from './model.mjs'
export type IntradayStrategy = {
 version:'strategy-intraday-v1';marketDate:string;snapshotAt:string;indexQuoteAt:string|null;state:StrategyEnvironmentPayload['state'];matched:string[];
 sample:number;expected:number;breadthPct:number|null;breadthChangePp:number|null;breakoutHeld:number;breakoutSample:number;turnoverRatio:number|null;industryCoverage:number|null
}
export const STRATEGY_NAMES:Record<string,string>
export function snapshotLabel(snapshotAt:string):string
export function selectStrategyReading(daily:StrategyEnvironmentPayload|null,live:IntradayStrategy|null|undefined,now?:number):'daily'|'live'|'delayed'|'waiting'
