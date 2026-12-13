const periods=['09:35','10:30','11:30','13:00','14:00','15:00']
const minuteKey=minute=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
const result=(label,blocked=false)=>({label,blocked})

export function reading(row,now){
 if(!row)return result('尚无小时记录')
 const time=new Date(now+8*3600000)
 const day=time.toISOString().slice(0,10)
 const minute=time.getUTCHours()*60+time.getUTCMinutes()
 const age=now-Date.parse(row.snapshotAt)
 if(!Number.isFinite(age)||age<0)return result('行情时间异常',true)
 if(row.strategy==='暂停判断'||row.strategy==='综合研判暂停')return result(row.mode||'数据不足',true)
 if(time.getUTCDay()%6!==0&&minute>=570&&row.day===day){
  const slot=periods.filter(t=>t<=minuteKey(minute)).at(-1)
  const lunch=minute>=690&&minute<780
  const close=minute>=900
  if(!slot||row.slot!==slot||row.snapshotAt.slice(11,16)<slot||(!lunch&&!close&&age>65*60000))
   return result(close?'未收到收盘复核':lunch?'午间未更新':'本时段未更新',true)
  return result(close?'收盘复核':lunch?'午间回看':'盘中 · 小时判断')
 }
 if(time.getUTCDay()%6!==0&&minute>=570&&minute<900)return result('本时段未更新',true)
 if(row.slot==='复研')return result('收盘后复研 · 含后续信息')
 if(row.slot==='回看')return result('收盘回看 · 补记')
 return result('历史记录')
}

export function mixDelta([current,previous]){
 if(!current||!previous||current.day!==previous.day||
    ![current,previous].every(x=>periods.includes(x.slot)&&x.allocation?.length===5&&x.allocation.every(Number.isFinite))||
    periods.indexOf(current.slot)<=periods.indexOf(previous.slot)||
    !(Date.parse(current.snapshotAt)>Date.parse(previous.snapshotAt)))return null
 return current.allocation.map((n,i)=>n-previous.allocation[i])
}

export function marketPulse(data){
 const get=(group,key)=>data?.groups.find(g=>g.id===group)?.metrics.find(m=>m.id===key)?.value
 const up=get('breadth','upCount'),down=get('breadth','downCount'),n=data?.scope.active
 const counts=[up,down,n].every(x=>Number.isInteger(x)&&x>=0)&&n>0&&up+down<=n?[up,n-up-down,down]:null
 const all=data?.turnover?.rows.find(r=>r.id==='all')
 const comparable=all&&['same-minute','daily-close'].includes(all.comparisonMode)&&Number.isFinite(all.changePct)
 return {counts,rise:get('relay','upCount'),fall:get('relay','downCount'),
  change:comparable?all.changePct:null,basis:all?.comparisonMode==='same-minute'?'较昨日同期':'较昨收'}
}
