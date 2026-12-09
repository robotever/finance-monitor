import type {EtfBundle} from './model.mjs'

export function restoreEtfSnapshot(storage?: Storage): EtfBundle | null
export function saveEtfSnapshot(bundle: EtfBundle, storage?: Storage): void
export function fetchEtfSnapshot(signal: AbortSignal, current: EtfBundle | null): Promise<EtfBundle>
