# C J（@gch_enbsbxbs）开源数据目录说明

> 本目录收录 **601** 篇经语义分类与复核的本人原创推文（精选 S/A 干货 **320** 篇），按 **6 大板块 · 16 个自然小节** 互斥归档，JSON 与 UTF-8-SIG CSV 100% 一一对应。

## 主表文件
- [`cj_tweets.json`](cj_tweets.json) / [`cj_tweets.csv`](cj_tweets.csv)：主区分类汇总表（601 篇）
- [`cj_featured.json`](cj_featured.json) / [`cj_featured.csv`](cj_featured.csv)：S/A 级精选干货（320 篇）
- [`cj_mental_models.json`](cj_mental_models.json) / [`cj_mental_models.csv`](cj_mental_models.csv)：核心原话与导读（6 条）
- [`ai_rag_index.json`](ai_rag_index.json)：本地全量 RAG 检索索引

## 分板块切片（`domains/`）
- `01` **LP 做市与单边流动性**（107 篇）：[`domains/01_lp_market_making.json`](domains/01_lp_market_making.json) · [`domains/01_lp_market_making.csv`](domains/01_lp_market_making.csv)
- `02` **Perp 套利与网格策略**（142 篇）：[`domains/02_perp_arb_and_grid.json`](domains/02_perp_arb_and_grid.json) · [`domains/02_perp_arb_and_grid.csv`](domains/02_perp_arb_and_grid.csv)
- `03` **量化脚本与开源工具**（91 篇）：[`domains/03_quant_tools_ai.json`](domains/03_quant_tools_ai.json) · [`domains/03_quant_tools_ai.csv`](domains/03_quant_tools_ai.csv)
- `04` **二级波段与跨市场布局**（70 篇）：[`domains/04_directional_and_stocks.json`](domains/04_directional_and_stocks.json) · [`domains/04_directional_and_stocks.csv`](domains/04_directional_and_stocks.csv)
- `05` **风控、出金与交易心态**（59 篇）：[`domains/05_risk_withdrawal_mindset.json`](domains/05_risk_withdrawal_mindset.json) · [`domains/05_risk_withdrawal_mindset.csv`](domains/05_risk_withdrawal_mindset.csv)
- `06` **实盘动态与日常互动**（132 篇）：[`domains/06_live_and_daily.json`](domains/06_live_and_daily.json) · [`domains/06_live_and_daily.csv`](domains/06_live_and_daily.csv)
