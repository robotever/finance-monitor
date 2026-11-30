# 沪深300 ETF资金观察

## 范围与展示

首页市场观测指标内设「ETF资金观察」，在宽屏第二列展示份额、净申赎与比例历史图。本地与线上共用组件、契约和计算方法；不改变原雷达三轴评分。图表不依赖TradingView外部资源，支持1月／3月／6月／1年／全部、缩放、平移、悬停／键盘读数及放大。

固定四只核心ETF：510300.SH华泰柏瑞、510310.SH易方达、510330.SH华夏、159919.SZ嘉实。**不是全部沪深300 ETF，也不是国家队持仓。** 不加入联接基金，避免重复计算底层ETF；不同ETF份额不直接相加当作金额。

## 数据来源和日期

| 数据 | 来源 | 口径 |
|---|---|---|
| 沪市三只ETF日份额 | 上交所官方ETF规模查询 | STAT_DATE，TOT_VOL万份，乘10000转份 |
| 嘉实159919日份额 | 深交所官方历史基金规模 | size_date，current_size万份；原日期不平移 |
| 四只ETF单位净值 | 同花顺fund.nav，nav-type unit | nav_date转换上海日期；不使用复权净值、成交价或季报规模 |
| 沪深300流通市值 | 妙想／东方财富指数聚合 | 000300.SH，SHRMARKETVALUEM，DAY，Period=1，rawTable元 |
| 沪深300交易日／基准日收盘 | 腾讯公开指数日线 | 用于对齐交易日和净值异常过滤，不用于推算历史流通市值 |

上交所声明数据为当日清算后统计。深交所声明T日晚间的T日数值仅供参考，以T+1早间更新的T日数据为准；不能把其它栏目盘前展示日期直接套用到历史size_date。本模块排除当日数据，次日9点起核验，展示实际统计日，不把采集时间当行情时间。

分母采用供应商“指数流通市值”聚合，不与自由流通市值、指数调整市值或总市值混用；未逐股独立复算A/H股范围。2026-11-20的MX值与Wind只读交叉结果相差约0.00448%，保持MX单一来源，不混接两者历史。

妙想可能将日频参数返回为简写 `Period=1` 或完整格式 `StartDate={0},EndDate={1},Period=1,NewOldType=0`。采集器接受两种已核验格式，继续检查指数代码、字段标识、名称、频率和单位。见[11 月 27 日补采验收](verification/2026-11-30-etf-settlement-recovery.md)。

## 计算

- 单只规模：同一交易日份额 × 单位净值（人民币净资产）。
- 比例：四只规模合计 ÷ 同日沪深300流通市值 × 100%。它是核心ETF净资产相对流通盘的量级，不是精确穿透股票持有比例。
- 1／5／20日份额增减：相对于前1／5／20个实际交易日的总份额差，不用自然日、不缩短缺失窗口。
- 日净申赎估算：（本日份额 − 前日份额 × 已知折算倍数）× 本日单位净值。5／20日为逐日金额之和，不是规模差。
- 当前没有接通完整权威折算事件表。缺少前日净值／基准，或经已知折算调整后的净值日收益相对沪深300日收益偏离超过0.5个百分点时，暂停该日金额估算。该保护不是完整企业行动校正；微小折算、分红和跟踪差异仍可能影响估算。份额和比例仍保留原始同日计算。
- 任一必要值缺失留空，不补零、不前向填充、不用指数点位乘固定系数代替市值。图表缺口不跨接。最新四只份额、净值、分母及基准不齐时不提升新批次，保留上一完整批次并重试。

## 更新与运维

- 独立采集器：`tools/market_dashboard/etf_observation_job.py`。
- 本机状态：Financial Knowledge Repository下`state/etf-observation/`，原始／公开源缓存不入Git；发布只含白名单标准化观察。
- 服务：`com.robot-ever.finance-monitor.etf-observation`，独立于原板块与雷达任务。macOS每30分钟唤醒，上海9–23点检查；同日完整数据复用，失败至少隔1小时重试，`--force`可重查。最近日期重新核验修订，长时间中断从旧批次最后日期恢复；四只净值重查一年。
- 安装：`python3 ops/macos/install-etf-observation-service.py --enable`，默认指向Financial Knowledge Repository/finance-monitor稳定源码。
- 首次回填：设置正式`MARKET_DASHBOARD_PROJECT_ROOT`后运行`ops/macos/run-market-dashboard.sh --etf-observation --force --backfill --no-publish`。
- 发布：同一入口加`--publish-only --force`；目的地固定允许的Pages正式／预览域名及`/api/market-radar/etf`。复用既有发布凭据，不提供给浏览器。
- 存储：独立D1表`etf_observation_latest`，迁移0008；身份／口径／日期校验、认证、过期写拒绝和SQL条件更新。原板块generation和评分表不修改。
- 本地接口读取同一生产者文件；云端读取已发布副本。刷新按钮读取最近成功批次，不触发大范围重采集。离线保留原日期并提示缓存。
- Mac需开机、联网且在检查时段唤醒。已加载任务和手动成功不证明未来交易日一定执行成功；需要根据日志和真实数据时间核验。

## 官方参考

- 上交所：https://www.sse.com.cn/market/funddata/volumn/etfvolumn/
- 深交所：https://www.szse.cn/market/fund/volume/etf/index.html
- 定义与验证记录：[双端验收](verification/2026-11-22-csi300-etf-observation.md)。
