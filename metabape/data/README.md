# Meta 猿 🦍（@Metabape）开源数据目录说明

> 本目录收录 **2,626** 篇经语义分类与复核的本人原创推文（精选 S/A 干货 **961** 篇），按 **6 大板块 · 17 个自然小节** 互斥归档，JSON 与 UTF-8-SIG CSV 100% 一一对应。

## 主表文件
- [`metabape_tweets.json`](metabape_tweets.json) / [`metabape_tweets.csv`](metabape_tweets.csv)：主区分类汇总表（2,626 篇）
- [`metabape_featured.json`](metabape_featured.json) / [`metabape_featured.csv`](metabape_featured.csv)：S/A 级精选干货（961 篇）
- [`metabape_mental_models.json`](metabape_mental_models.json) / [`metabape_mental_models.csv`](metabape_mental_models.csv)：核心原话与导读（6 条）
- [`metabape_articles_full.json`](metabape_articles_full.json)：深度长文完整全文与要点提要（6 篇，共 28,686 字）
- [`ai_rag_index.json`](ai_rag_index.json)：本地全量 RAG 检索索引

## 分板块切片（`domains/`）
- `01` **规则漏洞与 Perp DEX 套利**（361 篇）：[`domains/01_perp_dex_arbitrage.json`](domains/01_perp_dex_arbitrage.json) · [`domains/01_perp_dex_arbitrage.csv`](domains/01_perp_dex_arbitrage.csv)
- `02` **交易所撸毛与积分博弈**（259 篇）：[`domains/02_airdrop_and_points.json`](domains/02_airdrop_and_points.json) · [`domains/02_airdrop_and_points.csv`](domains/02_airdrop_and_points.csv)
- `03` **商业债务与十年实业浮沉**（171 篇）：[`domains/03_commercial_and_debt.json`](domains/03_commercial_and_debt.json) · [`domains/03_commercial_and_debt.csv`](domains/03_commercial_and_debt.csv)
- `04` **社会博弈与人性洞察**（396 篇）：[`domains/04_social_psychology.json`](domains/04_social_psychology.json) · [`domains/04_social_psychology.csv`](domains/04_social_psychology.csv)
- `05` **婚姻家庭与产品实测**（304 篇）：[`domains/05_life_and_products.json`](domains/05_life_and_products.json) · [`domains/05_life_and_products.csv`](domains/05_life_and_products.csv)
- `06` **日常随笔与社区互动**（1,135 篇）：[`domains/06_daily_and_community.json`](domains/06_daily_and_community.json) · [`domains/06_daily_and_community.csv`](domains/06_daily_and_community.csv)
