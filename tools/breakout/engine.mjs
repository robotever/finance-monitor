export const defaults={high:55,low:20,ratio:1.5,hold:60,slippage:10,fee:3,tax:5,positions:10}
export function parameters(input){
 const p={}
 for(const [key,min,max,integer] of [['high',20,150,true],['low',5,80,true],['ratio',1,8,false],['hold',2,250,true],['slippage',0,200,false],['fee',0,100,false],['tax',0,100,false],['positions',1,30,true]]){
  const v=Number(input[key]??defaults[key])
  if(!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error('参数超出范围')
  p[key]=v
 }
 return p
}
const avg=a=>a.length?a.reduce((a,b)=>a+b,0)/a.length:0
function sd(a){
 const mean=avg(a)
 return a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/(a.length-1)):0
}
const div=(a,b)=>b>0?a/b:null
const multiple=(a,b)=>a/b-1
const periodWin=(rows,key)=>{
 const groups=new Map()
 for(let i=1;i<rows.length;i++){
  const date=rows[i].date,label=key==='month'?date.slice(0,7):date.slice(0,4)+'Q'+Math.ceil(Number(date.slice(5,7))/3)
  if(!groups.has(label))groups.set(label,[rows[i-1].nav,rows[i].nav])
  else groups.get(label)[1]=rows[i].nav
 }
 return div([...groups.values()].filter(([a,b])=>b>a).length,groups.size)
}
export function prepare(stockRows,benchmark){
 const dates=benchmark.map(r=>r[0]),index=new Map(dates.map((d,i)=>[d,i])),stocks=new Map()
 for(const [symbol,date,o,h,l,c,v] of stockRows){
  const i=index.get(date)
  if(i===undefined||![o,h,l,c,v].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c)||l>Math.min(o,c))continue
  if(!stocks.has(symbol))stocks.set(symbol,[])
  stocks.get(symbol)[i]={o,h,l,c,v}
 }
 return {dates,benchmark,stocks}
}
export function run(data,interval,input,{details=true}={}){
 const p=parameters(input),{dates,benchmark,stocks}=data
 const start=dates.findIndex(d=>d>=interval.start),end=dates.findLastIndex(d=>d<=interval.end)
 if(start<1||end<=start)throw Error('回测区间缺少有效交易日')
 const candidates=Array.from({length:end+1},()=>[])
 const usable=Math.max(59,p.high,20)
 for(const [symbol,bars] of stocks){
  let consecutive=0
  for(let i=Math.max(0,start-usable);i<end;i++){
   const bar=bars[i];consecutive=bar?consecutive+1:0
   if(!bar||i<start||consecutive<=usable)continue
   const prior=bars.slice(i-usable,i),high=Math.max(...prior.slice(-p.high).map(x=>x.h))
   if(bar.c<=high)continue
   const ma=(bar.c+prior.slice(-59).reduce((s,x)=>s+x.c,0))/60
   const ratio=bar.v/avg(prior.slice(-20).map(x=>x.v))
   if(bar.c>ma&&ratio>=p.ratio)candidates[i].push({symbol,high,ratio,signal:dates[i]})
  }
 }
 let cash=1e6,cost=0,peak=1,signals=0,blocked=0,capacity=0,exitBlocked=0
 const positions=new Map(),closed=[],curve=[]
 const baseline=benchmark[start][1]
 const size=()=>cash+[...positions.values()].reduce((sum,x)=>sum+x.quantity*x.last,0)
 for(let i=start;i<=end;i++){
  if(i>start){
   for(const [symbol,x] of positions){
    if(!x.exit)continue
    const bar=stocks.get(symbol)[i]
    if(!bar||bar.o/x.last<=.952){exitBlocked++;continue}
    const gross=x.quantity*bar.o,net=gross*(1-p.slippage/10000)*(1-(p.fee+p.tax)/10000)
    cash+=net;cost+=gross-net
    closed.push({...x,exitDate:dates[i],sell:bar.o,return:net/x.paid-1,days:i-x.entry,exitIndex:i})
    positions.delete(symbol)
   }
   const ranked=candidates[i-1].sort((a,b)=>b.ratio-a.ratio||a.symbol.localeCompare(b.symbol))
   for(const c of ranked){
    if(positions.has(c.symbol))continue
    signals++
    if(positions.size>=p.positions||cash<1){capacity++;continue}
    const bars=stocks.get(c.symbol),bar=bars[i]
    if(!bar||bar.o/bars[i-1].c>=1.048){blocked++;continue}
    const paid=Math.min(cash,size()/p.positions),gross=paid/(1+p.slippage/10000)/(1+p.fee/10000)
    cash-=paid;cost+=paid-gross
    positions.set(c.symbol,{...c,entry:i,buyDate:dates[i],buy:bar.o,quantity:gross/bar.o,paid,last:bar.o,exit:null,falseBreak:false,diagnosed:false,diagnosticBars:0})
   }
  }
  for(const [symbol,x] of positions){
   const bars=stocks.get(symbol),bar=bars[i]
   if(!bar)continue
   x.last=bar.c
   if(i-x.entry<5){x.diagnosticBars++;if(bar.c<x.high)x.falseBreak=true}
   if(x.diagnosticBars===5||x.falseBreak)x.diagnosed=true
   const prior=bars.slice(Math.max(0,i-p.low),i).filter(Boolean)
   if(!x.exit&&(i-x.entry+1>=p.hold||prior.length===p.low&&bar.c<Math.min(...prior.map(b=>b.l))))x.exit=i-x.entry+1>=p.hold?'持有期':'跌破退出低点'
  }
  const nav=size()/1e6,base=benchmark[i][1]/baseline
  peak=Math.max(peak,nav)
  curve.push({date:dates[i],nav,base,excess:nav/base-1,drawdown:nav/peak-1})
 }
 const nav=curve.at(-1).nav,base=curve.at(-1).base,n=curve.length-1
 const returns=curve.slice(1).map((x,i)=>multiple(x.nav,curve[i].nav))
 const bases=curve.slice(1).map((x,i)=>multiple(x.base,curve[i].base))
 const active=returns.map((r,i)=>r-bases[i]),vol=sd(returns)*Math.sqrt(252),tracking=sd(active)*Math.sqrt(252)
 const downside=Math.sqrt(avg(returns.map(r=>Math.min(0,r)**2)))*Math.sqrt(252)
 const annual=nav**(252/n)-1,benchmarkAnnual=base**(252/n)-1,maxDrawdown=Math.min(...curve.map(r=>r.drawdown))
 const meanReturn=avg(returns),meanBase=avg(bases)
 const covariance=avg(returns.map((r,i)=>(r-meanReturn)*(bases[i]-meanBase)))
 const beta=div(covariance,avg(bases.map(r=>(r-meanBase)**2)))
 const trades=[...closed,...positions.values()]
 const diagnosed=trades.filter(x=>x.diagnosed)
 const metrics={total:nav-1,annual,benchmark:base-1,annualExcess:annual-benchmarkAnnual,maxDrawdown,vol,downside,tracking,
  sharpe:div(avg(returns)*252,vol),sortino:div(avg(returns)*252,downside),calmar:div(annual,-maxDrawdown),
  information:div(avg(active)*252,tracking),beta,alpha:beta===null?null:(avg(returns)-beta*avg(bases))*252,
  monthWin:periodWin(curve,'month'),quarterWin:periodWin(curve,'quarter'),cost,signals,blocked,capacity,exitBlocked,
  tradeCount:closed.length,openCount:positions.size,win:div(closed.filter(x=>x.return>0).length,closed.length),
  averageHold:closed.length?avg(closed.map(x=>x.days)):null,falseRate:div(diagnosed.filter(x=>x.falseBreak).length,diagnosed.length),diagnosed:diagnosed.length}
 if(!details)return metrics
 const events=trades.map(x=>({ ...x,exitDate:x.exitDate??null }))
 return {metrics,curve,trades:events, coverage:{symbols:stocks.size,sessions:curve.length,start:dates[start],end:dates[end]}}
}
export function eventBars(data,trade,lowWindow=20){
 const start=Math.max(0,trade.entry-25),end=Math.min(data.dates.length-1,(trade.exitIndex??trade.entry+20)+5)
 const bars=data.stocks.get(trade.symbol)
 return data.dates.slice(start,end+1).flatMap((date,i)=>{
  const offset=start+i,bar=bars[offset]
  if(!bar)return []
  const prior=bars.slice(Math.max(0,offset-lowWindow),offset).filter(Boolean)
  return [{date,...bar,exitLow:prior.length===lowWindow?Math.min(...prior.map(b=>b.l)):null}]
 })
}
export function workbench(data,interval,params){
 const result=run(data,interval,params)
 const high=[...new Set([Math.max(20,params.high-15),params.high,Math.min(150,params.high+25)])]
 const ratios=[...new Set([Math.max(1,params.ratio-.3),params.ratio,Math.min(8,params.ratio+.5)])]
 return {...result,params,sensitivity:{high,ratios,cells:ratios.map(r=>high.map(h=>h===params.high&&r===params.ratio?result.metrics.sharpe:run(data,interval,{...params,high:h,ratio:r},{details:false}).sharpe))},
  eventBars:eventBarsForTrades(data,result.trades,params.low)}
}
function eventBarsForTrades(data,trades,lowWindow){
 return Object.fromEntries(trades.map(x=>[x.symbol+'@'+x.buyDate,eventBars(data,x,lowWindow)]))
}
