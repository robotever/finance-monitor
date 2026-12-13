import {validateWatch,watchSummary} from './watch-model.mjs'

export function watchResponse(flow,mode){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
 if(!flow?.watch)return new Response('榜单尚未对齐',{status:503,headers})
 const w=validateWatch(flow.watch,flow.date)
 if(mode==='summary')return Response.json(watchSummary(w),{headers})
 if(mode==='download')headers['Content-Disposition']='attachment; filename="dragon-tiger-watch.html"'
 return new Response(renderWatch(w),{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})
}

export function renderWatch(w){
 return String.raw`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<link rel="icon" href="data:,"><title>龙虎榜机构与游资观察 · Finance Monitor</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b1113;color:#edf6f6;font:14px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;--line:#2a3a3e;--muted:#a0b7bc;--lime:#b5f668;--up:#ff806d;--down:#45d5b6}
main{width:min(1580px,96%);margin:22px auto}h1,h2,h3,p{margin:0}h1{font-size:clamp(21px,2.4vw,32px);letter-spacing:.02em}h2{font-size:16px}h3{font-size:14px}
small,p,footer,label{color:var(--muted);font-size:12px}strong,.tag{color:var(--lime)}.tag{font:650 11px monospace;letter-spacing:2px}.warning{color:#ffd189}
header,nav,.line,.tools,.heading{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.tools{justify-content:flex-start;gap:5px}
button,input,select{cursor:pointer;font:inherit;background:#182528;border:1px solid #36484d;color:inherit;padding:7px 12px;border-radius:5px;max-width:100%}input{cursor:text;width:145px}button:hover,select:hover{border-color:var(--lime)}:focus-visible{outline:2px solid #aaf0ff;outline-offset:-2px}button[aria-pressed=true]{background:var(--lime);color:#15211a;font-weight:650}
nav{margin:18px 0 10px}.panel,#metrics{background:#121c1f;border:1px solid var(--line);border-radius:8px;min-width:0;overflow:hidden}#metrics{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}#metrics article{padding:13px;border-left:1px solid var(--line)}#metrics b{display:block;font-size:clamp(18px,1.7vw,27px);margin:3px 0}
.pos{color:var(--up)}.neg{color:var(--down)}.layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(330px,1fr);gap:12px;margin:12px 0;align-items:start}
.heading{padding:12px 14px;border-bottom:1px solid var(--line)}.table{max-height:665px;overflow:auto;scrollbar-color:#49636a transparent}
.row{display:grid;align-items:center;grid-template-columns:1.15fr minmax(110px,1.45fr) repeat(3,1fr);text-align:right;width:100%;border:0;border-bottom:1px solid #26373b;border-radius:0;background:transparent;padding:9px 14px;gap:8px}.row>span:first-child{text-align:left}.row small{display:block}.row.head{position:sticky;top:0;background:#1a282b;color:var(--muted);font-size:12px;z-index:1}.row:hover,.row.current,.seat:hover,.seat.current{background:#203438;box-shadow:inset 3px 0 var(--lime)}
.bar{position:relative;height:10px;background:#253337;border-radius:2px}.bar:after{content:'';position:absolute;left:50%;height:16px;top:-3px;border-left:1px solid #94a8a9}.bar i{position:absolute;height:100%;background:currentColor;border-radius:2px}
aside{display:grid;gap:12px;min-width:0}.box{padding:12px 14px}.line{padding:5px 0}.seat{display:grid;align-items:center;grid-template-columns:1.2fr 1fr 1fr;text-align:right;width:100%;border:0;border-radius:0;background:transparent;border-bottom:1px solid var(--line);padding:9px 12px;gap:8px}.seat span:first-child{text-align:left}#seats{max-height:320px;overflow:auto}.links button{font-size:12px;margin:4px 4px 0 0;padding:5px 7px}.big{font-size:21px}#scope{margin-top:7px}footer{overflow-wrap:anywhere;line-height:1.9;padding:5px}#info{border-top:2px solid var(--lime)}#hint{color:#ffc474}#sort{max-width:150px}
@media(max-width:1100px){#metrics{grid-template-columns:repeat(4,1fr)}.layout{grid-template-columns:1fr}aside{grid-template-columns:1fr 1fr}.table{max-height:450px}}
@media(max-width:680px){main{margin:12px auto;width:95%}#metrics{grid-template-columns:repeat(2,minmax(0,1fr))}#metrics article{padding:7px 10px}#metrics b{margin:0}.layout,aside{grid-template-columns:minmax(0,1fr)}.row{font-size:12px;grid-template-columns:1.25fr repeat(3,1fr);gap:4px;padding:8px}.row .bar,.row.head span:nth-child(2){display:none}.row small{font-size:10px}.table{max-height:335px}.tools button,select,input{font-size:12px;padding:6px}.heading{padding:10px}#metrics article:last-child{grid-column:span 2}.row span{overflow-wrap:anywhere}}
</style></head>
<body><main>
<header><div><div class="tag">FINANCE MONITOR　/　市场观测</div><h1>龙虎榜机构与游资观察</h1></div>
<div><strong>真实数据 · 交易日 <time id="day"></time></strong>　<span class="warning">非投资建议</span><p>同花顺金融数据 API · 盘后快照 · 金额单位为亿元</p></div></header>
<nav><div class="tools" id="boards"><button>全部榜</button><button>机构榜</button><button>游资榜</button></div>
<div class="tools" id="periods"><button>一日榜</button><button>三日榜</button></div></nav>
<section id="metrics" aria-label="统计摘要"></section><p id="scope" role="status"></p><p id="hint"></p>
<div class="layout"><section class="panel"><div class="heading"><h2>上榜股票</h2><div class="tools"><input type="search" id="search" placeholder="名称或代码" aria-label="名称或代码"><select id="sort" aria-label="排序字段"><option>榜单净额</option><option>机构净额</option><option>游资净额</option></select><button id="order">从高到低 ↓</button></div></div>
<div class="table" id="table"><div class="row head"><span>股票 / 代码</span><span id="barTitle"></span><span>榜单净额</span><span>机构净额</span><span>游资净额</span></div><div id="rows"></div></div></section>
<aside><section class="panel" id="info"><div class="heading"><h2>关联记录</h2><small>按绝对金额取前五</small></div><div class="box" id="detail" aria-live="polite"></div></section>
<section class="panel"><div class="heading"><h2>活跃游资席位</h2><small>当前周期 · 按参与股数</small></div><div id="seats"></div></section></aside></div>
<footer><strong>同花顺金融数据 API</strong>　GET /api/a-share/special-data/dragon-tiger-list　·　board_type = all / org / hot_money<br>
按 trade_date 对齐，按 range_days 分开统计。仅保留有沪深北标准代码的股票，同榜同周期按代码去重，冲突剔除。三榜样本有重叠，请分别阅读。<br>
买卖总额及榜单净额为所选股票的 buy_value、sell_value、net_value。机构与游资净额分别汇总有值的 org_net_value、hot_money_net_value。缺值显示 —，不计为零。<br>
席位采用同花顺游资分组名称，按当前周期的 hot_money_item_net_value 汇总关联明细，独立于股票排序和搜索。详情另列接口原始 buying，未按周期拆分。红色表示净买入，绿色表示净卖出。金额保留三位小数。</footer>
</main><script id="data" type="application/json">${JSON.stringify(w).replaceAll('<','\\u003c')}</script>
<script>
;(function(){'use strict'
const $=id=>document.getElementById(id), W=JSON.parse($('data').textContent)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const fmt=(x,signed=true)=>x===null?'—':(x<0?'−':signed&&x>0?'+':'')+(x&&Math.abs(x)<1e7?'<0.001':(Math.abs(x)/1e10).toFixed(3))
const tone=v=>v>0?'pos':v<0?'neg':''
const cash=x=>'<b class="'+tone(x)+'">'+esc(fmt(x))+'</b>'
const sum=xs=>xs.some(x=>x!==null)?xs.reduce((a,x)=>x===null?a:a+x,0):null
const top=xs=>xs.sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,5)
const params=new URLSearchParams(location.hash.slice(1))
let board=['all','org','hot'].indexOf(params.get('board')),period=1,dir=params.get('side')==='outflow'?-1:1,code=params.get('code'),seat=null
if(board<0)board=0
let rows,active,visible
$('day').textContent=W.date
const metricIndex=['net','org','hot'].indexOf(params.get('metric'))
$('sort').selectedIndex=metricIndex<0?board:metricIndex
if(params.has('date')&&params.get('date')!==W.date){code=null;$('hint').textContent='原榜单已更新，当前展示最新披露交易日。'}
function render(){
 rows=(period===1?W.daily:W.three)[board]
 active=W.seats.map(([name,raw,links],id)=>{
  const items=links.filter(x=>x[0]===period)
  return {name,raw,id,items,total:sum(items.map(x=>x[2]))}
 }).filter(s=>s.items.length).sort((a,b)=>b.items.length-a.items.length||Math.abs(b.total)-Math.abs(a.total))
 for(const [id,index] of [['boards',board],['periods',period===1?0:1]])[...$(id).children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)))
 const metric=(label,v,n)=>'<article><small>'+label+'</small><b>'+v+'</b><small>'+n+'</small></article>'
 $('metrics').innerHTML=metric('上榜股票',rows.length,'只 · 去重后')+['买入总额','卖出总额','榜单净额','机构净额','游资净额'].map((k,i)=>{
  const vals=rows.map(r=>r[i+2]).filter(x=>x!==null),v=sum(vals)
  return metric(k,i<2?esc(fmt(v,false)):cash(v),vals.length+' / '+rows.length+' 只披露')
 }).join('')+metric('活跃游资席位',active.length,'游资榜 · 当前周期')
 $('scope').textContent=['全部榜','机构榜','游资榜'][board]+' · '+period+' 日上榜区间　｜　买卖总额为榜单金额，各净额按已披露股票统计。搜索只筛选下表。'
 $('seats').innerHTML=active.map(s=>'<button class="seat" data-seat="'+s.id+'"><span>'+esc(s.name)+'</span><small>'+s.items.length+' 只</small>'+cash(s.total)+'</button>').join('')||'<p class="box">无席位明细</p>'
 listing()
}
function listing(){
 const j=$('sort').selectedIndex+4,q=$('search').value.toUpperCase().trim()
 $('order').textContent=dir===1?'从高到低 ↓':'从低到高 ↑'
 $('barTitle').textContent='← '+$('sort').value+' →'
 visible=rows.filter(r=>(r[0]+r[1]).toUpperCase().includes(q)).sort((a,b)=>a[j]===null?Number(b[j]!==null):b[j]===null?-1:dir*(b[j]-a[j]))
 if(!visible.some(r=>r[0]===code))code=visible[0]?.[0]
 const max=Math.max(1,...visible.map(r=>Math.abs(r[j])))
 $('rows').innerHTML=visible.map(r=>{
  const v=r[j],width=50*Math.abs(v)/max
  return '<button class="row" data-code="'+r[0]+'"><span>'+esc(r[1])+'<small>'+r[0]+'</small></span><span class="bar"><i class="'+tone(v)+'" style="width:'+width+'%;left:'+(v<0?50-width:50)+'%"></i></span>'+r.slice(4).map(cash).join('')+'</button>'
 }).join('')||'<p class="box">没有匹配记录</p>'
 $('table').scrollTop=0
 detail()
}
function detail(){
 const s=active.find(x=>x.id===seat),r=rows.find(x=>x[0]===code)
 for(const b of document.querySelectorAll('.seat'))b.classList.toggle('current',+b.dataset.seat===seat)
 for(const b of document.querySelectorAll('#rows button'))b.classList.toggle('current',!s&&b.dataset.code===code)
 let html=''
 if(s){
  const pool=(period===1?W.daily:W.three)[2]
  html='<h3 class="big">'+esc(s.name)+'</h3><div class="line">周期明细净额 '+cash(s.total)+'</div><div class="line">接口原始合计 · 未分周期 '+cash(s.raw)+'</div><p>关联股票 · 点击转到游资榜</p><div class="links">'+top(s.items.map(x=>[x[1],x[2]])).map(([id,v])=>'<button data-stock="'+id+'">'+esc(pool.find(x=>x[0]===id)[1])+' '+cash(v)+'</button>').join('')+'</div>'
 }else if(r){
  const links=active.flatMap(x=>x.items.filter(l=>l[1]===code).map(l=>[x,l[2]]))
  html='<h3 class="big">'+esc(r[1])+' <small>'+code+'</small></h3><div class="line">买入 '+esc(fmt(r[2],false))+'　卖出 '+esc(fmt(r[3],false))+'</div><div class="line">榜单 '+cash(r[4])+'　机构 '+cash(r[5])+'　游资 '+cash(r[6])+'</div><p>关联席位 · '+links.length+' 个</p><div class="links">'+top(links).map(([x,v])=>'<button data-seat="'+x.id+'">'+esc(x.name)+' '+cash(v)+'</button>').join('')+'</div>'
 }
 $('detail').innerHTML=html||'无匹配记录'
}
function reset(){code=null;seat=null;$('search').value='';render()}
for(const [i,b] of [...$('boards').children].entries())b.onclick=()=>{board=i;$('sort').selectedIndex=i;reset()}
for(const [i,b] of [...$('periods').children].entries())b.onclick=()=>{period=i?3:1;reset()}
$('order').onclick=()=>{dir*=-1;listing()}
$('sort').onchange=listing
$('search').oninput=()=>{seat=null;listing()}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.stock){board=2;code=b.dataset.stock;seat=null;$('sort').selectedIndex=2;$('search').value='';render()}
 else if(b.dataset.seat!==undefined){seat=+b.dataset.seat;detail()}
 else if(b.dataset.code){code=b.dataset.code;seat=null;detail()}
 else return
 if(innerWidth<680)$('info').scrollIntoView({block:'nearest'})
})
render()
})();</script></body></html>`
}
