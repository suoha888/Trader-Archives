#!/usr/bin/env python3
"""Real-time-call scoring harness.

Scores trader speech price pins (realtime_during_live) from the Binance Square
live archive against the real historical K-lines shipped in the same archive.
Direction of each call is read from the verbatim quote with a per-symbol
sentence extractor (v2): the sentence mentioning the pinned symbol (or its
Chinese alias) is classified, so a multi-symbol quote cannot bleed direction
across pins. Past-tense trade recounts are excluded. Pins are then deduped to
the FIRST call per symbol per session (per-session correlation fix), and the
matched sentence is kept in the output for spot-checking.

Usage: python3 score_calls.py [--json OUT.json] [--keep-duplicates]
Data: binance_lives_slices_1337_pure.jsonl + thankucrypto_binance_klines.json
      (suoha888/Trader-Archives, thankucrypto compartment 04)
"""
import json, re, argparse
from pathlib import Path

HERE = Path(__file__).parent

SYMBOL_ALIASES = {
    "BTC": ["BTC", "比特币", "大饼"],
    "ETH": ["ETH", "以太"],
    "SOL": ["SOL", "索拉"],
    "XRP": ["XRP", "瑞波"],
    "DOGE": ["DOGE", "狗狗"],
    "BNB": ["BNB"],
    "XAU": ["黄金", "XAU", "金"],
}
BULL = ["做多", "开多", "看涨", "看多", "抄底", "买入", "加仓", "多单"]
BEAR = ["做空", "开空", "看跌", "看空", "空单", "卖出", "减仓", "出货"]
# Past-tense / recount markers: the sentence reports a trade already taken.
PAST = ["昨天", "昨晚", "凌晨", "已经空", "已经多", "空到了", "多到了", "跑了",
        "开了单", "开仓价", "亏了", "赚回"]


def split_sentences(quote: str):
    return re.split(r"[。！？!?；;\n]+", quote)


def sentences_for_symbol(quote: str, symbol: str):
    """Sentences that mention the symbol or its alias; falls back to the whole
    quote only if the symbol appears nowhere (pin likely covers whole quote)."""
    aliases = SYMBOL_ALIASES.get(symbol, [symbol])
    hits = [s for s in split_sentences(quote)
            if any(a.lower() in s.lower() for a in aliases)]
    return hits or split_sentences(quote)


def classify(sentences) -> str:
    votes = {"bull": 0, "bear": 0}
    for s in sentences:
        low = s.lower()
        if any(w in low for w in PAST):
            continue  # recount of an old trade, not a live call
        if any(w in low for w in BULL) and not any(w in low for w in BEAR):
            votes["bull"] += 1
        elif any(w in low for w in BEAR) and not any(w in low for w in BULL):
            votes["bear"] += 1
    if votes["bull"] and not votes["bear"]:
        return "bull"
    if votes["bear"] and not votes["bull"]:
        return "bear"
    return "neutral"


def forward_ret(candles, t0, price, horizon_s):
    """Pct change from speak_price to close of first candle whose open time is
    >= t0 + horizon_s. None if the series ends before the horizon."""
    for c in candles:
        if c[0] >= t0 + horizon_s:
            return (c[4] - price) / price * 100.0
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json")
    ap.add_argument("--keep-duplicates", action="store_true",
                    help="score every pin, not just the first per symbol/session")
    args = ap.parse_args()

    slices = [json.loads(l) for l in open(HERE / "binance_lives_slices_1337_pure.jsonl")]
    klines = json.load(open(HERE / "thankucrypto_binance_klines.json"))["charts"]

    records, seen = [], set()
    for s in slices:
        session = s["contentId"]  # one live session == one contentId
        for p in sorted(s.get("realtime_pins", []),
                        key=lambda p: p["candle_time_s"]):
            if not p.get("kline_available") or p.get("speak_price") in (None, 0):
                continue
            chart = klines.get(p["kline_key"])
            if not chart:
                continue
            if not args.keep_duplicates:
                key = (session, p["symbol"])
                if key in seen:
                    continue
                seen.add(key)
            candles = chart["c"]
            t0 = p["candle_time_s"]
            if not any(c[0] >= t0 for c in candles):
                continue
            sents = sentences_for_symbol(s["verbatim_quote"], p["symbol"])
            rec = {
                "slice_id": s["slice_id"], "session": session,
                "date": s["date_cn"], "ts": s["ts"],
                "symbol": p["symbol"], "interval": chart["interval"],
                "speak_price": p["speak_price"], "direction": classify(sents),
                "matched_sentence": sents[0][:100] if sents else "",
            }
            for h, hs in (("1h", 3600), ("4h", 4 * 3600), ("24h", 24 * 3600)):
                r = forward_ret(candles, t0, p["speak_price"], hs)
                rec[f"fwd_{h}_pct"] = round(r, 3) if r is not None else None
            records.append(rec)

    print(f"scored {len(records)} pins across "
          f"{len({r['session'] for r in records})} sessions, "
          f"{len({r['symbol'] for r in records})} symbols")

    for d in ("bull", "bear"):
        sub = [r for r in records if r["direction"] == d]
        for h in ("1h", "4h", "24h"):
            rets = [r[f"fwd_{h}_pct"] for r in sub if r[f"fwd_{h}_pct"] is not None]
            if not rets:
                continue
            hit = sum(1 for x in rets if (x > 0 if d == "bull" else x < 0))
            avg = sum(rets) / len(rets)
            med = sorted(rets)[len(rets) // 2]
            print(f"{d:5} n={len(rets):4} fwd_{h}: hit={hit/len(rets)*100:5.1f}% "
                  f"avg={avg:+.2f}% med={med:+.2f}%")

    neutral = sum(1 for r in records if r["direction"] == "neutral")
    print(f"(direction: bull/bear {len(records)-neutral}, neutral {neutral})")

    if args.json:
        json.dump(records, open(args.json, "w"), ensure_ascii=False, indent=1)
        print(f"wrote {args.json}")


if __name__ == "__main__":
    main()
