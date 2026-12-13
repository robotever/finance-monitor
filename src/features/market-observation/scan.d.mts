import type {MarketObservationPayload} from './model.mjs'
type RecordRow={day:string;slot:string;snapshotAt:string;strategy:string;mode?:string;allocation?:number[]}
export function reading(row:RecordRow|undefined,now:number):{label:string;blocked:boolean}
export function mixDelta(rows:RecordRow[]):number[]|null
export function marketPulse(data:MarketObservationPayload|null):{counts:number[]|null;rise?:number|null;fall?:number|null;change:number|null;basis:string}
