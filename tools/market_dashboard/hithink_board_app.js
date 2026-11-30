import {h,ref,onMounted,onUnmounted} from 'vue'
import PreviewDetail from './hithink_preview_detail.js'
import './hithink_preview_compact.css'
import {buildHistoryMatrix,formatHistoryValue} from '../../src/features/sector-rotation-v4/model.mjs'
import {createLiveReader} from './hithink_live_reader.mjs'
import {createSnapshotReader} from './hithink_snapshot_reader.mjs'

export function createSectorBoard({snapshot=false,live=false,embedded=false}={}){return {setup(){
 const latest=ref(null),catalog=ref(null),detail=ref(null),error=ref(''),search=ref(''),page=ref(1),universe=ref('concept'),tab=ref('core'),history=ref(null),axis=ref('return1d'),selectedDate=ref(null)
 const views=[['potential','潜在轮动'],['main','主线确认'],['risk','风险升温']]
 const liveStatus=ref({mode:'loading'}),detailLoading=ref(false),constituentsLoading=ref(false)
 const request=live?createLiveReader():snapshot?createSnapshotReader():async(url)=>{const r=await fetch('/__local-reconstruction/'+url);const p=await r.json();if(!r.ok)throw Error(p.error);return p}
 const catalogUrl=()=> 'catalog?'+new URLSearchParams({universe:universe.value,page:String(page.value),pageSize:'50',q:search.value})
 const historyUrl=()=> 'history?'+new URLSearchParams({universe:universe.value,axis:axis.value,days:'15'})
 const detailUrl=row=> 'detail?'+new URLSearchParams({universe:row.universe,id:row.id,days:'60'})
 let viewVersion=0
 async function load(){const version=++viewVersion;try{
  const [c,hist]=await Promise.all([request(catalogUrl()),request(historyUrl())])
  if(version===viewVersion){catalog.value=c;history.value=hist;error.value=''}
 }catch{error.value='更新暂未完成，请稍后重试；已显示的数据仍保留。'}}
 const anchor=ref(null), pendingDetail=ref(null)
 let selectionVersion=0
 async function select(row,date=null,event){if(event)anchor.value=event.currentTarget;const version=++selectionVersion;selectedDate.value=date;detail.value=null;pendingDetail.value={id:row.id,name:row.name,history:[]};detailLoading.value=true;try{
  const updated=await request(detailUrl(row));if(version===selectionVersion)detail.value=updated
 }catch{error.value='板块详情暂时无法更新，请稍后重试。'}finally{if(version===selectionVersion)detailLoading.value=false}}
 async function loadConstituents(date){
  if(!live||!detail.value)return
  const opened=detail.value,selection=selectionVersion;constituentsLoading.value=true
  try{
   const result=await request.constituents(opened.id,date)
   if(selection===selectionVersion&&detail.value===opened&&result.generation===opened.batchId){detail.value={...opened,constituentsByDate:{...opened.constituentsByDate,[date]:result.data}};error.value=''}
 }catch{error.value='完整成分股暂时无法读取，请稍后重试。'}finally{if(selection===selectionVersion)constituentsLoading.value=false}
 }
 const button=(label,fn,props={})=>h('button',{type:'button',class:'market-button',onClick:fn,...props},label)
 const percent=r=>formatHistoryValue(r.metrics?.return1d??null,'return1d')
 const tone=v=>Number.isFinite(v)?v>0?'preview-gain':v<0?'preview-loss':'':''
 function table(rows,label){return h('div',{class:'preview-table-scroll',tabindex:0,'aria-label':label},[
  h('table',{class:'preview-table'},[h('thead',h('tr',['板块','涨幅','强度','机会','风险'].map(t=>h('th',{scope:'col'},t)))),h('tbody',rows.map(r=>h('tr',{key:r.id},[
   h('th',{scope:'row'},h('button',{type:'button',class:'preview-name',onClick:event=>select(r,null,event),title:r.id+' · 完整度'+r.completeness+'%'},r.name)),
   h('td',{class:tone(r.metrics?.return1d)},percent(r)),...['strength','opportunity','risk'].map(a=>h('td',r[a]??'—'))
  ])))])])}
 let timer
 const refreshing=ref(false)
 async function refresh(){if(refreshing.value)return;refreshing.value=true
 const version=++viewVersion,selection=selectionVersion,opened=detail.value
 const urls=['latest',catalogUrl(),historyUrl()]
 if(opened)urls.push(detailUrl(opened))
 try{
  if(live){try{await request.refresh(urls)}finally{liveStatus.value=request.getStatus()}}
  const values=await Promise.all(urls.map(request))
  if(version!==viewVersion)return
  latest.value=values[0];catalog.value=values[1];history.value=values[2];error.value=''
  if(opened&&selection===selectionVersion&&detail.value?.id===opened.id&&opened.batchId!==values[0].batchId)detail.value=values[3]
 }catch{error.value='更新暂未完成，请稍后重试；已显示的数据仍保留。'}finally{refreshing.value=false}}
 onMounted(()=>{refresh();if(live||!snapshot)timer=setInterval(refresh,30000);window.addEventListener('focus',refresh)})
 onUnmounted(()=>{clearInterval(timer);window.removeEventListener('focus',refresh)})
 return()=>h(embedded?'section':'main',{class:'market-dashboard fv-card sector-rotation preview-compact'},[
  h('header',{class:'module-header'},[
   h(embedded?'h2':'h1','板块研究'),
   h('div',{class:'module-header__actions'},[h('time',{datetime:latest.value?.observedAt,title:'最近有效数据采集时间'},latest.value?new Date(latest.value.observedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})+' 北京':'数据时间待更新'),button(refreshing.value?'刷新中…':'刷新',refresh,{disabled:refreshing.value,'aria-label':'刷新板块研究'})])
  ]),
  h('nav',{class:'preview-links','aria-label':'页面快速导航'},[embedded?h('a',{href:'/sectors/research'},'独立板块页 ↗'):snapshot?h('a',{href:'/'},'← 首页'):null,h('a',{href:'#preview-overview'},'行业三榜'),h('a',{href:'#preview-concepts'},'概念观察'),h('a',{href:'#reconstruction-history'},'历史轮动'),h('a',{href:'#preview-catalog'},'全部目录')]),
  live&&liveStatus.value.mode==='fallback'?h('p',{class:'market-notice',role:'status'},'实时数据暂不可用，当前为上次归档快照。'):live&&liveStatus.value.publishHealth?.state==='failed'?h('p',{class:'market-notice',role:'status'},'最近一次更新未完成，保留上次成功数据。'):null,
  error.value?h('p',{class:'market-notice',role:'status'},error.value):null,
  h('section',{id:'preview-overview'},[h('h2','行业三榜'),h('div',{class:'preview-leaderboards'},views.map(([key,label])=>h('section',{class:'preview-panel'},[
   h('h3',label+' · '+(latest.value?.industry[key].length??0)+'项'),
   latest.value?.industry[key].length?table(latest.value.industry[key],label):h('p',{class:'preview-empty'},'暂无符合条件行业')
  ])))]),
  h('details',{id:'preview-concepts',class:'preview-fold'},[
   h('summary','概念观察 · 核心 '+(latest.value?.concept.core.length??0)+' / 动态 '+(latest.value?.concept.dynamic.length??0)+' · 点击展开'),
   h('div',{class:'sector-rotation__tabs'},[button('核心25',()=>tab.value='core',{'aria-pressed':tab.value==='core'}),button('动态10',()=>tab.value='dynamic',{'aria-pressed':tab.value==='dynamic'})]),
   table(latest.value?.concept[tab.value]??[],'概念观察')
  ]),
  h('section',{id:'reconstruction-history'},[
   h('div',{class:'preview-section-heading'},[h('h2','历史轮动')]),
   h('div',{class:'preview-history-controls'},[
    h('label',['分类 ',h('select',{value:universe.value,onChange:e=>{universe.value=e.target.value;page.value=1;load()}},[h('option',{value:'concept'},'概念'),h('option',{value:'industry'},'行业')])]),
    h('div',{class:'sector-rotation__tabs sector-rotation__history-tabs',role:'group','aria-label':'轮动排序维度'},[['return1d','涨幅'],['strength','强度'],['opportunity','机会'],['risk','风险']].map(([key,label])=>button(label,()=>{axis.value=key;load()},{'aria-pressed':(history.value?.axis??axis.value)===key})))
   ]),
   history.value?h('div',{class:'sector-rotation__matrix-scroll',tabindex:0,'aria-label':'15个交易日轮动矩阵'},[h('table',{class:'sector-rotation__matrix','data-history-columns':history.value.dates.length},[
    h('thead',h('tr',[h('th',{scope:'col'},'排名'),...history.value.dates.map(d=>h('th',{scope:'col','data-history-date':d},d+(d===history.value.liveDate?' · 盘中':'')))])),
    h('tbody',buildHistoryMatrix(history.value).map(rank=>h('tr',[h('th',{scope:'row'},rank.rank),...rank.cells.map(cell=>h('td',cell?h('button',{type:'button','aria-label':cell.name+' '+cell.marketDate+' 第'+rank.rank+'名，打开详情',onClick:event=>select({...cell,universe:universe.value},cell.marketDate,event)},[h('span',cell.name),h('strong',{class:history.value.axis==='return1d'?tone(cell.score):''},formatHistoryValue(cell.score,history.value.axis))]):'—'))])))
   ])]):h('p',{class:'preview-empty'},'历史加载中…')
  ]),
  h('details',{id:'preview-catalog',class:'preview-fold'},[
   h('summary','全部行业与概念 · 480项 · 搜索、分页与详细评分'),
   h('form',{onSubmit:e=>{e.preventDefault();page.value=1;load()},class:'preview-catalog-controls'},[
    h('label',['分类 ',h('select',{value:universe.value,onChange:e=>{universe.value=e.target.value;page.value=1;load()}},[h('option',{value:'concept'},'概念'),h('option',{value:'industry'},'行业')])]),
    h('label',['名称或代码 ',h('input',{type:'search',placeholder:'搜索完整目录',value:search.value,onInput:e=>search.value=e.target.value})]),h('button',{type:'submit',class:'market-button'},'搜索')
   ]),
   h('p',{class:'preview-meta'},'共 '+(catalog.value?.total??0)+'项 · 第'+page.value+'页 / 每页50项'),
   table(catalog.value?.sectors??[],'完整目录'),
   h('nav',{class:'sector-rotation__tabs','aria-label':'板块分页'},[button('上一页',()=>{page.value--;load()},{disabled:page.value<=1}),button('下一页',()=>{page.value++;load()},{disabled:page.value*50>=(catalog.value?.total??0)})])
  ]),
  (detail.value||pendingDetail.value)?h(PreviewDetail,{detail:detail.value||pendingDetail.value,loading:detailLoading.value,anchor:anchor.value,selectedDate:selectedDate.value,constituentsLoading:constituentsLoading.value,onLoadConstituents:loadConstituents,onClose:()=>{selectionVersion++;detail.value=null;pendingDetail.value=null;detailLoading.value=false;constituentsLoading.value=false;anchor.value?.focus()},onSelectDate:date=>selectedDate.value=date}):null
 ])
}}}
