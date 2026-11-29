# 四策略环境观察 v1

仅新增独立卡片到市场观测指标右上方；原四卡、量能图、评分与严格v1契约不变。使用 /api/strategy-environment 独立快照，刷新只读。

## 数据与契约
schemaVersion = strategy-environment-v1；ruleVersion = research-v1。marketDate(YYYY-MM-DD), observedAt(ISO UTC生成), cutoffAt(T 15:00+08:00), expectedMarketDate, status(ready/partial/stale), state(偏强/修复/震荡/偏弱/系统性下跌/证据不足), summary(字符串)。
coverage={expected,valid,excluded,ratio,poolDate,poolMode}。poolMode说明当前目录重建而非严格PIT。
index={code:"000985",close,ma20,ma60,return5d,ma20Change5d}，return为百分数。
breadth={above,total,percent,previousAbove,previousPercent,changePp}，相同26日完整样本。
breakout={held,total,percent,recent:[{date,held,total,percent}]}。昨日超过前20日最高收盘，今日仍超过该原线；至少30个突破样本方可用于规则。
volume={medianRatio,sample}，单股当日成交额/前20日中位数，再横截面中位数，无方向。
industries={classification,asOf,matched,total,coverage,leaders:[{name,sample,breadthPercent,breadthChangePp,return5d,relativeReturn5d}],strongCount,eligibleCount,notes}；证监会历史分类，截至T已更新，等权同样本个股5日收益并对000985复合相对，至少20只/行业；参与覆盖不足80%禁用行业触发。
strategies=[{id,name,matched,conditions:[{label,passed:boolean|null,detail}]}]，固定四项trend_expansion/double_yang_resilience/defensive_vol/range_reentry。conflicts:string[], limitations:string[], sources:[{name,url,asOf}], auxiliary:[{label,value:string|null,asOf:string|null,status:available/missing,reason}]。
所有缺失数字null；无NaN/Infinity；有效样本至少1000且覆盖>=80%。来源私有绝对路径不得进公共快照。

## 固定研究阈值（未证实收益预测能力）
系统性下跌：指数在MA20和MA60下，5日<=-5%，宽度<15%且5日变化<=0；阻止全部优先匹配。
趋势：指数>MA20>MA60，宽度>=50%且变化>=0，留存>=60%且分母>=30，量能>=1。
双阳：非系统性下跌，行业有效覆盖>=80%，至少3行业相对收益>=2%、宽度>=50%且变化>0。
低波：非系统性下跌，指数<MA60，至少3行业相对收益>=2%且宽度>=30%。这只说明抗跌分化，非直接选股。
区间修复：非系统性下跌，指数距MA20<=3%，MA20五日变化绝对值<=2%，宽度变化>=3pp且留存>=50%/分母>=30。
并存全部展示，无匹配则可观察/暂无优先。证据不足不自动归为弱势。state按系统性/不足/指数>MA20>MA60且宽度>=50强/宽度变化>=3修复/指数<MA20和MA60弱/其余震荡。

## 日常刷新与时间
官方交易日历确定已收盘T（15:00之前前交易日），真实库最新日期落后则stale并禁止策略匹配。只读官方CLI访问共享库，禁止迁移、写入。冻结池以screener CURRENT所指release中PREVIEW与meta股票目录交集构建；失败保留旧快照与原时间。
中证官网历史指数；Baostock历史证监会分类缓存完整性校验及updateDate<=T。辅助美元/汇率/利率/波动只采用可证明T收盘前发布且未过期数据；无此数据明确缺项，不用当前新闻倒灌过去。国内政策同理，不按新闻数量推断。
独立日频服务，收盘后补采/发布重试；旧快照没有新卡时独立显示未发布，原模块继续工作。小屏结果卡在标题后独立显示；宽屏右侧，不挤压原图。

## 验收
精确复现2026-10-30冻结池5525/714/1108，82/131与1.09；11-27复核5544/1025/430，66/83与1.2416135，指数4951.92。连续交易日、缺因子、无交易/停牌排除、原突破线、同池5日、行业小样本/过期、缺项和系统性门禁都测。两端实际入口分别检查卡片/刷新/移动端/旧功能与快照相等；新部署保留492份旧板块静态档案。
