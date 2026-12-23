# 川沐｜Trumoo（@xiaomustock）开源数据目录说明

> 本目录收录 **3,355** 篇经语义分类与复核的本人原创推文（精选 S/A 干货 **1,660** 篇），按 **6 大板块 · 13 个自然小节** 互斥归档，JSON 与 UTF-8-SIG CSV 100% 一一对应。

## 主表文件
- [`xiaomu_tweets.json`](xiaomu_tweets.json) / [`xiaomu_tweets.csv`](xiaomu_tweets.csv)：主区分类汇总表（3,355 篇）
- [`xiaomu_featured.json`](xiaomu_featured.json) / [`xiaomu_featured.csv`](xiaomu_featured.csv)：S/A 级精选干货（1,660 篇）
- [`xiaomu_mental_models.json`](xiaomu_mental_models.json) / [`xiaomu_mental_models.csv`](xiaomu_mental_models.csv)：核心原话与导读（6 条）
- [`xiaomu_articles_full.json`](xiaomu_articles_full.json)：深度长文完整全文与要点提要（1 篇，共 10,501 字）
- [`ai_rag_index.json`](ai_rag_index.json)：本地全量 RAG 检索索引

## 分板块切片（`domains/`）
- `01` **美股 AI 算力、存储与光通信主线**（720 篇）：[`domains/01_us_stocks_ai_compute.json`](domains/01_us_stocks_ai_compute.json) · [`domains/01_us_stocks_ai_compute.csv`](domains/01_us_stocks_ai_compute.csv)
- `02` **商业模式护城河与选股框架**（76 篇）：[`domains/02_business_moat_selection.json`](domains/02_business_moat_selection.json) · [`domains/02_business_moat_selection.csv`](domains/02_business_moat_selection.csv)
- `03` **加密合约期现博弈与庄家盘口**（226 篇）：[`domains/03_crypto_perp_market_maker.json`](domains/03_crypto_perp_market_maker.json) · [`domains/03_crypto_perp_market_maker.csv`](domains/03_crypto_perp_market_maker.csv)
- `04` **加密大周期、山寨趋势与实盘节奏**（855 篇）：[`domains/04_crypto_cycles_and_timing.json`](domains/04_crypto_cycles_and_timing.json) · [`domains/04_crypto_cycles_and_timing.csv`](domains/04_crypto_cycles_and_timing.csv)
- `05` **仓位风控、分散配置与出入金实操**（246 篇）：[`domains/05_risk_portfolio_and_rails.json`](domains/05_risk_portfolio_and_rails.json) · [`domains/05_risk_portfolio_and_rails.csv`](domains/05_risk_portfolio_and_rails.csv)
- `06` **科技圈洞察、社会趣闻与日常互动**（1,232 篇）：[`domains/06_tech_insights_and_daily.json`](domains/06_tech_insights_and_daily.json) · [`domains/06_tech_insights_and_daily.csv`](domains/06_tech_insights_and_daily.csv)
