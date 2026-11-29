export type MaybeNumber=number|null
export type StrategyEnvironmentPayload={
 schemaVersion:'strategy-environment-v1';ruleVersion:'research-v1';marketDate:string;expectedMarketDate:string;observedAt:string;cutoffAt:string;status:'ready'|'partial'|'stale';state:'偏强'|'修复'|'震荡'|'偏弱'|'系统性下跌'|'证据不足';summary:string;
 coverage:{expected:number;valid:number;excluded:number;ratio:number;poolDate:string;poolMode:string};
 index:{code:'000985';close:MaybeNumber;ma20:MaybeNumber;ma60:MaybeNumber;return5d:MaybeNumber;ma20Change5d:MaybeNumber};
 breadth:{above:MaybeNumber;total:MaybeNumber;percent:MaybeNumber;previousAbove:MaybeNumber;previousPercent:MaybeNumber;changePp:MaybeNumber};
 breakout:{held:MaybeNumber;total:MaybeNumber;percent:MaybeNumber;recent:{date:string;held:MaybeNumber;total:MaybeNumber;percent:MaybeNumber}[]};volume:{medianRatio:MaybeNumber;sample:MaybeNumber};
 industries:{classification:string;asOf:string|null;matched:MaybeNumber;total:MaybeNumber;coverage:MaybeNumber;leaders:{name:string;sample:number;breadthPercent:MaybeNumber;breadthChangePp:MaybeNumber;return5d:MaybeNumber;relativeReturn5d:MaybeNumber}[];strongCount:MaybeNumber;eligibleCount:MaybeNumber;notes:string[]};
 strategies:{id:'trend_expansion'|'double_yang_resilience'|'defensive_vol'|'range_reentry';name:string;matched:boolean;conditions:{label:string;passed:boolean|null;detail:string}[]}[];
 conflicts:string[];limitations:string[];sources:{name:string;url:string;asOf:string|null}[];auxiliary:{label:string;value:string|null;asOf:string|null;status:'available'|'missing';reason:string}[]
}
export const STRATEGY_ENVIRONMENT_VERSION:'strategy-environment-v1'
export const STRATEGY_IDS:string[]
export function validateStrategyEnvironment(payload:unknown,now?:number):StrategyEnvironmentPayload
export function loadStrategyEnvironment(options?:{fetcher?:typeof fetch;signal?:AbortSignal;now?:number}):Promise<StrategyEnvironmentPayload>
export function isStrategyEnvironmentOutdated(payload:StrategyEnvironmentPayload,now?:number):boolean
