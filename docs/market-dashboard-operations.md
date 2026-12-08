# 市场研究面板运行手册

## 2026-11-18 当前同花顺线上链路

本节为现行板块链路；下方早期 Wind/v2/v3 内容保留作历史说明。线上入口为 https://newsmonitor.pages.dev/sectors/research 。Mac 承担同花顺采集、评分和导出；Cloudflare 承担持久化及网页读取。Mac 停止或休眠时不能产生新数据。

- `com.robot-ever.finance-monitor.market-dashboard.hithink-live`：每300秒唤醒，`--hithink-live --collect-only`，内部仍按交易时段15分钟桶采集。
- `com.robot-ever.finance-monitor.market-dashboard.hithink-publisher`：每60秒检查，`--hithink-live --publish-only`，新批次导出、断点上传；未变化则跳过。与采集使用独立锁。
- 运行源码目前在 `/Users/robot_ever/.codex/worktrees/market-research-homepage/finance-monitor`，同花顺运行数据在该目录 `data/market-dashboard`；父项目负责 `.env`、LaunchAgent日志和股票DuckDB。不要误按下文早期v2路径定位当前板块状态。
- 配置 `config/sector-live-operation.json` 指定 `daily-v1` 及已激活的完整历史基底。日增量发布号由源代号派生；不得混用或改写已发布清单。
- 每轮上传当天成分股，云端合并最近15个日期；保留最近4个批次、最近15个日期归档、这些读者需要的前序日期依赖及历史基底。依赖存储不代表额外承诺可访问的归档日期。
- 上传最多两路并行，每批最多6片且解压内容预算64KiB（较大单文档独立上传），避免Cloudflare CPU限额；失败保留最后成功数据。
- 采集状态看 `hithink-live/collector-service-health.json`，发布看 `hithink-live/live-service-health.json` 与 `live-publication-checkpoint.json`。日志分别在父项目 `logs/market-dashboard-hithink-live`、`logs/market-dashboard-hithink-publisher`。

现场验证：2026-11-18正式收盘观察时间15:24:00，北京时间15:41:21发布成功；491文档、241请求、约5.15MB请求内容、约280秒上传。网页和详情已验证；这是本轮实际结果，不能当作后续交易日持续运行的证明。15分钟是采集间隔，页面还包含采集、计算及上传耗时。

状态：**v0.1 / 真实数据观察期**。本文最后核验于 2026-11-15。v2 继续作为稳定回退；v3 板块轮动已完成 D1 迁移和观察版页面部署，但首个自然交易时段的真实 v3 快照仍待 2026-11-16 自动任务产生。评分尚未完成历史有效性验证，不构成交易信号。

## 数据职责与解释边界

| 来源 | 当前职责 | 已验证限制 |
| --- | --- | --- |
| Wind | `881001.WI` 广度、固定 6 风格与 35 二级行业；三次批量采集 | day 0 行数 1 / 6 / 35。默认行业用 `index_data.get_index_price_indicators`；旧 analytics 路径仅显式 opt-in。身份、时间、单位必须匹配，不推测缺少的 `%` |
| FRED | 美债、信用、日欧主权、VIX、美元及美股日/月频历史 | day 0 `THREEFYTP10`、意大利主权、美元部分过期；不当作盘中实时 |
| 妙想 MX | 黄金、原油、离岸人民币的配置来源 | day 0 对应角色缺少可用指标，保持缺失；不是行业主源 |
| 新闻/RSS | 现有 11 个新闻源与解释背景 | 每 5 分钟刷新；当前不进入核心评分，失败源独立显示 |

`sourceMode` 表示每组/角色选择的供应商，即使某角色不可用也保留来源；不意味着每个字段均成功。当前没有自动供应商切换，也不把 AkShare/东方财富公开接口作为关键评分的唯一来源。

首个真实快照：2026-11-13 **18:01:47 北京时间**（`10:01:47.822199Z`），`session=close`，43 个对象，整体完整度 **40%**，各对象 30–68%。这是在有效、未过期、单位兼容的输入权重上计算的覆盖比例，再考虑历史不足的 0.85 折扣；整体为 43 对象完整度的四舍五入平均。它不是准确率、置信概率或推荐仓位。缺失不补零，低于 70 显示“证据不足”，低于 50 不输出阶段；发布阈值默认仅要求大于零，可配置 `publication.minimumCompleteness`，不得靠删去缺失项提高分母覆盖。

版本为 `market-dashboard-v1` / `market-score-v0.1`。权重、阈值、单位和来源语义改变必须评估评分版本，不能把不同版本历史直接拼成变化。冷启动历史不足 20 个观测时走版本化固定阈值（仅已配置的指标有此路径）并折扣；无可用阈值则缺失。最多使用 60 个滚动观测，不代表 60 个交易日。无明确交易日历时，1日/5日盘中比较保持缺失；缺少同一时点时才允许对应交易日收盘回退，并披露回退。

## 运行路径与持久环境

真实父项目：`/Users/robot_ever/Codex/Financial Knowledge Repository`。长期 checkout 预期为其 `finance-monitor/` 子目录。以下命令必须在已整合且核验干净的稳定 checkout 中运行；临时 `.codex/worktrees` 默认被安装器拒绝，不用于长期调度。

```bash
cd '/Users/robot_ever/Codex/Financial Knowledge Repository/finance-monitor'
export MARKET_DASHBOARD_PROJECT_ROOT='/Users/robot_ever/Codex/Financial Knowledge Repository'
export MARKET_DASHBOARD_PYTHON='/Library/Frameworks/Python.framework/Versions/3.13/bin/python3'
```

父项目 `.env` 为 0600，包含 `MARKET_DASHBOARD_PUBLISH_TOKEN`、生产 `MARKET_DASHBOARD_PUBLISH_URL=https://newsmonitor.pages.dev/api/market-dashboard/publish` 及 `SSL_CERT_FILE`。2026-11-13 已核验 CA 实际路径：`/Library/Frameworks/Python.framework/Versions/3.13/lib/python3.13/site-packages/certifi/cacert.pem`。换 Python 后用 `python3 -m certifi` 重新确认文件可读，再更新这一项。不要禁用 TLS 校验。

wrapper 按单行字面量解析 `.env`，不执行 `source` / `eval` / `$()`；已有进程环境优先。不要把 shell 表达式 `$(python3 -m certifi)` 原样写进 `.env`，应写计算出的路径。Wind 沿用本机既有配置与 skill；妙想使用本机 MX 配置。切勿把 token 放在 CLI 参数、plist、仓库、Vault、截图或日志。

已核验运行环境：Python 3.13.7、Node 22.20.0、Vite 8.0.8、Wrangler 4.160.1；依赖以锁文件为准。当前轮已用真实 wrapper + fixture dry-run 验证 URL、CA、token 被读取，只保留布尔检查结果，不输出值。

运行产生的文件均位于父项目：

- `state/market-dashboard/last-success.json`：成功 bucket、二级快照、90 天内本地派生历史；失败不覆盖。
- `state/market-dashboard/job.lock`：非阻塞进程锁；现场排障不要直接删除正在使用的锁。
- `state/service-health/market-dashboard.json`：阶段、源行数、完整度、最后发布状态与安全错误码。
- `logs/market-dashboard/`：0700；job/launchd 日志为 0600，沿用 2 MB / 三备份 copy-truncate。wrapper 与安装器拒绝 `logs` 或 `logs/market-dashboard` 为软链接；日志文件也拒绝软链接。

采集不创建 Vault Inbox 或 In Progress 笔记，不上传供应商原始响应。

### 同花顺离线历史库

共享历史库不属于 LaunchAgent 盘中采集链路，也不发布到 Cloudflare。官方 CLI 和数据库固定在：

```text
/Users/robot_ever/Codex/Financial Knowledge Repository/tools/npm-global/node_modules/.bin/hithink-finance
/Users/robot_ever/Codex/Financial Knowledge Repository/data/hithink/market.duckdb
```

收盘且供应商增量可用后，用 `DATA_SOURCES.md` 中的 `data sync` 和 `data validate` 更新并校验。只读抽样审计从稳定 checkout 运行：

```bash
cd '/Users/robot_ever/Codex/Financial Knowledge Repository/finance-monitor'
PYTHONDONTWRITEBYTECODE=1 python3 -m tools.market_dashboard.hithink_history \
  --cli '/Users/robot_ever/Codex/Financial Knowledge Repository/tools/npm-global/node_modules/.bin/hithink-finance' \
  --db '/Users/robot_ever/Codex/Financial Knowledge Repository/data/hithink/market.duckdb' \
  --symbols '600519.SH,000001.SZ' \
  --start 2026-11-10 --end 2026-11-13 --adjustment qfq
```

成功输出仅包含 `hithink-history-audit-v1` 覆盖摘要；缺失证券或任何格式／截断／重复错误均返回非零。不要把审计命令改成任意 SQL 入口，不要把输出重定向为原始行情归档。当前板块映射门禁未通过，这个工具只能用于股票级历史读取和数据质量核验，不能直接生成现有 35 行业／75 概念的生产历史。

## 调度与服务生命周期

全部业务时钟为 Asia/Shanghai。LaunchAgent 每 300 秒唤醒，Python gate 决定是否运行：交易日 09:30–11:30、13:00–15:00，每 15 分钟 bucket 最多成功一次；15:00–15:30 为一次最终 close 的补采窗口。收盘数据必须在当日 15:00 或之后；同日收盘观测可持续有效到当地日期结束。`--force` 只绕过时段限制，不绕过锁、schema 或成功 bucket 去重。

wrapper 在上海工作日 09:25–15:35 启动单实例 `caffeinate -s` 守护。该断言只在 Mac 接通电源时阻止空闲系统睡眠；不会绕过合盖睡眠、关机、退出登录、断网或电池模式。真实交易日验收应保持电脑登录、接通电源和联网。守护失败不阻断数据任务，15:30 的正式收盘可得性边界也不会放宽。

默认工作日只是运行候选日。任务先读取同一批 Wind 广度数据的市场日期：只有当前上海日期的证据才会把当天注入本次正式交易日集合；若仍是上一交易日，则写入私有负缓存并停止当日后续调用和发布。该机制不预知未来休市日，休市工作日最多消耗一次探测，但不会把旧数据冒充当日数据。

仅准备（不会加载/启动）；先审核生成 plist、稳定路径与私有权限：

```bash
./ops/macos/install-market-dashboard-service.sh --prepare
plutil -lint "$HOME/Library/LaunchAgents/com.robot-ever.finance-monitor.market-dashboard.plist"
# 在最终整合和部署验收后才显式启用：
./ops/macos/install-market-dashboard-service.sh --enable
launchctl print "gui/$(id -u)/com.robot-ever.finance-monitor.market-dashboard"
```

无 RunAtLoad/KeepAlive，无 kickstart。已加载的旧 plist 不自动重启；路径变化先 `--disable` 再 `--enable`。生产服务已经加载，仍保持原 label、稳定 checkout 路径和 300 秒 `StartInterval`。功能开关更新后等待下一个自然唤醒；部署成功不能替代首个真实 v3 快照证据。

```bash
./ops/macos/install-market-dashboard-service.sh --disable
./ops/macos/install-market-dashboard-service.sh --uninstall
# 恢复首次安装前备份，保持禁用：
./ops/macos/install-market-dashboard-service.sh --restore
```

disable 只停止该 label；uninstall 将 plist 留为 `.plist.disabled`，保留 `.plist.bak`、state、logs 和全部远端 D1 数据。restore 不启动。**不得删除 D1 数据库或表作为停用步骤。**

## 手工验证与发布

```bash
# 离线合成 fixture，只用于本地验证，禁止发布到生产：
./ops/macos/run-market-dashboard.sh --fixture --dry-run
# 真实采集/校验；遵守时段与成功 bucket，不写成功快照或健康文件：
./ops/macos/run-market-dashboard.sh --dry-run
# 诊断指定时段外的新 bucket，可绕过时段；成功 bucket 仍会返回 duplicate：
./ops/macos/run-market-dashboard.sh --dry-run --force
# 正常真实发布：
./ops/macos/run-market-dashboard.sh
```

wrapper 将摘要写入私有 `job.log`。live dry-run 仍获取锁，可能创建锁目录；不发布、不改成功/health。`--skip-publish` 会更新 health 而不推进成功 bucket，不要将它当作完全无写入检查。`--fixture` 无法真实发布。已有 day 0 close 的同一 bucket 返回 duplicate 是预期行为；不要删 state 强行重发。后续人工补采若需 `--force`，应先核验时钟、源观测、目标与未成功 bucket。

本机 `state/service-health/market-dashboard.json` 在派生 payload 校验失败时可包含 `validationRule`。该值只能来自代码内固定枚举，例如 `OBJECT_SCORES_UNAVAILABLE`；它不进入公开 API、CLI 摘要或 Cloudflare，也不包含对象名称、字段值、供应商原文或凭证。下一次成功健康写入会移除旧规则。

只读查看：

```bash
curl --fail --silent --show-error https://newsmonitor.pages.dev/api/market-dashboard/latest
curl --fail --silent --show-error 'https://newsmonitor.pages.dev/api/market-dashboard/history?window=5d'
PYTHONDONTWRITEBYTECODE=1 python3 '/Users/robot_ever/Codex/Financial Knowledge Repository/scripts/regression_service_reliability.py'
PYTHONPYCACHEPREFIX=/private/tmp/finance-monitor-python-cache python3 '/Users/robot_ever/Codex/Financial Knowledge Repository/scripts/intake_health_check.py'
```

公开接口仅允许 `1d` / `5d` / `20d` / `90d` 历史窗口。初始仅一条真实快照时历史长度 1、变化缺失正常；不是可用于验证日间斜率的历史。

## Cloudflare、迁移与凭证轮换

项目为 `finance-monitor`，生产域名 `finance-monitor.pages.dev`；`wrangler.toml` 的 `MARKET_DB` 绑定到 `finance-monitor-market-dashboard`，真实 UUID 只按配置使用。不要操作既有其他数据库。

初次部署前（day 0 已完成，日常无需反复建库）：

```bash
npx wrangler d1 migrations list finance-monitor-market-dashboard --local
npx wrangler d1 migrations apply finance-monitor-market-dashboard --local
npx wrangler d1 migrations list finance-monitor-market-dashboard --remote
npx wrangler d1 migrations apply finance-monitor-market-dashboard --remote
```

`0001_market_dashboard.sql` 是增量建表/索引，唯一键为 `(observed_at, scoring_version)`，服务端将 `observed_at` 规范化为 UTC；`payload_json` 保留严格校验的43对象二级分数、缺失/贡献/来源时间摘要。本地派生历史按90天裁剪；D1 当前不自动清理，保留至少90天，后续如需保留策略应单独审查，不能声称已存在远端清理任务。公开 latest/history 不返回原始供应商行、本机路径或凭证。

生产和 preview 都需同名 `MARKET_DASHBOARD_PUBLISH_TOKEN` Secret 与 `MARKET_DB` 绑定。轮换是单独运维动作，本轮未轮换：先停止本地服务，安全生成新随机 token，仅在内存中处理；用 Wrangler Secret 输入/安全 stdin 设置 preview 与 production，核验 Secret **名称和类型**，再原子更新父 `.env` 的对应赋值并保留0600、其余内容。使用 `npx wrangler pages secret put MARKET_DASHBOARD_PUBLISH_TOKEN --project-name finance-monitor --env preview` 和 `npx wrangler pages secret put MARKET_DASHBOARD_PUBLISH_TOKEN --project-name finance-monitor --env production`，分别经隐藏输入或安全 stdin 传入值。Wrangler 4.160.1 本地实现已核验只接受 production/preview（该参数在帮助中隐藏）。值不得进入参数、shell history、临时凭证文件或报告。

Secret 更新后核验目标环境已使用新绑定，先在 preview 检查新 token 可用、旧 token 拒绝；如需要部署以生效，走同一经审查发布路径，再更新/恢复本地。避免轮换中途继续定时发布。不要为证明 token 有效往生产注入合成快照；下一个真实新 bucket 的发布才是生产业务验证。

发布使用单一路径：当前采用 Wrangler 手工发布，需先运行 `npm run build:production-rotation`，再部署 `dist` 并携带 `functions/`；不要同时推 `main` 触发 Git 构建。2026-11-15 生产部署为 `3a5e497a-6c7e-4e36-9b54-811d22b3004d`，源提交 `1b679fc`。公开 v3 在首个真实发布前返回 JSON `NO_SNAPSHOT` 是预期状态。

## 滞后、额度、故障诊断

1. 比较页面北京时间、市场日期、session 与 `sourceTimestamps`。`dataStatus.stale=true` 可由任一过期组件触发，不代表当天 close 缺失。页面“收盘确认”与“数据滞后”可同时出现。
2. 已启用服务的 intraday bucket 有10分钟 grace；15:30 起缺少当日成功 close 会持续报错至该交易日结束。午休、盘前、周末及配置非交易日不报盘中延迟。未启用时 health 仅提示 informational。
3. 看安全 health：`stage`、`sourceCounts`、`completeness`、`errorCode` 与 `lastPublishStatus`。期望 Wind 行数 1/6/35；global 的16行表示配置角色数，不能据此推断16项都有效。
4. 若行数正确而完整度低，检查字段名、单位、时间和配置来源；没有 `%` 不能自行补单位。daily/monthly source adapter 默认最大年龄为7/75天；前端显示容忍度为20/75天，仍尊重 payload 的 stale 标记。尚未按各源正式发布日历实现“两周期”判定，应在灰度中核验。
5. provider quota/429 或工具超时：停止额外探测，保留最后成功快照；锁与15分钟 gate 防重叠。不并行加压，不自动切源，不伪造数据。记录发生时段、组别、行数/安全错误码、耗时与已知限额；供应商原文只在受控本地排障，不进日志/报告/D1。
6. 发布 401：核对环境、Secret 名称和本地 token 同步；403 检查边缘规则和固定发布 User-Agent。TLS 错误先核验所选 Python 与 `SSL_CERT_FILE` 可读，不使用 insecure curl/禁用验证。网络/5xx 有有限重试；4xx 不重试。检查公开 latest 仍为最后成功值。
7. D1/API 失败：页面保留本次会话最后成功快照并提示失败；新会话无成功值则显示 unavailable，不显示模拟分数。missing 用灰色虚线、stale 用灰紫实线，红色保留风险语义。

## 回滚与数据保留

应用回滚可在 Cloudflare Pages 历史中选择此前生产部署 `0cf75354-1104-47f1-94ec-df31abab1476`（源 `2798be2`），或通过唯一 Wrangler 路径部署经审查的旧 checkout。当前观察版生产为 `3a5e497a-6c7e-4e36-9b54-811d22b3004d`（源 `1b679fc`）。先把 `MARKET_DASHBOARD_ROTATION_PUBLISH` 设为 `0` 可停止 v3 新发布而保留 v2；页面回滚和发布开关回滚相互独立。回滚保留 `MARKET_DB`、增量 schema、真实快照及 Secret；不要 drop 数据库/表，也不要删成功 state 绕过去重。

父项目 health 与 regression 的 Task 7 改动不属于此 Git 仓库；文件为上文两个绝对路径，有同目录 `.task7-20261113.bak` 和 `.task7-round1-20261113.bak`。只在确认后续改动后恢复相应版本，不盲目覆盖。

## 三交易日灰度记录（尚未完成）

2026-11-13 close 作为 **day 0 / 基线**，不是完整灰度日；当日上午/下午没有计划任务证据。接下来三个经交易所日历确认的完整交易日逐日填写。所有必需时段通过后才能讨论移除 `v0.1 / 试运行`，目前不得宣称已通过。

| 检查项 | day 0：2026-11-13 | Day 1（待确认日期） | Day 2（待确认日期） | Day 3（待确认日期） |
| --- | --- | --- | --- | --- |
| 上午每15分钟 bucket 发布 | 未执行/无证据 | 待记录 | 待记录 | 待记录 |
| 下午每15分钟 bucket 发布 | 未执行/无证据 | 待记录 | 待记录 | 待记录 |
| 15:00–15:30 唯一 close | 18:01 人工 force 成功，非窗口内定时验证 | 待记录 | 待记录 | 待记录 |
| Wind 广度/风格/行业行数 | 1 / 6 / 35 | 待记录 | 待记录 | 待记录 |
| 字段、单位、时间稳定性 | `%` 单位缺失；不能算通过 | 待记录 | 待记录 | 待记录 |
| 采集耗时/额度错误 | 未保留完整耗时/额度证据 | 待记录 | 待记录 | 待记录 |
| public API 延迟 | 单次 latest 968ms；history 719–862ms，非SLA | 待记录分布 | 待记录分布 | 待记录分布 |
| 整体/逐对象完整度 | 40% / 30–68% | 待记录与解释变化 | 待记录与解释变化 | 待记录与解释变化 |
| stale与缺失、午休/收盘健康 | payload stale；部分FRED/MX缺失，午间未验收 | 待记录 | 待记录 | 待记录 |
| 桌面/手机及原有债务/新闻 | 只读/本地最终UI复核 | 待复核 | 待复核 | 待复核 |
| 当日结论/证据定位 | 基线已建立，非灰度通过 | 待人工签核 | 待人工签核 | 待人工签核 |

每日将安全汇总记录在项目运维记录，不将原始响应、token 或完整本机环境写入 Vault。通过条件是每个应有 bucket 成功或有解释/恢复记录、行数身份与字段单位稳定、收盘成功、没有未处置额度/时延问题，且完整度与 stale 披露符合真实可用性；不能通过降低阈值、补零或隐藏缺失达标。

## v3 collection, shared quota and controlled publication

`MARKET_DASHBOARD_ROTATION_SHADOW=1` now selects one combined Python cycle. At 09:45、11:30、14:00 and close the rotation leg runs first; a legacy v2 bucket in the same wake reuses the exact in-memory provider batches. The wrapper no longer starts a second provider process, so overlap does not add a second Wind collection. Removing the variable or setting it to `0` restores the original v2-only invocation without reinstalling the LaunchAgent.

`MARKET_DASHBOARD_ROTATION_PUBLISH=1` is honored only inside that combined opt-in and adds `--rotation-publish`. The validated v3 body is first written to private `pending-publication.json`, then sent through the existing authenticated HTTPS publisher. A failed/ambiguous response does not replace `last-success.json`; the next wake retries the identical derived payload without recollecting, so D1 idempotency keeps the operation safe. After a confirmed response the private success state and ledger commit, then the pending file is removed. Neither file contains credentials or provider responses.

The already collected Wind breadth timestamp is the current-session proof. A prior-date observation writes a private `market-dashboard/trading-calendar.json` negative cache and suppresses later provider calls that Shanghai date; current-date evidence is injected into that run's official-date set. This avoids guessed future holiday tables and a separate calendar quota call. It may spend one probe on a closed weekday, but it cannot publish the previous trading day's data as current.

Production visibility is an observation beta, not a release-gate pass. `releaseEligible=false`, cold-start state and safe codes remain authoritative until the independent evaluation accumulates evidence.

## v3 shadow operational health and release review (Task 8 history)

The initial Task 8 implementation ran v2 and the private shadow as separate processes. That historical behavior is superseded by the combined-cycle procedure above; the service label and 300-second wake interval remain unchanged.

Shadow `health.json`, the CLI summary and read-only `--rotation-report` expose `rotationMode`, `rotationSession`, `rotationCoverage` (universe median completeness), `rotationUniverseCounts`, `rotationLatencySeconds`, `rotationCloseSuccesses`, `rotationSafeErrorCode`, plus safe source/observation timestamps. They never expose provider rows, private sector lists or credentials. `rotationCloseSuccesses` counts distinct dates in the explicitly configured official calendar; it is zero without that calendar. Original v2 health files remain unchanged.

The private `state/market-dashboard-shadow/rotation-ledger.json` records each session's counts, median/candidate completeness, oldest close source time, maximum source latency, publication-skipped state, retained safe failures and per-universe top-ten opportunity churn. Successful closes are recorded only after `last-success.json` commits; an interrupted ledger write is repaired from that file before a later session replaces it. Ledger and shadow state are 0600 inside a 0700 directory. `LEDGER_WRITE_FAILED` means audit persistence needs retry; it does not authorize recollection of an already committed close. Read-only reporting does not repair files.

Use the [shadow verification record](verification/2026-11-14-sector-rotation-shadow.md) for the ten-date live template, offline diagnostic/evaluation commands, exact gates and metric definitions. Historical schema/quota/20/60/250 coverage, ten real trading days and production-switch approval remain unsatisfied. Both read-only tools refuse to authorize production changes; the historical CLI always reports `liveVerified=false`. Synthetic tests and calculations must never be entered as live results.

The broader score research workflow is documented in [板块评分评价方法](sector-score-evaluation.md). `rotation_evaluation.py` is separate from the release-gate diagnostic: it evaluates strength, opportunity and risk over 1/3/5/10 official dates, compares fixed baselines on common eligible identities, and emits JSON or Markdown. The CLI requires a canonical state that passes `rotation_store` validation. It never changes weights or release state; fewer than 20 greedily selected non-overlapping evidence dates remains `INSUFFICIENT_EVIDENCE` while all matured descriptive observations stay visible.

## Hithink migration capability/cost gate

The manual probe is isolated from scheduled jobs. It reads the versioned
`config/hithink-sector-dashboard.json`, samples 10 primary industries and 20
concept histories, checks the history batch path against single history, and
collects one shared paged full-market stock snapshot. It never opens the
production feature database or changes v3, publication switches or schedules.
The wrapper exits into this mode before log rotation and awake protection.

Run once for an authorized verification window, with a private state directory:

```bash
bash ops/macos/run-market-dashboard.sh --hithink-probe \
  --cli '/Users/robot_ever/Codex/Financial Knowledge Repository/tools/npm-global/node_modules/.bin/hithink-finance' \
  --state-root '/private/tmp/market-dashboard-hithink-probe-2026-11-16' \
  --max-calls 12
```

Only aggregate JSON reaches stdout and `market-dashboard-hithink-probe/report.json`
under the selected private state root. No credentials, provider envelopes,
constituent rows, names, codes or local paths appear in that report. The report
file uses mode 0600; its directory uses 0700. Probe state must remain outside Git.

The budget checks every CLI data request, including automatic single-history
cross-checks, before dispatch. The library logical-call ceiling is 50. A separate
remote-data-attempt reservation ceiling is 50, and live commands reserve **four
attempts per request window**: the installed CLI defaults to three outer retry
attempts and can add one OAuth recovery data request. The live entry point
therefore defaults to and cannot exceed **12 logical calls** (48 reserved data
attempts for single-window commands). Before dispatching history, the runner also
reserves all inclusive ten-year window slices that the CLI's splitting mechanism
could emit; a command whose complete reservation exceeds the remaining budget is
rejected before the subprocess starts. Unrecognized command types are rejected.
Batch commands also reserve four attempts conservatively. Actual transport
attempts remain unobservable; the reported upper bound is reserved capacity,
not a measured HTTP count. Authentication endpoint traffic is not a data attempt.

The default reusable budget reserves four attempts per slice as well. Offline
injected providers with no internal retries explicitly use `attempts_per_slice=1`
to exercise the full 10+20 sample under a 50-attempt cap. This test setting does
not relax the live entry point. An incomplete live sample fails closed.

**Superseding user decision, 2026-11-16:** Hithink has no usage fee restriction.
The former 100-point and 500-call economic gates applied to Wind and are removed
for Hithink. Reported points and estimated total calls are informational; unknown
points do not prevent continued private migration. The bounded probe retains its
50-attempt reservation limit, 12 live logical calls, a 120-second dispatch window,
at least 0.25 seconds between live commands, and the CLI's existing per-command
timeout/backoff. An in-flight command can finish after the dispatch window.
Operational exhaustion records partial capability evidence and permits continued
private implementation, with `complete=false` and `requiresCapabilityValidation=true`.
Data/schema/identity/paging failures still fail closed. `continueAutomatically`
means permission to continue private implementation, never capability completeness
or public-release approval. Do not repeat the historical probe solely to amend
its fee policy. The shorter-report rewrite fix preserves a valid single JSON
report when an existing private report is replaced.

**Correction to the 2026-11-16 live evidence:** the one completed run used the
previous 25-logical-call limit. Its earlier <=50 remote-attempt claim was invalid;
three outer attempts plus one OAuth recovery allowed up to **100** data attempts
for those 25 single-window commands. Actual attempts were unobserved, so compliance
with the 50-attempt limit cannot be established. The corrected checked-in evidence
preserves the observed logical calls and coverage and retracts that claim. The
superseding fee decision permits continued private implementation without claiming
the partial probe was complete or its actual attempts measured. No additional live probe is authorized or performed
by this correction.

The conservative initial-run estimate includes two catalogs, one single-index
history and one membership request per sector, a shared index snapshot, and the
measured stock page count. `estimatedHistoryCalls` separately identifies the
index-only backfill. A one-code successful batch is reported as
`SUPPORTED_SINGLE_CODE_ONLY` and does not justify a tenfold cost reduction.
The estimate excludes future recurring refresh cycles. No estimated-call or point
threshold stops Hithink migration. Capability gaps must be checked during the
corresponding private tasks before production use. If only 100 rows return for a requested 1,000-row first
page, full-market paging is rejected immediately rather than issuing dozens of
additional requests.

Provider authorization is independent of cost approval. `publicReleaseEligible`
requires status `verified`, both locally retained normalized features and public
derived scores explicitly covered, and a nonempty evidence reference. The
versioned default is `unknown`; no v4 public release is authorized by this probe.

### Private Hithink fifteen-minute producer

`ops/macos/run-market-dashboard.sh --hithink-shadow` dispatches only the v4
private producer. It uses Shanghai's official provider calendar and gates
09:30–11:30 / 13:00–15:00 into fifteen-minute buckets, with one official close
bucket from 15:00 through 15:30. Lunch, holidays and already successful buckets
make no data request after the calendar gate. A failed cycle never advances its
success ledger. The calendar must be obtainable and valid; there is no weekday
or local-price-date holiday guess. `--calendar /absolute/verified-dates.json`
provides an explicit reviewed ISO-date array when necessary.

The producer writes only `data/market-dashboard/hithink-live/`, the normalized
private SQLite feature store, membership/panel files and shared private locks.
Files are owner-readable only. Safe health has fixed status/error codes and
aggregate counts. Provider envelopes, credentials and constituent lists are never
included in health or the local score payload. The existing v2/v3 service,
feature flags and publisher are unchanged.

Each live cycle assembles one stock snapshot in exact, explicit-code chunks of
80 and reuses it for every sector. Returned identities/counts must match every
chunk and assembly timestamps must span no more than120seconds. Default100-row
responses cannot silently satisfy larger requests. Supported A-share prices are
used for breadth; legitimate NQ constituents remain in the denominator as
unsupported coverage, with an aggregate unsupported-stock count. Snapshot daily
price ratios supply live breadth; raw live prices are never compared with qfq
history. A missing verified volume baseline or full-market turnover denominator
stays missing. The official close additionally requires same-day official index
daily bars; a response assembly timestamp alone cannot prove a close.

Industries and core/dynamic/candidate concepts refresh memberships daily, other
concepts weekly; catalog changes require reviewed version compatibility. Catalog
checks run daily. Network work occurs outside the shared SQLite writer lock;
short writes use the same `sector-history.lock` as backfill. A live-priority marker
makes cooperative backfills yield before their next request/write. Each cycle
has an840-second total deadline and1200-command operational ceiling, with each
command bounded by the remaining deadline. These are reliability limits,
independent of Hithink's unrestricted fee policy. Partial membership refreshes are
restartable; only a complete payload receives a successful bucket marker.

`python3 -m tools.market_dashboard.hithink_job --latest-close` produces an explicitly
labelled historical reconstruction using the newest date available across local
index histories and the verified official calendar. It records the latest
completed official session and lag in sessions; a lagged local date is never
called the latest market close. One qfq stock export is shared across all sectors;
unsupported constituents remain in coverage denominators. An explicit official
CSI300 history supplies the relative-return benchmark. Historical reconstruction
never counts as a timely official-close success. Run from the intended checkout;
`--store`, `--state-root`, `--stock-db` and `--cli` accept explicit local paths.

The installer supports an isolated `--hithink-shadow --prepare` label;
preparation never starts a job. Operational update, 2026-11-17 Shanghai: the
controller explicitly enabled the private shadow service using the reviewed
`--hithink-shadow --allow-worktree --enable` installer. The loaded label is
`com.robot-ever.finance-monitor.market-dashboard.hithink-shadow`, with a300-second
wake-up interval and the internal fifteen-minute trading-session gate. launchctl
confirmed the loaded job; the first kickstart had runs=1, exit=0 and safe health
`outside_session`, `published=false`. This proves safe outside-session handling,
not an intraday collection or natural-day acceptance. Public publication and the
homepage v4 flag remain off; no v4 remote migration, deployment or upload occurred.
Existing Wind v3 service behavior is unchanged.

The loaded job currently executes code from
`/Users/robot_ever/.codex/worktrees/market-research-homepage/finance-monitor`, with
`MARKET_DASHBOARD_PROJECT_ROOT` pointing to
`/Users/robot_ever/Codex/Financial Knowledge Repository/finance-monitor` for private
state/data. Keep that worktree until the reviewed implementation is transferred
to the stable checkout and the service is regenerated/reloaded with its new path.
A Git commit alone does not migrate the loaded service. The Mac must be powered
on, logged in, online and awake during trading sessions; a300-second timer does
not itself guarantee execution while the machine sleeps. Verify future natural
buckets and official close from safe health/ledger; a successful outside-session
kickstart is not a substitute. Public authorization remains independently unknown.

Live snapshot timestamps must also belong to the current bucket and be no more
than120seconds old when collection completes. Close source timestamps must be
15:00or later; completion at or after15:30is rejected. Coherent same-day morning
responses cannot complete an afternoon bucket or an official close. Validation
runs before normalized stock writes.

For an existing reviewed local score file, run
`python3 -m tools.market_dashboard.hithink_job --refresh-local-projection` to refresh
concept-role metadata against the pinned catalog/core mapping and regenerate the
local `hithink-live/publish-chunks.json`. This offline action requests no provider
data, recomputes no score and leaves source/availability timestamps, market date,
close classification and successful-bucket ledger unchanged. It supports older
completed files without rerunning their collection bucket. Unknown/missing or
cross-version universes fail before writes. No public upload or activation occurs.

Every successful private cycle also constructs the safe public projection and
bounded local publication chunks before advancing its success ledger. The cycle
stores its own `.chunks.json` plus current `publish-chunks.json` under the shared
writer lock; malformed projections fail without replacing the prior current
payload/chunks or marking the new bucket complete. This keeps local preview input
current as collection runs. Chunk construction performs no HTTP request. Public
manifest/chunk/activation transport remains a separate explicitly authorized
operator action, with independent server release authorization.

**Atomic visibility correction:** individual compatibility files are not a
multi-file transaction. The authoritative current state is the single atomically
replaced `hithink-live/current-snapshot.json` bundle. Read it once for a consistent
`payload`, `chunks`, `closeHistory`, `historyChunks`, `state` and `health`; its
`generation` identifies that snapshot. Private immutable generation artifacts
retain each current payload and its matching chunks. Current payload/chunk/history
and state files remain compatibility mirrors and must not be read independently
as a committed snapshot.

The producer prepares the generation and compatibility mirrors first, then commits
that one bundle last. It reads retry/idempotency state and scoring history from the
bundle. A failure before that commit retains the preceding complete bundle;
mirror restoration is best-effort. Even a process interruption that leaves mirrors
disagreeing cannot expose mixed rows to bundle readers or prevent the next retry.
The supported offline projection refresh migrates reviewed legacy files into this
bundle without provider requests or score/timing changes. The local preview reads
all fifteen historical dates from the same bundle's `historyChunks`.

### Online sector operation (2026-11-17)

The accepted `/sectors/research` board now reads the independently activated
`/api/sector-live/manifest` and `document` endpoints. It polls every30seconds;
the producer retains its official-calendar fifteen-minute trading-session gate.
An incomplete upload cannot replace the active dataset. The original static
snapshot is a bootstrap fallback only, never a replacement for established live
data after a failure. Original radar/news and v2/v3 schedules remain separate.

For the current module-by-module refresh intervals, incident recovery and both
entry-point checks, see [the December 8 dashboard update audit](verification/2026-12-08-dashboard-update-audit.md).
The legacy `.hithink-shadow` agent must stay disabled while the live collector
uses the same data directory. Both use `hithink-live.lock`, so loading both agents
can block the scheduled live collector even when the data provider responds.

The active label is `com.robot-ever.finance-monitor.market-dashboard.hithink-live`.
The former `.hithink-shadow` label is disabled. Installer control uses
`--allow-worktree --hithink-live --enable` or `--disable` with the same reviewed
`MARKET_DASHBOARD_PROJECT_ROOT`. The wrapper loads literal credentials from that
project's existing `.env`; do not put credentials in flags, logs or exported data.
Run `--hithink-live --publish-only` to resume a pending publication without
requesting another market snapshot. The publisher uses bounded retries, a540second
deadline and a private part checkpoint; remote health has a separate short budget.

The correct stock database is explicitly pinned under the parent project's
`data/hithink/market.duckdb`. Late-close reconstruction checks same-day constituent
coverage, performs one incremental source sync if needed, and fails closed if
coverage remains insufficient. CLI export processes are killed as a group on
timeout; panel files are validated and atomically merged, retaining history.
After15:30, a successful timely close also receives a separate once-per-day
constituent daily archive. This keeps tomorrow's historical member view complete
without recomputing or relabeling the timely score. Failed archival retries on a
later wake and does not prevent the already successful dataset remaining online.

The Mac must remain powered on, connected and awake; a cloud read endpoint does
not move source collection to the cloud. The five-minute wake renews an11-minute
AC idle-sleep lease across overnight idle periods; disabling the job lets it expire
without permanent power-setting changes. An additional AC guard bridges initial
verification through 2026-11-18 15:40Shanghai. Do not delete the executing worktree;
migrate and reinstall the service before removing it. See the complete data,
runtime, failure and verification evidence in
[the operation record](verification/2026-11-17-sector-live-operation.md).
