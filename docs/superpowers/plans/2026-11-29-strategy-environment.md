# Strategy Environment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement task-by-task.

**Goal:** 新增四策略日频研究环境观察卡并双端交付。
**Architecture:** 独立Python生产者、严格JSON契约、只读API与独立Vue卡；不改原评分。
**Tech Stack:** Python/只读官方CLI, Vue, Pages/D1, macOS LaunchAgent。
**Spec:** docs/superpowers/specs/2026-11-29-strategy-environment.md

## Global Constraints
- 只新增；原评分/图表/选股参数不变；私有数据不入git。
- 双端实际验收；日频T和生成时间分开；禁止用后见数据伪装PIT。

## Review Focus
- 缺日或停牌导致同池分母改变：数据测试。
- 昨日突破原线被今日线替换：数据测试。
- 新端点失效不影响旧模块：UI/API测试。
- 旧数据覆盖新快照或未来辅助信息：API/数据测试。
- 小屏挤压与静态档案丢失：实际两端验收。

### Task 1: 独立数据与规则
Files: tools/market_dashboard/strategy_environment_data.py, tools/market_dashboard/tests/test_strategy_environment_data.py, docs/strategy-environment.md。
Consumes: 共享库只读SQL、release目录/指数/分类缓存。
Produces: build_payload(project_root, as_of=None) -> spec契约dict。
- [x] 先测试同池/原线/缺项/阈值边界，再实现纯计算与实际数据读取。
- [x] 复现两个固定日期并输出私有state候选文件；单测通过。

### Task 2: 独立结果卡
Files: src/components/StrategyEnvironment.vue, src/features/strategy-environment/model.mjs + .d.mts, tests/strategy-environment.test.mjs, MarketObservation.vue仅新增挂载。
Consumes: /api/strategy-environment JSON。
Produces: 可独立刷新/失败保留/解释触发的右上结果卡，原卡不改。
- [x] 先测严格验证、缺项/错误数据，再实现卡和宽屏/小屏布局。
- [x] 构建通过，旧卡/旧快照功能保持。

### Task 3: 发布及调度
Files: functions/api/strategy-environment.js, functions/_lib/strategy-environment.js, migration0010, local_home_server.mjs新增路由，strategy_environment_service.py，ops/macos独立服务。
Consumes: Task1构建函数及Task2严格校验。
Produces: 独立原子快照、拒绝倒退的授权发布与每日调度。
- [x] 先测授权/大小限制/旧快照/失败回退，再实现。
- [x] 实跑最新T，安装独立日频服务并核实不动原服务。

### Task 4: 审查与交付
- [x] 完整Python/Node/构建/diff检查，独立审查。
- [x] 合并仅本次功能PR，保护原档案后部署。
- [x] 同步stable并重启5184；分别验证实际页面/移动端/刷新/原功能。
- [x] 记录版本、时间、分母、日期及限制；回传源工程验收。

用户已授权自动执行与上线，无重复确认。数据生产/UI独立范围可并行，root负责API/调度与交付。

已完成：功能df71b6b/PR7；正式部署d10c7748，双端实际记录见docs/verification/2026-11-29-strategy-environment.md。独立审查两项P2及只采集不消费发布标记回归均修复。
