# Radar Daily Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement task-by-task.

**Goal:** 日线当日表现与多日强度分开展示，原评分不变。
**Architecture:** 现有指数日线派生独立原值字段，双端共享API模型和卡片。
**Tech Stack:** Vue/Node/Pages，无数据库迁移或新增采集任务。
**Spec:** docs/superpowers/specs/2026-11-30-radar-daily-performance.md

## Global Constraints
原公式、权重、缺失门禁和其他模块不改；日频及真实日期明确；两端实际验收。

## Review Focus
缺交易日/停牌不跨日计算；宏观共同日不同于标普日；旧云字段缺失兼容；失败缓存不伪新；15:15至资金到齐窗口不混用。

### Task1 真实日涨跌派生
- [x] tests/radar-daily-performance.test.mjs先写上行/下行/零价/缺日/节假日/未收盘/失败回退与原评分不变测试，观察RED。
- [x] src/features/market-radar/model.mjs和.d.mts增加日表现；deriveRadar附加，原公式不改，GREEN。

### Task2 视图与说明
- [x] RadarScoreCard.vue增加紧凑单日表现、上涨占比与明确轴名；旧字段缺失正常处理。
- [x] MarketResearchRadar.vue标题/方法说明日频；文档/变更/核验记录同步。

### Task3 双端交付
- [x] 专项/完整Node与构建/diff通过；固定日期真实回放比对旧评分。
- [x] 独立审查，保留492份旧静态档案，PR集成和上线。
- [x] 稳定目录同步重启5184；正式两端桌面/手机与刷新分别验证，记录原数据及新实际数据日期。

### 追加：自然收盘采集故障
- [x] 原任务15:20后真实运行仍停27日；最小30日查询成功，但parse_aggregate因合法显示舍入拒绝。
- [x] 新增显示精度/原值保留/错量级拒绝3项RED/GREEN，保留原单位白名单与数据门禁。
- [x] 完整Python回归与独立审查；真实候选验证后同步稳定采集器、两端数据与文档。

完成：前端dd5f470/PR9/Pages a6385c08；后端e1d7c2f/PR10/main c6495d0；30日全量数据与正式两端核验见verification记录。
