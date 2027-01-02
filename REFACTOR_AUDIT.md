# Trader-Archives 全仓数据重复与架构体检报告（只读）

> 本报告由 `scripts/audit_repo.py` 的真实输出整理而成，**所有数字均可用下面的命令复现**。
> 本 PR **只新增** `scripts/audit_repo.py` 与 `REFACTOR_AUDIT.md`，不修改、不删除任何已有页面或数据文件。
> 基线口径：统计的是「本 PR 之前」的仓库（脚本自动排除自己的两个交付文件），基于 `origin/main` @ `fac53e86`。

## 0. 复现方式

```bash
python3 scripts/audit_repo.py              # 人类可读报告（约 20 秒，纯标准库，只读）
python3 scripts/audit_repo.py --json       # 机器可读（全部原始数字）
python3 scripts/audit_repo.py --candidates # 清理“候选”清单（只列出，永不删除）
python3 scripts/security_verify.py         # 既有安全门禁，退出码 0
```

交叉验证（独立于脚本的命令，结果与脚本一致）：

| 项目 | 独立命令 | 结果 | 脚本输出 |
| --- | --- | --- | --- |
| 全仓字节数/文件数（不含 .git） | `find . -path ./.git -prune -o -type f -printf '%s\n' \| awk ...` | 2,295,010,176 B / 20,099 个 | 同 |
| 4 个层（tweets / featured / ultra_raw / early_archive）重复 id | 独立 Python 单行统计 | 114,605 条记录，重复 id 额外行 = 0 | 同 |
| banmuxia 的 tweets 与 featured | 规范化 JSON 排序后比较 | 完全相同（仅排序不同） | 同 |

## 1. 一页结论（TL;DR）

| # | 结论 | 关键数字 |
| --- | --- | --- |
| 1 | 仓库 2.14 GiB，**78% 是图片**；“同一批推文”以 6~8 份形态并存 | 图片 1.67 GiB（77.98%）；每条推文平均 4.52 份副本（最多 8 份）；推文正文字节被存了 6.46 倍 |
| 2 | **没有重复 tweet_id**（4 个层、23 个账号、114,605 条全是 0）；上游抓取层只有“噪声”，落盘层基本干净 | raw 层 3.59% 记录被标记（以仅含 @/链接的回复为主），tweets.json 仅 0.08%；真正的落盘问题是“来源不可追溯 / id 命名空间混用 / 少量过期卡片” |
| 3 | 前端基本健康：根 index.html 0 失效链接；全仓只有 **2 处确定性断链**（共 4 个引用）+ 2 张过期卡片 + 901 张疑似孤儿图 | 孤儿图 87,640,802 B（候选，需确认） |
| 4 | 目标结构：单数据源 `data/<slug>/tweets.json` + 共享壳 `assets/shell.{js,css}` + 2KB 存根页；按 12 个小 PR 推进 | 可派生数据 147.91 MiB（6.76%）+ 子站 HTML 26.06 MiB 可被生成/共享取代 |

> ⚠️ **与任务前提的差异（诚实说明）**：任务假设存在“重复 tweet_id / 完全重复文件”。实测：
> - 重复 tweet_id **为 0**（见 §3）；
> - 字节级完全相同的**数据文件**几乎不存在（data 类仅 3 个 2 字节的 `[]` 文件）；重复主要是 **逻辑重复**（同一批记录被改写成多种形态），以及 **图片** 的字节重复；
> - `banmuxia` 的 featured 与 tweets 是**同一批 74 条记录、仅排序不同**（所以 sha256 不同，但规范化后完全相同）。

## 2. 问题 1：存储与文件重复

### 2.1 体量

- 全仓（不含 .git）：**2,295,010,176 B = 2.14 GiB，20,099 个文件**（本地 .git 对象库另有 3.48 GiB，取决于克隆方式，仅供参考）。
- 按类型：jpg 16,603 个 1.55 GiB（72.62%）· json 473 个 294.47 MiB（13.45%）· png 1,950 个 112.93 MiB（5.16%）· csv 222 个 72.02 MiB（3.29%）· pdf 5 个 59.62 MiB（2.72%）· html 33 个 26.91 MiB（1.23%）· md 701 个 13.18 MiB · jsonl 11 个 13.06 MiB。
- 按角色：图片 18,615 个 **1.67 GiB（77.98%）**；其余 22% 是数据与页面。
- 最大目录：metabape 575.16 MiB（26.28%）、coolish 167.19 MiB、tinghu888 163.49 MiB、thankucrypto 114.30 MiB、wallstreet0name 113.77 MiB。

**Top 10 最大文件**

| # | 字节 | 文件 |
| --- | ---: | --- |
| 1 | 50,657,134 | bithuang/bithuang-weibo-screenshots.pdf |
| 2 | 10,149,291 | coolish/trades/data/bitmex/timeline_1h.json |
| 3 | 9,621,553 | fashitony/pdfs/法师Tony_交易员的自我修养_2021钉钉群135页_无水印版.pdf |
| 4 | 9,300,002 | tinghu888/data/tinghu888_tweets.json |
| 5 | 6,137,478 | thankucrypto/data/thankucrypto_tweets_ultra_raw.json |
| 6 | 5,720,928 | coolish/trades/data/hyperliquid/timeline_15m.json |
| 7 | 5,540,584 | thankucrypto/data/platforms/04_binance_square_lives/binance_lives_transcripts_3337_blocks.jsonl |
| 8 | 4,940,557 | kuigas/data/kuigas_tweets_ultra_raw.json |
| 9 | 4,911,851 | kuigas/data/kuigas_tweets.json |
| 10 | 4,896,685 | tinghu888/data/tinghu888_tweets.csv |

### 2.2 字节完全相同的文件（sha256）

**221 组、350 个冗余文件、63,653,474 B（60.70 MiB，占 2.77%）**；跨账号 23,103,444 B，账号内 40,550,030 B。

| 类别 | 冗余文件数 | 冗余字节 | 说明 |
| --- | ---: | ---: | --- |
| image | 342 | 63,299,216 | **99.4%**；其中 `suoha_avatar.*` 共存 29 份（16 份 1,167,787 B + 13 份 399,304 B，冗余 22,308,453 B）；metabape 内部 69 组相同图片冗余 27,985,975 B |
| markdown | 4 | 27,152 | agintender/docs 4 对同内容文章换了编号（122↔130、139↔147、121↔129、140↔148） |
| other | 2 | 327,102 | `lightweight-charts.js` 在 laoemo / thankucrypto / shuangfantian 的 trades/ 下各一份（163,551 B） |
| data | 2 | 4 | 17zxhold / cj / coolish 的 `*_articles_full.json` 都是 2 字节的 `[]` |

### 2.3 内容高度重合（记录级，逐账号）

每个 x 类账号的 `tweets.json` 是基准。以 **0xsun** 为例（同一批 1,659 条推文）：

| 载体 | 字节 | 记录数 | 与 tweets.json 的关系 |
| --- | ---: | ---: | --- |
| data/0xsun_tweets.json | 1,988,321 | 1,659 | 基准 |
| data/domains/*.json（7 个） | 1,988,333 | 1,659 | **100% 划分**：每条恰好落在 1 个板块；与基准只差 12 B |
| data/0xsun_featured.json | 1,142,680 | 687 | 子集（S/A 级），字段全相同 |
| data/*.csv（全部镜像） | 2,984,401 | — | tweets/featured/early/domains 的逐行 CSV 镜像（tweets/featured/early 的 id 集合与 JSON 逐一核对，100% 一致） |
| data/ai_rag_index.json | 760,919 | 1,703 | 1,659 条推文 + 44 条模型/长文 |
| index.html | 1,317,351 | — | 含 FALLBACK_TWEETS（242,966 B / 140 条）+ 374 张静态推文卡片 |
| data/0xsun_tweets_ultra_raw.json | 2,576,952 | 2,695 | 原始抓取（含回复/转推），**被 .gitignore 忽略却已入库** |

→ 0xsun：每条推文平均出现在 **4.68** 份载体里（最多 **7** 份），正文字节被存了 **6.5×**，与“6~7 份同源副本”的判断吻合。

**全仓 23 个 x 类账号**：每条推文平均 3.16~5.89 份副本（均值 4.52，单条最多 6~8 份）；推文正文总计 111,981,249 B，而去重后的 tweets.json 只有 17,341,444 B（**6.46×**，账号间 4.56×~10.70×）。

按“角色”汇总（字节，占全仓）：

| 角色 | 文件数 | 大小 | 占比 | 与基准关系 |
| --- | ---: | ---: | ---: | --- |
| data/*_tweets.json（基准） | 23 | 49.80 MiB | 2.28% | — |
| data/domains/*.json | 143 | 49.80 MiB | 2.28% | **与基准等量（52,219,083 B vs 52,218,843 B）**，纯重新分组 |
| csv mirrors（tweets/featured/domains） | 245 | 72.06 MiB | 3.29% | JSON 的逐行镜像 |
| data/*_featured.json | 23 | 26.05 MiB | 1.19% | tweets.json 的子集（banmuxia 为全集） |
| data/ai_rag_index.json | 23 | 26.80 MiB | 1.22% | 派生检索索引（合计 53,718 条，与 README 一致） |
| index.html（33 个） | 33 | 26.91 MiB | 1.23% | 内嵌 FALLBACK 数据 + 静态卡片 |
| data/*_ultra_raw.json | 15 | 40.91 MiB | 1.87% | 原始层，**被 .gitignore 忽略但已入库**（42,900,713 B） |

> featured + domains + csv 三类派生副本合计 **155,089,659 B = 147.91 MiB = 全仓 6.76%**（加 rag 为 174.71 MiB / 7.98%）。

### 2.4 其他重复/一致性发现

- **.gitignore 与入库自相矛盾**：`*_ultra_raw.json` 在 .gitignore 里，但 15 个文件（42,900,713 B）仍被 git 跟踪；`security_verify.py` 也按文件名跳过它们（即**这批文件从不被密钥扫描**）。
- **docs/ 文章重复**（`--json` 的 `docs_duplicates`）：agintender 324 个 md 中 84 组“同标题不同编号”（额外 1,246,805 B）、215 对近似重复（≥0.9）；tinghu888 15 组（164,672 B）；web3feng 4 组（20,998 B）。agintender 有 `Mon Sep 01_…` 日期命名与 `100_…` 编号命名两套文件名指向同一文章。
- **agintender 有两份 user_info**（`data/user_info.json` 与 `data/agintender_user_info.json`），粉丝数分别为 36,032 与 34,736——已经**发生分叉**。
- **thankucrypto**：`data/platforms/*.jsonl`（13.7 MB，4,448 条）与 tweets.json/featured/domains 并存，页面文案写“3,623 原推”，磁盘文件却是 `x_tweets_curated_3420.jsonl`。

## 3. 问题 2：上游抓取数据质量（逐账号）

口径（脚本内有同样说明）：
- **dupID**：同一 tweet_id 的额外行数；**conf**：重复 id 但正文不一致的 id 数。
- **exTxt / nearTxt**：规范化后（NFKC、去 URL/@、去标点，长度≥8）完全相同 / 近似（长度≥20，4-gram bottom-32 估计 Jaccard ≥ 0.9）的额外条数（不同 id 才计，转推单独统计）。
- **RT**：以 `RT @` 开头或带 retweetedStatus；**empty**：空正文；**lnkOnly**：去掉 URL 与 @ 后无内容；**incompl**：缺 id/正文/日期、日期非法、tweetUrl 与 id 不一致；**foreign**：raw 中 userScreenName ≠ 账号 handle。
- **dirt%** = 被标记的记录数 / 记录数；nonNum（id 非纯数字）与 entity（正文仍是 HTML 转义）只做信息展示，不计入 dirt%。

### 3.1 总览（按层）

| 层 | 账号数 | 记录数 | dupID | exactDup | nearDup | RT | empty | lnkOnly | HTML 转义行 | 被标记 | dirt% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| raw（ultra_raw） | 15 | 47,378 | **0** | 123 | 44 | 102 | 3 | 1,429 | 139 | 1,701 | **3.59%** |
| main（tweets.json） | 23 | 45,646 | **0** | 10 | 8 | 0 | 0 | 20 | 0 | 38 | **0.08%** |
| featured | 23 | 19,770 | 0 | 0 | 4 | 0 | 0 | 0 | 0 | 4 | 0.02% |
| early_archive | 4 | 1,811 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 2 | 0.11% |

另：缺 id/缺正文/缺日期/日期非法/tweetUrl 与 id 不符/foreign 作者记录——**各层均为 0**。

### 3.2 数据最脏的前 10 个账号（按 raw 层 dirt%；无 raw 的 8 个账号用 tweets.json，均为 0%）

| # | 账号 | raw 记录 | 被标记 | dirt% | exTxt | nearTxt | RT | lnkOnly | 落盘 tweets.json 残留 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0xmagnolia | 1,249 | 189 | 15.13% | 3 | 1 | 0 | 185 | 0.47% |
| 2 | 0xsun | 2,695 | 209 | 7.76% | 22 | 1 | 0 | 186 | 0.24% |
| 3 | coolish | 2,581 | 188 | 7.28% | 1 | 2 | 17 | 168 | 0.13% |
| 4 | agintender | 3,277 | 237 | 7.23% | 14 | 13 | 59 | 151 | 0.20% |
| 5 | michael-liu | 5,344 | 234 | 4.38% | 16 | 2 | 0 | 215 | 0.00% |
| 6 | 0xcryptowizard | 1,812 | 73 | 4.03% | 1 | 6 | 9 | 57 | 0.06% |
| 7 | metabape | 3,625 | 114 | 3.14% | 16 | 0 | 3 | 95 | 0.11% |
| 8 | kuigas | 5,299 | 143 | 2.70% | 21 | 7 | 0 | 115 | 0.12% |
| 9 | yourquantguy | 673 | 18 | 2.67% | 3 | 5 | 3 | 7 | 0.27% |
| 10 | thankucrypto | 7,303 | 149 | 2.04% | 15 | 2 | 10 | 122 | 0.28% |

（michael-liu 另有 1 条空正文；wallstreet0name 2 条空正文。完整逐账号×逐层表见脚本输出 §2。）

### 3.3 判断：是上游抓取问题，还是落盘合并问题？

1. **重复 id 不存在**，所以“重复 tweet_id”既不是上游问题也不是落盘问题。
2. **上游抓取（raw）噪声是真实的，但已被落盘层过滤**：raw 里 1,429 条是“只有 @ 或链接”的回复、102 条纯转推、167 条重复/近似重复正文、139 条正文仍是 HTML 转义（`&gt;`、`&amp;`）。这些都是“用户时间线含回复/转推”的 API 特性，不是抓取损坏。落盘 tweets.json 只剩 38 条（0.08%）。
3. **落盘/合并层的真问题**（脚本按规则判为 landing/merge）：
   - **来源不可追溯**：tweets.json 中有 **3,047** 个 id 不在对应 ultra_raw 里（kuigas 382、coolish 361、metabape 288、web3feng 281、xiaomu 252、thankucrypto 213、agintender 208、0xcryptowizard 204、ztzzbtc 195、yourquantguy 140、cj 135、michael-liu 124、wallstreet0name 114、0xsun 78、0xmagnolia 72），说明 tweets.json 合并了另一轮抓取，**ultra_raw 不是它的完整上游，无法一键重建**；反向有 16,927 个 raw id 未进入 tweets.json（被过滤，属正常）。cj 最严重：135/601 = 22.5% 的落盘推文在 raw 里找不到。
   - **清洗口径不可复核**：同 id 正文在 raw/落盘间有差异的 102 条里 101 条仅为 HTML 转义被还原（合理），1 条是真实差异（wallstreet0name）。
   - **id 命名空间混用**：vida_bwe 主表 490 条（`zh-*`、`tg-*`）、featured 141 条、17zxhold / dotyyds1234 / tinghu888 的 early_archive 共 1,220 条（`bsq_*`、`wb_*`、微博）的 `id` 不是 tweet_id；同一字段在不同账号含义不同。
   - **过期静态卡片**：thankucrypto 的 index.html 有 2 张静态卡片的 id 不在 tweets.json。
   - **README“全量”口径无法复核**：README 写的“全量”条数（如 coolish 3,196、0xsun 2,825）均**大于**仓库里的 ultra_raw 行数（2,581、2,695）；另有 8 个账号根本没有 raw 层。“清洗后”条数则 23/23 与 tweets.json 完全一致。
4. 8 个账号（17zxhold、banmuxia、dotyyds1234、fashitony、kking2020、ouyangzhuaibai、tinghu888、vida_bwe）**没有 raw 层**，无法区分上游/落盘，仅能确认落盘层 0% 标记。

## 4. 问题 3：前端与链接 bug

### 4.1 根 index.html（2,673 行，146,701 B）

- 24 个 kol-card（23 个账号 + 1 个“即将上线”占位卡 `card-future`）+ 5 个 monograph-card，覆盖全部 28 个子站目录，**无遗漏、无重复卡片**。
- 失效本地链接 **0**；重复 id 0；失效锚点 0；`target="_blank"` 缺 rel 0；`http://` 链接 0；指向仓库不存在路径的 GitHub 链接 0；内联 base64 仅 12,363 B。
- 已知局限：只做静态解析，JS 运行时拼出的链接无法检查，也不探测外链连通性。

### 4.2 28 个子站（23 个 x 类 + 5 个专题/带单）

**确定性 bug（建议先修，见 PR-2）：**

| 位置 | 问题 | 证据 |
| --- | --- | --- |
| thankucrypto/index.html:1364、:17497 | 下载链接指向 `data/platforms/01_x_twitter/x_tweets_curated_3623.jsonl`，**文件不存在**（实际是 `x_tweets_curated_3420.jsonl`）；同一路径也以 `suoha888.github.io/...` 绝对 URL 形式出现 | 脚本 MISSING / PAGES-LINK |
| tinghu888/index.html:698、:10243 | 链接 `data/tinghu888_early_archive.csv` 不存在（只有 .json） | 脚本 MISSING |
| thankucrypto 静态卡片 | 2 张卡片 id 不在 tweets.json | cross-layer `card!` 列 |

**图片：** 磁盘 18,609 张子站图片，data 文件里 `local_images` 引用 26,112 次（featured/domains 副本重复计数），**缺失引用 0**。反向有 **901 张“孤儿图”（87,640,802 B）**：ouyangzhuaibai 262、17zxhold 186、kking2020 107、fashitony 95、dotyyds1234 81、agintender 52 …；其中 **23 张**（banmuxia 1、fashitony 7、kking2020 9、ouyangzhuaibai 6）对应的推文存在却没链接这些图，可能是“漏链图片”而不是垃圾——**仅为候选，删除前必须人工确认**。

**结构/Schema 不一致：**
- 缺 `docs/`：17zxhold、coolish；缺 `data/README.md`：thankucrypto。
- `tweets.json` 字段集合有 3 种：21 个账号为同一套 22 字段；thankucrypto 多 `content_kind`、`source_platform`（24 字段）；vida_bwe 多 `sourceLabel`（23 字段）。
- `*_ultra_raw.json` 实际有 3 种 schema：12 个为 Twitter API 形态（createdAt/userScreenName…）；cj 为扁平旧形态（date/likes/retweets）；michael-liu、xiaomu 其实是**带评分的二次加工结果**（jev_*/curation_score），名不副实。
- 命名不统一：目录 `michael-liu`（连字符）vs `vida_bwe`（下划线）；`trades/` 子目录在 coolish / thankucrypto / laoemo / shuangfantian 各带一套独立 assets。
- 28 个子站 index.html 合计 28,038,814 B，其中 **19.64%（5,505,795 B）是内嵌 JSON 数据行**（FALLBACK_TWEETS 等），**10.48%（2,937,670 B）是 ≥10 个站完全相同的代码行**；23 个 x 类站点共内嵌 7,018 张静态推文卡片。

## 5. 问题 4：最简重构目标结构与 PR 顺序

### 5.1 目标结构（纯静态、零构建、单数据源 + 共享轻量前端壳）

```text
/
├─ index.html                 # 枢纽页壳（≈ 150 行），由 data/registry.json 渲染卡片；<noscript> 保留静态链接列表
├─ assets/
│   ├─ shell.css              # 28 站共有样式
│   ├─ shell.js               # 共享阅读壳：渲染 volumes/topics/cards、搜索、图片弹窗、RAG 客户端、escHtml / safeHttpUrl
│   └─ lib/lightweight-charts.js    # 现有 3 份相同拷贝 → 1 份
├─ data/
│   ├─ registry.json          # 28 个子站：slug / 名称 / handle / kind(x_archive|dossier|trades) / ai:true|false（承载 STATIC_NO_AI_SLUGS）
│   └─ <slug>/
│       ├─ meta.json          # 现 KOL_META + CJ_AI_CONFIG（systemPrompt 由模板生成）
│       ├─ taxonomy.json      # volumes / domains / topics 定义（现散落在 HTML、domains/ 文件名、README）
│       ├─ tweets.json        # ★唯一事实来源：每条一行；含 tier / domainId / topicId / source / uid（解决 id 命名空间混用）
│       ├─ mental_models.json, articles.json, user_info.json   # user_info 只留 1 份
│       └─ rag.json           # 生成物（确定性），CI 里 --check 校验与 tweets.json 一致
├─ images/<slug>/ + images/shared/   # 共享头像只留 1 份
├─ <slug>/index.html          # ≤ 2 KB 存根：设置 window.TA_SLUG 后加载 ../assets/shell.js
└─ scripts/
    ├─ audit_repo.py          # 本 PR
    ├─ security_verify.py     # 既有（需同步扩展到 shell.js，见下）
    └─ derive.py              # 维护者手动运行：由 tweets.json + taxonomy 生成 featured/domains/csv/rag；--check 供 CI 对账（不是站点构建步骤）
```

设计要点：
- **featured / domains / 板块切片都由 tweets.json 的字段在浏览器里过滤得到**，不再各存一份；CSV 与板块切片作为“导出物”由 `derive.py` 生成并发布（Release 资产或按需生成），不再占据主分支。导出器必须沿用 CWE-1236 公式中和规则。
- **站点 URL 不变**（`/<slug>/`），hub 与外部链接继续有效。
- 零框架：`shell.js` 是普通脚本，`script-src 'self' 'unsafe-inline'` 的 CSP 无需放宽。
- **安全门禁必须随之演进而不是被绕过**：`security_verify.py` 目前逐个子站 HTML 检查 escHtml 单引号转义、safeHttpUrl、`<untrusted_archive_excerpts>`、noopener；代码搬进 `shell.js` 后，**同一批断言必须同步迁移到对 shell.js 的检查**，并保留 `STATIC_NO_AI_SLUGS` 站点“不得包含 AI 代码路径”的约束（由 registry 的 `ai:false` 驱动，并有测试覆盖）。

### 5.2 可回收体量上界（均为审计数字，尚未执行；项目间有重叠，不可简单相加）

| 项目 | 体量 | 前提 |
| --- | ---: | --- |
| featured.json + domains/*.json + csv 镜像 | 147.91 MiB（6.76%） | PR-3 证明可无损重建后 |
| 子站 index.html → 存根 | 约 26.06 MiB（23 个 x 类页合计 27,329,285 B） | 共享壳上线后 |
| rag 索引（改为确定性生成物） | 26.80 MiB | 可保留提交，仅 CI 对账 |
| 字节相同的图片 | 60.37 MiB（63,299,216 B） | 需确认；共享头像先行 |
| 孤儿图候选 | 83.58 MiB（87,640,802 B） | **需逐账号确认**，含 23 张可能“漏链” |
| 已入库的 *_ultra_raw.json | 40.91 MiB | **需确认**去向（Release/LFS/保留） |

> ⚠️ .git 对象库约 3.48 GiB：从 HEAD 删文件不会缩小克隆体积；是否改写历史是独立决定（SECURITY.md 已有 git filter-repo 预案），本报告**不建议**在重构 PR 中做。

### 5.3 拆分后的 PR 顺序（每个 PR 只做一件事，均需 `security_verify.py` 全绿）

| PR | 目标 | 验收 |
| --- | --- | --- |
| 1（本 PR） | 只读审计脚本 + 报告 | 两个脚本退出码 0；git diff 仅 2 个新增文件 |
| 2 | 只修确定性 bug：thankucrypto 的 3,623/3,420 链接与文案、tinghu888 的 early_archive.csv 链接、thankucrypto 2 张过期卡、agintender 两份 user_info 合一 | 再跑 audit：MISSING = 0、card! = 0 |
| 3 | `scripts/derive.py` + `--check`：证明 featured/domains/csv/rag 可由 tweets.json + taxonomy 逐字节/规范化重建；补 `source`/`uid` 字段方案；**不删任何文件** | 23 站全部 check 通过；CSV 公式中和断言 |
| 4 | 共享壳原型 + **2 个试点子站**（建议 banmuxia：74 条、featured==tweets；kking2020：274 条、无 raw/early/trades） | 试点页渲染的卡片 id 集合、专题数、搜索/AI 行为与旧页 DOM 对比一致；security_verify 已迁移断言到 shell.js |
| 5 | 试点站去掉自己的 featured/domains/csv 副本（改为 derive 导出） | 试点站数据目录只剩单数据源；体积 before/after 记录 |
| 6–8 | 其余 21 个 x 类站按 schema 分 3 批迁移（21 站同构先行；vida_bwe / thankucrypto / tinghu888 因 id 命名空间与多源单独一批） | 每批跑 audit：copies/id 趋近 1~2、security_verify 绿 |
| 9 | 枢纽页改为 registry 驱动（2,673 行 → ≈150 行），保留 noscript 链接 | 28 个 slug 全覆盖、0 失效链接 |
| 10 | 5 个专题/带单站（bithuang、feizhai、bitlanglang、laoemo、shuangfantian）接入共享壳（保持 ai:false 静态约束） | STATIC_NO_AI_SLUGS 断言通过 |
| 11 | 图片：共享头像合并（29 → 1~2 份）；随后按 `--candidates` 清单**在你确认后**逐账号处理字节相同图与孤儿图 | PR 描述附清单，确认后才删 |
| 12 | *_ultra_raw.json 去向（Release/LFS/保留）与 .gitignore 对齐；docs/ 重复文章处理（agintender 为主） | 先出清单，确认后执行 |

### 5.4 需要你确认的决策

1. 15 个已入库的 `*_ultra_raw.json`（42,900,713 B）：保留、移到 Release/LFS，还是继续放在仓库但从 .gitignore 里去掉矛盾规则？（它们目前也不会被密钥扫描覆盖。）
2. 901 张孤儿图候选与 350 个字节重复文件：是否同意在 PR 11 之后按账号逐个清理？完整清单：`python3 scripts/audit_repo.py --candidates`。
3. CSV/板块切片是否可以从主分支移出，改为生成物发布？（影响 README 中的“开源数据”链接口径。）
4. thankucrypto 页面文案“3,623 原推”与 jsonl 文件 3,420 条的口径，以哪个为准？

## 6. 方法与局限

- 全部统计只读文件系统与 `git ls-files -ci`、`git count-objects -v`；不联网、不写文件。
- 近似重复用 4-gram bottom-32 估计的 Jaccard≥0.9，是估计值，可能漏报极短文本（<20 规范化字符不参与近似判断）。
- “孤儿图”＝文件名未出现在该账号目录的任何 html/json/jsonl/csv/md/js/txt 中；JS 运行时拼接的文件名无法识别（已抽查 5 个账号，未发现 JS 拼接图片路径的写法）。
- 链接检查只覆盖静态 HTML 属性、KOL_META/CJ_AI_CONFIG 里的本地路径、`fetch('…')` 字面量与指向本仓库的 GitHub/Pages 绝对 URL。
