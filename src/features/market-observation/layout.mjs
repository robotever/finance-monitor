const cards=['strategy','turnover','etf','watch','concept','margin','attention','events','breadth','trend','relay','radar']
export function layout(saved){
 const order=Array.isArray(saved?.order)?saved.order.filter(id=>cards.includes(id)):[]
 const widths=Object.fromEntries(cards.map(id=>{
  const value=saved?.widths?.[id]
  return [id,[1,2,6].includes(value)?value:id==='radar'?6:1]
 }))
 return {order:[...new Set([...order,...cards])],widths}
}
export function swap(current,a,b){
 const order=current.order.slice()
 const i=order.indexOf(a),j=order.indexOf(b)
 if(i>=0&&j>=0)[order[i],order[j]]=[order[j],order[i]]
 return {...current,order}
}
export function events(rows){
 return rows.filter(r=>r.rangeDays===1&&r.netCny>0).sort((a,b)=>b.netCny-a.netCny).slice(0,5)
}
