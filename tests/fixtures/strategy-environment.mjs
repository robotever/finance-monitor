export function fixture(){return {
 schemaVersion:'strategy-environment-v1',ruleVersion:'research-v1',marketDate:'2026-11-27',expectedMarketDate:'2026-11-27',observedAt:'2026-11-29T09:00:00Z',cutoffAt:'2026-11-27T15:00:00+08:00',status:'ready',state:'修复',summary:'宽度回升，观察分化。',
 coverage:{expected:5576,valid:5544,excluded:32,ratio:5544/5576,poolDate:'2026-11-27',poolMode:'当前目录重建，非严格PIT'},
 index:{code:'000985',close:4951.92,ma20:4977.03,ma60:5392.0973,return5d:1,ma20Change5d:0.5},
 breadth:{above:1025,total:5544,percent:1025/5544*100,previousAbove:430,previousPercent:430/5544*100,changePp:595/5544*100},
 breakout:{held:66,total:83,percent:66/83*100,recent:[{date:'2026-11-26',held:50,total:66,percent:50/66*100}]},volume:{medianRatio:1.2416135,sample:5544},
 industries:{classification:'证监会行业',asOf:'2026-11-23',matched:5500,total:5544,coverage:5500/5544,leaders:[{name:'制造业',sample:200,breadthPercent:50,breadthChangePp:3,return5d:4,relativeReturn5d:2.97}],strongCount:1,eligibleCount:20,notes:['等权收益']},
 strategies:['trend_expansion','double_yang_resilience','defensive_vol','range_reentry'].map((id,i)=>({id,name:['趋势放量突破','双阳不破','低波防守','区间回调修复'][i],matched:i===3,conditions:[{label:'研究条件',passed:i===3,detail:'固定阈值观察'}]})),conflicts:[],limitations:['研究阈值未经收益验证'],sources:[{name:'中证指数',url:'https://www.csindex.com.cn/',asOf:'2026-11-27'}],auxiliary:[{label:'政策',value:null,asOf:null,status:'missing',reason:'缺可靠时间证据'}]
}}
