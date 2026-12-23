# 2个月，我在 edgeX 撸了一辆帕拉梅拉(上) | How I Made $200k with edgeX in 60 Days (Part I)

- **Author**: yourQuantGuy (@yourQuantGuy)
- **Authorship**: 本人实测
- **Date**: 2025-11-11
- **URL**: https://x.com/yourQuantGuy/status/1988178533936468077

---

Scroll down for the English version.
毫不避讳地说，是的，这是一篇“嘴撸”，但这也是我到目前为止分享过的最硬、技术细节最多的一篇 干货，文中所有的叙述以及技术分享都是 100% 的真实。这篇分享分为“上”和“下”两部分，今天这一部分主要介绍大致的背景，以及 @edgeX_exchange 在各方面所提供的优势；第二篇则会详细分享技术层面的细节。
一。开始
在聊 edgeX 之前，我想先简单聊聊“程序化交易”这件事。
我的启蒙来自一篇 Medium 上的水文。大约十年前，我在纽约早高峰的地铁上刷到一篇文章，标题大概是：
“How I Made a Million Trading Crypto with a Bot.”
我不知道作者有没有真的赚到一百万美元，但那确实是一篇水文——除了模糊介绍了一些背景，还配了一张向右上角延伸的 PnL 图表，几乎没有任何干货。
但那篇文章依然给了我启发：我在金融行业工作，我会写代码，那我为什么从没尝试过程序化交易呢？
于是我试了，不出意料地失败了。工作太忙，我很快就放下了。
现在回头看，失败的原因主要有：
过于急躁，没有系统地学习整个领域；
对领域认知不足，尝试了超出自身能力范围的事；
对自己了解不够，没有找到最适合自己的那个方向。
几年后，在工作中积累了一些相关经验，也对自己有了更清晰的认识，我决定重新开始尝试。这是比起第一次尝试时我获得的一些非常重要的新的认知：
我是一个“缺乏自信” (under confident) 的人，但一个好的 trader 往往需要“过分自信” (over confident)；
我以为通过程序化交易能克服“缺乏自信”的短板，但事实是，即使交易完全由程序执行，我仍然难以摆脱对亏损的担心，以及想要手动干预的冲动；
我意识到，加密货币的程序化交易中，有一个极为重要的分支: 套利。
这一次，我试了，而且我成功了，于是开启了套利之路。
二。edgeX
我接触 edgeX 的时间并不早，直到八月底才正式开始在 edgeX 上交易。主要原因是 edgeX 的 API 曾暂停过一段时间，直到八月才重新开放。
拿到 API 白名单的当天，我就立刻开始做程序化跨所价差套利。之所以选择价差套利，是因为这是最简单的程序化套利方式：只需要选定两个交易所，在价差大时开仓、价差小时平仓。交易逻辑不涉及复杂算法，代码结构也很简单，短时间内就能写好并启动。
起初我最担心的是 edgeX 的订单簿流动性和深度——因为这直接决定了套利的可行性、收益率以及空间：
流动性决定套利收益率：当价差出现时，如果订单无法成交，就会错失盈利机会；当流动性充足，每个订单都能及时成交时，资金利用率才能最大化。
订单簿深度决定套利空间：若深度太薄，一个订单的滑点就可能把价差打回；而如果深度足够大，滑点几乎可以忽略。
幸运的是，edgeX 的表现远超预期。
三。天时地利人和
经常有朋友对我说：“要是你早一点在 edgeX 上交易，拿到的积分数量会非常夸张。”
其实也未必。我是一个风险偏好极低的人，不会为了积分去刻意“磨损”，也几乎从不做主动的合约交易。所以，这个“如果”并不存在。
八月底与 edgeX 的相遇，大概就是天时地利人和的结果。
那时，edgeX 的周交易量刚突破 150 亿美元，相比如今每周五百多亿也许不算什么，但对套利来说，这已经足够支撑稳定的流动性。订单簿的深度自七月起就表现优异，因此在前期测试中完全不是担忧点。
两周测试后，套利程序已经可以稳定无间断运行。我也写了一些辅助工具，简单分享如下：
实时监测服务器状况 —— 因为价差套利最怕的就是交易所宕机导致仓位对冲失衡；
实时监控仓位数据 —— 包括数量、金额、清算价等；
记录订单簿变化 —— 便于通过历史数据回测和优化策略；
自建 Telegram 机器人 —— 可快速查看收益、历史交易、仓位情况，并提供应急指令。
一切都非常顺利。
四。危机
最担心的事还是来了。
在 10 月 11 日的暴跌 中，几乎所有的 perp DEX 都受到影响，不是宕机，就是交易无法执行。
幸运的是，edgeX 并没有受到任何影响。即使套利另一侧的服务器宕机，我依然能及时管理 edgeX 上的仓位，避免了损失。
这次暴跌让我更坚定了对 edgeX 的信心，也让我敢于进一步加大资金和仓位。当然，我也重新审视了潜在风险，而 edgeX 恰好在各方面都有优秀的应对：
极端行情下的存取款速度：edgeX 的存取款速度非常快，几乎都是秒到，我个人从未遇到问题。这保证了能在极端行情中及时调整保证金，防止被动清算。
即时的仓位管理：虽然我有 Telegram bot，但它在紧急情况下无法完成所有操作，而 edgeX 的 iOS App 恰好补足了这点，让我可以随时在手机上手动干预。必须强调，edgeX 的移动端使用体验真的非常好。
交易所的稳定性以及对事故的处理：edgeX 的客服一直都做的很好，对社区非常负责。即使在过去曾出现过短暂宕机，他们也为受影响的用户提供了 120% 赔付 —— 这是其他任何交易所都没有做到的。这种积极、负责的态度，很大程度上支撑了我加大资金和仓位的决定。
五。收益
标题并没有夸张，甚至略微保守。我从 edgeX 获得的实际到手收益大约是 20万u，不是积分的潜在价值，而是账户里真实的余额。
收益主要来自两部分：
套利收益 | 约 10 万美元
根据市场波动不同，每天的年化收益在 15%–400% 之间。自八月底以来，平均年化约 90%。随着 edgeX 市场逐渐成熟、活跃，近期年化也在逐步回落。
卖出部分积分的收益 | 约 8 万美元华尔街有句老话：
“Nobody ever got hurt taking some profit.”
我卖出一部分 edgeX 积分，并不是因为不看好，而是出于我极低的风险偏好。当看到大额浮盈时，部分兑现是让我最舒服的选择。
除去已卖出的积分外，我仍持有不少 edgeX 积分，也非常期待它们在未来兑换成百万级空投的那一天。
在这里要特别感谢那三位购买我积分、在单押情况下依然无条件信任我的朋友。即使最终积分的价值达到 1000U/分，我都会如约交付。
此外，还有一小部分收益来自 eLP 金库 和 邀请返佣，但占比不足 10%。
六。最后
价差套利并不复杂，真正的考验在于交易所本身。而 edgeX 恰好满足了所有关键条件：
充足的流动性，确保快速成交；
足够的订单簿深度，提供套利空间；
稳定的服务器，保障订单执行；
便捷的手机 App，应对突发行情；
积极、负责的客服，及时解决问题。


在下篇，我会详细分享技术层面的内容——包括云服务器架构搭建、数据采集与分析、参数调优，以及过程中遇到的各种挑战与解决方案。
下篇链接：
 
————————————————————————
This article is divided into two parts — “Part I” and “Part II.” Today’s section mainly covers the background story and the advantages that @edgeX_exchange offers from different perspectives. In the part II, I’ll dive into the technical details behind everything.
I. The Beginning
Before talking about edgeX, I’d like to briefly touch on algorithmic trading itself.
My first inspiration came from a random post I read on Medium about ten years ago, during a morning commute on the NYC subway. The title was something like:
“How I Made a Million Trading Crypto with a Bot”
I don’t know if the author really made a million dollars — it was clearly a clickbait article with little substance: a vague background story, a PnL chart pointing upward, and no real content.
Still, it inspired me.
I thought: I work in finance. I can code. Why have I never tried algorithmic trading myself?
So I tried — and, predictably, I failed.
Work was busy, and I soon gave up.
Looking back now, the reasons for failure were simple:
I rushed in without learning the field properly.
I overestimated my abilities and tried things beyond my skill set.
I didn’t understand myself well enough to find the niche that truly fit me.
A few years later, after gaining more experience, I decided to try again — this time better prepared. Here’s what I had learned by then:
I’m a naturally under confident — while a good trader often needs overconfidence.
I hoped algorithmic trading would help me overcome my lack of confidence, but even when everything was automated, I still couldn’t fully shake off the fear of losing money or the impulse to intervene manually.
I discovered one of the most important aspects of crypto algorithmic trading: arbitrage.
This time, I tried again — and this time, I succeeded.
II. edgeX
I didn’t start using edgeX very early — not until late August, actually.
The main reason was that edgeX’s API had been temporarily paused and only reopened in August.
Once I got on the API whitelist at the end of August, I immediately began cross-exchange spread arbitrage.
I chose spread arbitrage because it’s the simplest form of algorithmic trading:
you pick two exchanges, open positions when the spread widens, and close them when it narrows.
The trading logic doesn’t require advanced algorithms, and the code is straightforward enough to get up and running in no time.
At first, my biggest concern was edgeX’s order book liquidity and depth, because these directly determine the profitability and feasibility of arbitrage:
Liquidity determines profitability: when spreads appear, if your orders don’t get filled, you miss profit opportunities. The higher the fill rate, the higher your capital efficiency.
Depth determines arbitrage potential: if the order book is thin, slippage can instantly erase your spread; but with deeper books, slippage becomes negligible.
Fortunately, edgeX exceeded my expectations.
III. Timing, Conditions, and Luck
Friends often tell me, “If only you had started trading on edgeX earlier, you’d have earned an insane amount of points.”
That’s not entirely true. I’m very risk-averse — I don’t deliberately grind for points, nor do I take directional positions. So there’s really no such “if only” for me.
My encounter with edgeX in late August was simply perfect timing.
At that time, edgeX’s weekly trading volume had just surpassed $15 billion — not much compared to the current $60+ billion per week, but enough to ensure the liquidity required for arbitrage.
Order book depth had also been excellent since July, so that was never a concern.
After two weeks of testing, my arbitrage bot was running smoothly 24/7, and I built a few helpful tools along the way:
Real-time server monitoring — since the biggest risk in arbitrage is exchange outages that cause unhedged exposure.
Real-time position tracking — quantities, notional values, liquidation prices, etc.
Order book change logging — to analyze historical data and fine-tune strategies.
A Telegram bot — to quickly check profits, trade history, open positions, and handle emergency commands.
Everything worked perfectly.
IV. Crisis
Then came what I had feared most.
During the October 11 market crash, nearly all perpetual DEXs were affected — either going completely offline or becoming unresponsive.
Fortunately, edgeX stayed fully functional.
Even though the other side of my arbitrage setup went down, I was still able to manage my edgeX positions in time and avoided any losses.
This reliability — stable servers and fast response — gave me even more confidence in edgeX.
I scaled up my capital and position sizes, but also re-evaluated the risks.
And it turned out, edgeX had solid answers for every concern I had:
Deposit and withdrawal speed in extreme markets: edgeX’s deposits and withdrawals are extremely fast — usually near-instant. I’ve never experienced delays, which allows timely margin adjustments and prevents liquidation risks.
Instant position management: While my Telegram bot handles most operations, it can’t do everything during emergencies. The edgeX iOS app perfectly fills that gap — letting me take manual actions anytime. (I have to say, the mobile app is genuinely excellent.)
Losses caused by exchange issues: edgeX’s customer support has always been outstanding. In previous incidents, they even compensated affected users 120%, something I’ve never seen any other exchange do. That proactive attitude completely eliminated my remaining concerns.
V. The Results
My total realized profit from edgeX is around $200,000 USDT — actual cash, not just the notional value of points.
The income mainly comes from two parts:
Arbitrage profits — about $100K
Depending on market volatility, my annualized return ranged from 15% to 400%. From late August until now, the average has been around 90% annualized. As edgeX grows more mature and active, the annualized yield has been gradually decreasing and stabilizing.
Selling points — about $80K
There’s a saying on Wall Street: “Nobody ever got hurt taking some profit.” I sold a portion of my edgeX points not because I was bearish, but because, as I mentioned, I’m very risk-averse. When I see a large unrealized profit in front of me, locking in part of it feels like the most comfortable decision. 

Excluding the points I sold, I still hold several thousand edgeX points — and I’m genuinely looking forward to the day they convert into tokens worth seven figures. Special thanks to the three friends who bought my points and trusted me unconditionally. Even if the final airdrop reaches $1000 per point, I’ll deliver exactly as promised.
Additionally, a small portion of my earnings came from eLP vault yield and referral rebates, though these make up less than 10% of the total.
VI. Wrapping Up
Spread arbitrage isn’t complex — most of the challenge lies in the exchange itself.
And edgeX happens to meet all the key requirements:
Sufficient liquidity for instant execution
Deep order books to support arbitrage space
Stable servers ensuring order reliability
A convenient mobile app for fast reactions
Responsive customer support for issue resolution

If you think this article is too high-level, stay tuned for Part II, where I’ll share the technical side — including cloud server architecture, data collection and analysis, parameter tuning, and the many challenges (and solutions) I’ve encountered along the way.
Here's the second part:
