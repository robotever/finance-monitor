# 项目结构

## 2026-12-13 龙虎榜机构与游资观察

tools/market_dashboard/dragon_watch.py 负责股票及席位投影，src/features/market-observation/watch-model.mjs 和 watch-page.mjs 负责校验、摘要与单文件生成。src/components/DragonWatch.vue 为首页卡片。当前目录的离线快照由 Git 忽略。

## 2026-12-13 龙虎榜资金流向拓扑台

public/dragon.html 是拓扑及离线导出页面。tools/market_dashboard/dragon_flow.py 负责交易日、三榜更新和守恒校验。私有原始记录仅存放于项目外的 state/market-observation/dragon-private。

## 量能结构扩展

- `MarketTurnover.vue`与`turnover-chart.mjs`：五行双列及一年图；`turnover.mjs`：严格子契约。
- `market_turnover_data.py`：市场级原生日合计、同时间分钟校验、独立私有缓存；复用现有采集任务，不新增数据库表或服务。
- 详见[量能方法](market-turnover.md)。

## 2026-11-26 市场观测指标

- `src/components/MarketObservation.vue` 与 `src/features/market-observation/`：双端共用四卡、详情和严格契约。
- `tools/market_dashboard/market_observation_{data,history,service}.py`：REST采集、官方CLI只读历史面板、独立调度发布。
- `functions/api/market-observation.js`、`functions/_lib/market-observation.js` 与 `migrations/0009_market_observation.sql`：独立D1读写。
- `ops/macos/install-market-observation-service.py`：稳定目录独立任务；私有状态在项目根 `state/market-observation`。
- 方法与边界见 [市场观测指标](market-observation.md)。

## 2026-11-22 雷达恢复新增入口

- `tools/market_dashboard/radar_inputs.py`：日线资金/广度采集、成员全量核验、单位归一、缓存与恢复。
- `tools/market_dashboard/radar_input_service.py`：隔离锁、日线时间窗和鉴权发布；配置/密钥复用既有运行包装器。
- `ops/macos/install-radar-input-service.py`：独立LaunchAgent安装，稳定checkout运行。
- `functions/api/market-radar/inputs.js`、`functions/_lib/radar-inputs.js`：独立输入存读与验证。
- `migrations/0006_radar_input_batches.sql`：独立D1表，不变更板块数据。
- `src/features/market-radar/model.mjs`、`RadarScoreCard.vue`：保留原价格因子，接回真实资金及广度。
- 运行根目录为`/Users/robot_ever/Codex/Financial Knowledge Repository/state/market-radar-inputs`，原始请求缓存不提交仓库。


## 风格历史回填入口

- `tools/market_dashboard/radar_fund_history.py`：公开日资金历史严格解析和私有成功缓存。
- `tools/market_dashboard/radar_style_backfill.py`：同篮子历史资金/真实成交额/广度重建，只合入更早验证点。
- `tools/market_dashboard/radar_history_job.py`：冻结成员、只读本地panel、恢复下载、报告和带备份的并发安全提交。
- `functions/api/market-radar/fund-history.js`：固定源、已有发布鉴权保护的历史传输，凭据不转给数据源。

## 工作目录

- 当前实现工作树入口（兼容别名）：`/Users/robot_ever/.codex/worktrees/market-research-homepage/finance-monitor`。
- 稳定 checkout：`/Users/robot_ever/Codex/Financial Knowledge Repository/finance-monitor`。

Codex 当前聊天的受管实体目录仍为 `.codex/worktrees/market-research-homepage/newsmonitor`，因为当前授权写入根目录不支持符号链接；新名称入口指向该实体，不修改Codex全局安全设置。稳定项目目录已实际改为 `finance-monitor`，其旧名称仅为兼容链接。

两者共享项目历史，但提交实现不代表稳定 checkout 或服务已更新。私有 SQLite 位于运行根目录的 `data/market-dashboard/sector-history.sqlite3`，运行数据不提交 Git；供应商管理的股票 DuckDB 留在共享数据目录，通过官方 CLI 只读访问。

## 顶层目录

```text
finance-monitor/
├── src/                       # Vue 前端
├── functions/                 # Cloudflare Pages Functions
├── tools/market_dashboard/    # Python 采集、评分、影子运行与诊断
├── config/                    # 版本化市场配置和概念宇宙
├── migrations/                # Cloudflare D1 数据库迁移
├── ops/macos/                 # LaunchAgent 与运行包装器
├── tests/                     # Node 前端／Functions／模型测试
├── docs/                      # 当前文档、历史设计、计划和验证记录
├── public/                    # 静态资源与 Pages redirects
├── package.json               # 前端命令与依赖
├── wrangler.toml              # Cloudflare Pages / D1 绑定
└── README.md                  # 项目入口
```

运行产生的 `state/`、`logs/`、供应商原始响应和密钥不属于仓库内容。

## `src/`：浏览器应用

| 路径 | 职责 |
|---|---|
| `views/HomeView.vue` | 首页布局和主要模块组合 |
| `components/MarketResearchDashboard.vue` | 市场研究首页容器、刷新和 v2/v3 边界 |
| `components/SectorRotationBoard.vue` | 板块轮动列表、矩阵和视图切换 |
| `components/SectorRotationDetail.vue` | 板块详情与指标解释 |
| `components/ConceptRadar.vue` | 核心概念与动态热点 |
| `components/DebtRiskDashboard.vue` | 全球债务风险模块 |
| `components/News*.vue` | 新闻卡片、快讯和滚动展示 |
| `features/market-dashboard/` | 市场 API、类型、模型和验收适配器 |
| `features/sector-rotation-v4/` | Hithink v4 独立 API、版本模型和类型，默认关闭 |
| `components/sector-rotation/HithinkSectorBoard.vue` | Hithink 三榜、核心／动态概念展示 |
| `views/HithinkSectorExplorerView.vue` | `/sectors/hithink` 全量搜索、筛选和分页 |
| `features/debt-monitor/` | 债务监测 API、类型和模型 |
| `api/` | 新闻源清单、策略和抓取器 |
| `stores/news.ts` | 新闻状态、刷新和主题状态 |

## `functions/`：Cloudflare 边缘层

```text
functions/
├── api/market-dashboard/      # v2/v3 主快照发布、最新值、历史
├── api/sector-rotation/       # v3 板块列表、历史和详情
├── api/sector-rotation/v4/    # manifest/chunk/activate 与 latest/catalog/history/detail
├── _lib/sector-rotation-v4.js # v4 发布校验与公共行契约
├── _lib/sector-rotation-v4-read.js # v4 active-only 查询与投影
├── _lib/market-dashboard.js   # 服务端 schema、校验和公共投影
└── [[catchall]].js            # 其他 Pages 请求处理
```

修改生产 payload 时，必须同时检查 `_lib/market-dashboard.js`、Python 生产者、前端模型和 Functions 测试。

## `tools/market_dashboard/`：本地生产者

| 文件 | 职责 |
|---|---|
| `local_home_server.mjs` / `hithink_preview_server.mjs` | 完整本地首页与旧启动入口兼容，回环只读API、板块快照与成分股 |
| `local_home_http.mjs` | 固定公开源直连、限时限量、原始响应缓存及原时间恢复 |
| `local_home_news.mjs` | 财经快讯聚合、两小时筛选和过期快讯归档 |
| `local_research_data.mjs` | 复用正式雷达／风险方法，读取本机资金广度和持久化原始序列 |
| `local_market_quotes.mjs` | 八项全球报价与历史序列、来源标识和断网缓存 |
| `job.py` | 任务入口、调度、锁、采集编排、发布与状态提交 |
| `sources.py` | Wind、妙想、FRED 调用与源数据验证 |
| `scoring.py` | v2 通用评分原语和加权模型 |
| `concepts.py` | 概念宇宙、派生指标和动态席位选择 |
| `rotation.py` | v3 板块强度／机会／风险模型 |
| `rotation_store.py` | 派生价格和正式收盘历史 |
| `rotation_operations.py` | 影子运行健康、账本和发布门禁 |
| `rotation_probe.py` | 只读 Wind 能力、覆盖和成本探针 |
| `rotation_diagnostics.py` | 离线历史诊断 |
| `rotation_evaluation.py` | 强度／机会／风险的只读PIT评价、基准比较和Markdown报告 |
| `hithink_history.py` | 同花顺本地日线的分页只读适配、严格校验和覆盖审计 |
| `hithink_cli.py` | 严格官方 CLI 适配、标准化数据类与上海时间 |
| `hithink_store.py` / `sqlite/0001_hithink_sector_history.sql` | 私有九表特征库、版本、事务与共享写锁 |
| `hithink_probe.py` | 有界能力探针、操作预算及独立授权状态 |
| `hithink_universe.py` | 90 行业 / 390 概念 / 25 核心及目录变更门禁 |
| `hithink_backfill.py` | 可恢复指数／广度回填与覆盖记录 |
| `hithink_breadth.py` | 成份快照、前复权面板及覆盖／近似披露 |
| `rotation_v4.py` | v4 特征、三轴评分（当前sector-score-v0.4）、排名与向前回放 |
| `opportunity_migration.py` | 机会v0.3→v0.4离线历史候选、校验、备份和锁保护切换 |
| `hithink_job.py` | 私有 15 分钟周期、优先调度、公共投影及分块助手 |
| `sector_mapping.py` | Wind／同花顺当前成份解析、重合度门禁和聚合证据采集 |
| `fixtures/` | 只用于测试的受控合成／截断样本 |
| `tests/` | Python 单元、集成和运维测试 |

## `config/`：版本化配置

- `hithink-sector-dashboard.json`：独立 v4 五版本、权重、操作探针边界和默认关闭发布；授权未知。
- `hithink-core-concepts.json`：25 个精确代码核心概念、原研究意图和范围代理披露。
- `market-dashboard.json`：评分权重、阈值、刷新窗口、来源与发布策略。
- `market-concepts.json`：75 个概念的固定宇宙、25 个核心概念和相关版本。
- `sector-overlap-candidates.json`：32 个机械同名 Wind／同花顺概念代码对。
- `sector-price-history-candidates.json`：同日成份重合度聚合证据和价格历史候选状态；不进入生产评分。
- `sector-price-history-qualifications.json`：当前成份候选的日线一致性二次门禁；当前最终通过数为 0。

配置不是普通参数文件：修改权重、阈值、身份集合或调度会改变研究含义，必须带测试、变更记录和必要的版本升级。

## `docs/`：文档层次

| 路径 | 定位 |
|---|---|
| `ARCHITECTURE.md` | 当前架构的权威说明 |
| `PROJECT_STRUCTURE.md` | 当前目录和入口说明 |
| `DATA_SOURCES.md` | 当前来源策略和切换边界 |
| `DEVELOPMENT.md` | 当前开发流程 |
| `STATUS.md` | 带日期的当前状态 |
| `market-dashboard-operations.md` | 运行和故障处理手册 |
| `verification/` | 某次验证的证据记录 |
| `superpowers/specs/` | 历史功能设计 |
| `superpowers/plans/` | 历史实施计划 |

“当前文档”应随实现更新；设计、计划和验证记录应保留历史语境，不回写成当前说明。

## 常见修改入口

| 需求 | 首先检查 | 同步检查 |
|---|---|---|
| 增删新闻源 | `src/api/news-policy.mjs`、`src/api/sources.ts` | 新闻测试、README |
| 修改市场评分 | `config/market-dashboard.json`、`tools/market_dashboard/scoring.py` | Python 测试、契约版本、CHANGELOG |
| 修改板块评分 | `tools/market_dashboard/rotation.py`、`config/market-dashboard.json` | store、Functions、前端模型、完整测试 |
| 调整行业／概念集合 | `tools/market_dashboard/sources.py`、`config/market-concepts.json` | 宇宙版本、Functions 常量、迁移与测试 |
| 增加 API 字段 | Python payload、Functions `_lib` | D1、前端类型／模型、API 测试 |
| 修改调度 | `config/market-dashboard.json`、`tools/market_dashboard/job.py`、`ops/macos/` | 运维测试、运行手册、成本估算 |
| 修改生产部署 | `wrangler.toml`、Functions、migrations | Cloudflare 绑定、回滚和验收记录 |
| 修改验收页面 | `acceptance*.mjs`、Dashboard | acceptance 测试、`noindex` 和隔离检查 |
| 修改离线历史数据 | `tools/market_dashboard/hithink_history.py`、`docs/DATA_SOURCES.md` | 复权口径、身份映射、适配器测试和授权边界 |
| 修改跨源板块映射 | `config/sector-overlap-candidates.json`、`tools/market_dashboard/sector_mapping.py` | 同日成份证据、门槛版本、差异样本和生产隔离 |

## Hithink v4 迁移入口

D1 迁移 `migrations/0003_hithink_sector_rotation_v4.sql` 是本地已实现但未远端执行的附加迁移。Node 验证入口为 `tests/sector-rotation-v4-{publish,read,ui}.test.mjs`；Python 对应 `tests/test_hithink_*.py` 和 `test_rotation_v4.py`。当前状态以 [STATUS](STATUS.md) 和 [v4 验证记录](verification/2026-11-17-hithink-sector-v4.md) 为准；旧设计文件不证明已完成生产切换。

本地首页临时数据位于 `data/local-home/`（不入Git），桌面启动方式见 [本地使用说明](local-board-access.md)。

## 沪深300 ETF资金观察

- `src/features/etf-observation/model.mjs`：固定四只、严格数据契约、交易日／同日净值／流通市值计算与异常过滤。
- `src/components/EtfCapitalObservation.vue`：市场观测指标中的 ETF 资金卡与交互比例图。
- `tools/market_dashboard/etf_observation_job.py`：沪深交易所、同花顺净值、妙想流通市值的独立日频采集和发布。
- `functions/api/market-radar/etf.js`、`functions/_lib/etf-observation.js`、`migrations/0008_etf_observation.sql`：隔离存储及认证读写。
- `ops/macos/install-etf-observation-service.py`：独立自动更新服务。来源、方法与运行边界见 [观察卡文档](csi300-etf-observation.md)。
