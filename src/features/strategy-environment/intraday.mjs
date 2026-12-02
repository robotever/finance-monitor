import {isStrategyEnvironmentOutdated,STRATEGY_IDS} from './model.mjs'

export const STRATEGY_NAMES=Object.fromEntries(STRATEGY_IDS.map((id,i)=>[id,['趋势放量突破','双阳不破','低波防守','区间回调修复'][i]]))
const shanghai=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'})
const readingPart=(value)=>{
 const [day,hm]=shanghai.format(new Date(value)).split(' ')
 return {day,minute:Number(hm.slice(0,2))*60+Number(hm.slice(3)),hm}
}
export function snapshotLabel(snapshotAt){
 const {day,minute,hm}=readingPart(snapshotAt)
 return `${day.slice(5)} ${hm} · ${minute>=900?'收盘快照':'盘中'}`
}

export function selectStrategyReading(daily,live,now=Date.now()){
 const {day,minute}=readingPart(now)
 const weekday=new Date(`${day}T00:00:00Z`).getUTCDay()
 const snapshot=live ? readingPart(live.snapshotAt) : null
 if(live?.marketDate===day && snapshot?.day===day && (!daily || daily.marketDate<day || isStrategyEnvironmentOutdated(daily,now) || daily.state==='证据不足')){
  const age=now-Date.parse(live.snapshotAt),bucket=snapshot.minute
  if(age>=-300000 && bucket>=570){
   if(minute>=900 ? bucket>=900 : age<=25*60000 || minute<780&&minute>=690&&bucket>=675)return 'live'
   return 'delayed'
  }
 }
 if(daily&&!isStrategyEnvironmentOutdated(daily,now))return 'daily'
 if(live && (!daily || live.marketDate>daily.marketDate))return 'delayed'
 return weekday>=1&&weekday<=5&&minute>=570&&minute<900?'waiting':'daily'
}
