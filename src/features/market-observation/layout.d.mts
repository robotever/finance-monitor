import type {MarketObservationPayload} from './model.mjs'
type EventRow=MarketObservationPayload['details']['dragonTiger']['rows'][number]
export type Layout={order:string[],widths:Record<string,number>}
export function layout(saved?:unknown):Layout
export function swap(current:Layout,a:string,b:string):Layout
export function events(rows:EventRow[]):EventRow[]
