# ZTZZ ₿（@ZTZZBTC）开源数据目录说明

> 本目录收录 **910** 篇经语义分类与复核的本人原创推文（精选 S/A 干货 **448** 篇），按 **6 大板块 · 16 个自然小节** 互斥归档，JSON 与 UTF-8-SIG CSV 100% 一一对应。

## 主表文件
- [`ztzzbtc_tweets.json`](ztzzbtc_tweets.json) / [`ztzzbtc_tweets.csv`](ztzzbtc_tweets.csv)：主区分类汇总表（910 篇）
- [`ztzzbtc_featured.json`](ztzzbtc_featured.json) / [`ztzzbtc_featured.csv`](ztzzbtc_featured.csv)：S/A 级精选干货（448 篇）
- [`ztzzbtc_mental_models.json`](ztzzbtc_mental_models.json) / [`ztzzbtc_mental_models.csv`](ztzzbtc_mental_models.csv)：核心原话与导读（6 条）
- [`ztzzbtc_articles_full.json`](ztzzbtc_articles_full.json)：深度长文完整全文与要点提要（2 篇，共 78,693 字）
- [`ai_rag_index.json`](ai_rag_index.json)：本地全量 RAG 检索索引

## 分板块切片（`domains/`）
- `01` **主观做市与流动性盘口**（85 篇）：[`domains/01_market_making.json`](domains/01_market_making.json) · [`domains/01_market_making.csv`](domains/01_market_making.csv)
- `02` **空头思路与庄家筹码**（150 篇）：[`domains/02_short_and_chips.json`](domains/02_short_and_chips.json) · [`domains/02_short_and_chips.csv`](domains/02_short_and_chips.csv)
- `03` **运营视角与行业真相**（127 篇）：[`domains/03_operations_exchange.json`](domains/03_operations_exchange.json) · [`domains/03_operations_exchange.csv`](domains/03_operations_exchange.csv)
- `04` **仓位系统与大周期复盘**（74 篇）：[`domains/04_system_and_cycles.json`](domains/04_system_and_cycles.json) · [`domains/04_system_and_cycles.csv`](domains/04_system_and_cycles.csv)
- `05` **独立交易员心智修炼**（107 篇）：[`domains/05_trader_mindset.json`](domains/05_trader_mindset.json) · [`domains/05_trader_mindset.csv`](domains/05_trader_mindset.csv)
- `06` **实盘记录与日常随笔**（367 篇）：[`domains/06_live_and_daily.json`](domains/06_live_and_daily.json) · [`domains/06_live_and_daily.csv`](domains/06_live_and_daily.csv)
