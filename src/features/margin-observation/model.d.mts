export type MarginData={version:'margin-observation-v1'|'margin-observation-v2';generatedAt:string;points:{date:string;balanceCny:number|null;marketCapCny:number|null}[]}
export type MarginView={date:string;balanceCny:number;changes:(number|null)[];ratioPct:number|null;series:{date:string;value:number|null;balanceCny:number|null;marketCapCny:number|null}[]}
export function validateMarginObservation(data:unknown,now?:number):MarginData
export function deriveMarginObservation(data:unknown):MarginView
