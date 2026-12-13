const ensure=ok=>{if(!ok)throw Error('INVALID_DRAGON_WATCH')}
const amount=v=>v===null||Number.isSafeInteger(v)
const name=v=>typeof v==='string'&&v.trim().length>0&&v.length<=100
export function validateWatch(w,date){
 ensure(w&&w.date===date&&Object.keys(w).length===4)
 for(const boards of [w.daily,w.three]){
  ensure(Array.isArray(boards)&&boards.length===3)
  for(const rows of boards){
   ensure(Array.isArray(rows)&&rows.length<=1000)
   const seen=new Set()
   for(const r of rows){
    ensure(Array.isArray(r)&&r.length===7&&typeof r[0]==='string'&&/^\d{6}\.(SH|SZ|BJ)$/.test(r[0])&&name(r[1])&&r.slice(2).every(amount)&&!seen.has(r[0]))
    seen.add(r[0])
   }
  }
 }
 ensure(Array.isArray(w.seats)&&w.seats.length<=1000)
 const valid=new Set([1,3].flatMap(n=>(n===1?w.daily:w.three)[2].map(r=>n+r[0])))
 for(const seat of w.seats){
  ensure(Array.isArray(seat)&&seat.length===3&&name(seat[0])&&amount(seat[1])&&Array.isArray(seat[2]))
  for(const link of seat[2])ensure(Array.isArray(link)&&link.length===3&&[1,3].includes(link[0])&&typeof link[1]==='string'&&valid.has(link[0]+link[1])&&amount(link[2]))
 }
 return w
}
export function watchSummary(w){
 const all=w.daily[0]
 const groups=[5,6].map(field=>{
  const rows=all.filter(r=>r[field]!==null).map(r=>[r[0],r[1],r[field]])
  const top=sign=>rows.filter(r=>sign*r[2]>0).sort((a,b)=>sign*(b[2]-a[2])).slice(0,5)
  return {total:rows.length?rows.reduce((s,r)=>s+r[2],0):null,count:rows.length,inflow:top(1),outflow:top(-1)}
 })
 const hot=groups[1],leader=hot.inflow[0]
 const net=all.filter(r=>r[4]!==null)
 return {
  date:w.date,scope:'all-1d',groups,
  net:net.length?net.reduce((s,r)=>s+r[4],0):null,
  hotExLeader:leader&&hot.count>1?hot.total-leader[2]:null,
  seats:w.seats.filter(s=>s[2].some(x=>x[0]===1)).length,
 }
}
