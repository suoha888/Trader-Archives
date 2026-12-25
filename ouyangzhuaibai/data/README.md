# 欧阳拽白（@OuYangZhuaiBai）开源数据目录说明

> 本目录收录 **864** 篇经语义分类与复核的本人原创推文（精选 S/A 干货 **80** 篇），按 **6 大板块 · 10 个自然小节** 互斥归档，JSON 与 UTF-8-SIG CSV 100% 一一对应。

## 主表文件
- [`ouyangzhuaibai_tweets.json`](ouyangzhuaibai_tweets.json) / [`ouyangzhuaibai_tweets.csv`](ouyangzhuaibai_tweets.csv)：主区分类汇总表（864 篇）
- [`ouyangzhuaibai_featured.json`](ouyangzhuaibai_featured.json) / [`ouyangzhuaibai_featured.csv`](ouyangzhuaibai_featured.csv)：S/A 级精选干货（80 篇）
- [`ouyangzhuaibai_mental_models.json`](ouyangzhuaibai_mental_models.json) / [`ouyangzhuaibai_mental_models.csv`](ouyangzhuaibai_mental_models.csv)：核心原话与导读（5 条）
- [`ouyangzhuaibai_articles_full.json`](ouyangzhuaibai_articles_full.json)：深度长文完整全文与要点提要（3 篇，共 6,021 字）
- [`ai_rag_index.json`](ai_rag_index.json)：本地全量 RAG 检索索引

## 分板块切片（`domains/`）
- `01` **仓位管理、止损与交易纪律**（84 篇）：[`domains/01_risk_and_discipline.json`](domains/01_risk_and_discipline.json) · [`domains/01_risk_and_discipline.csv`](domains/01_risk_and_discipline.csv)
- `02` **比特币周期、ETF 与牛熊演变**（92 篇）：[`domains/02_btc_cycle_and_etf.json`](domains/02_btc_cycle_and_etf.json) · [`domains/02_btc_cycle_and_etf.csv`](domains/02_btc_cycle_and_etf.csv)
- `03` **交易所生态、行业博弈与安全**（37 篇）：[`domains/03_exchange_and_crypto.json`](domains/03_exchange_and_crypto.json) · [`domains/03_exchange_and_crypto.csv`](domains/03_exchange_and_crypto.csv)
- `04` **美股半导体、存储与跨市场策略**（65 篇）：[`domains/04_equities_and_storage.json`](domains/04_equities_and_storage.json) · [`domains/04_equities_and_storage.csv`](domains/04_equities_and_storage.csv)
- `05` **AI 大模型、机器人与宏观观察**（385 篇）：[`domains/05_ai_and_macro.json`](domains/05_ai_and_macro.json) · [`domains/05_ai_and_macro.csv`](domains/05_ai_and_macro.csv)
- `06` **币圈故事、自嘲随笔与杂谈**（201 篇）：[`domains/06_stories_and_notes.json`](domains/06_stories_and_notes.json) · [`domains/06_stories_and_notes.csv`](domains/06_stories_and_notes.csv)
