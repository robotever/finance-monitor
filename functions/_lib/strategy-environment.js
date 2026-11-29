import {validateStrategyEnvironment} from '../../src/features/strategy-environment/model.mjs'
export const ENVIRONMENT_QUERY='SELECT payload_json FROM strategy_environment_latest WHERE id=1'
export async function readStrategyEnvironment(db){if(!db)return null;try{const row=await db.prepare(ENVIRONMENT_QUERY).first();return row?validateStrategyEnvironment(JSON.parse(row.payload_json)):null}catch{return null}}
