#!/usr/bin/env python3
"""Update coolish/trades Hyperliquid public snapshot & baseline (zero-auth).

Queries https://api.hyperliquid.xyz/info for Wei Paul (@coolish)'s public
Hyperliquid address and updates:
  - coolish/trades/data/hyperliquid/baseline.json  (exact compact schema)
  - coolish/trades/data/hyperliquid/live_snapshot.json
  - coolish/trades/data/manifest.json  (hyperliquid section only)

Designed to run safely both locally and from GitHub Actions (stdlib only).
BitMEX history (coolish/trades/data/bitmex/) is preserved untouched because
its upstream archive (bwjoke/BTC-Trading-Since-2020) is a final snapshot.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

HL_USER = "0xdae4df7207feb3b350e4284c8efe5f7dac37f637"
HL_INFO_URL = "https://api.hyperliquid.xyz/info"
MAX_RESPONSE_BYTES = 10 * 1024 * 1024
_SAFE_TOKEN_RE = re.compile(r"^[A-Za-z0-9_.:/ -]{0,64}$")


def _safe_float(val, default: float = 0.0) -> float:
    try:
        num = float(val)
    except (TypeError, ValueError):
        return default
    return num if math.isfinite(num) else default


def _safe_label(val, max_len: int = 48) -> str:
    s = str(val or "").strip()[:max_len]
    return s if _SAFE_TOKEN_RE.fullmatch(s) else re.sub(r"[^A-Za-z0-9_.:/ -]", "", s)


def _sanitize_open_order(o: dict) -> dict | None:
    if not isinstance(o, dict):
        return None
    coin = _safe_label(o.get("coin"), 20)
    if not coin:
        return None
    return {
        "coin": coin,
        "oid": int(o.get("oid") or 0),
        "side": "B" if str(o.get("side") or "") == "B" else "A",
        "limitPx": round(_safe_float(o.get("limitPx")), 6),
        "sz": round(_safe_float(o.get("sz")), 8),
        "origSz": round(_safe_float(o.get("origSz") or o.get("sz")), 8),
        "timestamp": int(o.get("timestamp") or 0),
        "reduceOnly": bool(o.get("reduceOnly", False)),
    }

REPO_ROOT = Path(__file__).resolve().parent.parent
HL_DIR = REPO_ROOT / "coolish" / "trades" / "data" / "hyperliquid"
BASELINE_PATH = HL_DIR / "baseline.json"
LIVE_PATH = HL_DIR / "live_snapshot.json"
MANIFEST_PATH = REPO_ROOT / "coolish" / "trades" / "data" / "manifest.json"


def hl_post(payload: dict, retries: int = 3, timeout: int = 25):
    if not HL_INFO_URL.startswith("https://api.hyperliquid.xyz/"):
        raise ValueError(f"Disallowed Hyperliquid endpoint: {HL_INFO_URL}")
    data = json.dumps(payload).encode("utf-8")
    for attempt in range(retries):
        req = urllib.request.Request(
            HL_INFO_URL,
            data=data,
            headers={"Content-Type": "application/json", "User-Agent": "TraderArchives-HL-Updater/1.0"},
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read(MAX_RESPONSE_BYTES + 1)
                if len(raw) > MAX_RESPONSE_BYTES:
                    raise ValueError(f"Upstream Hyperliquid payload exceeded {MAX_RESPONSE_BYTES} bytes")
                return json.loads(raw.decode("utf-8"))
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError("unreachable")


def fetch_paginated_by_time(req_type: str, start_ms: int, end_ms: int) -> list[dict]:
    """Fetch Hyperliquid time-window endpoints without missing rows (500/2000 caps)."""
    out: list[dict] = []
    seen: set[tuple] = set()
    cur = start_ms
    for _ in range(40):
        batch = hl_post({"type": req_type, "user": HL_USER, "startTime": cur, "endTime": end_ms})
        if not isinstance(batch, list) or not batch:
            break
        added = 0
        max_t = cur
        for item in batch:
            t = int(item.get("time") or 0)
            if t > max_t:
                max_t = t
            key = (t, item.get("hash") or "", item.get("tid") or "", json.dumps(item.get("delta"), sort_keys=True) if "delta" in item else "")
            if key not in seen:
                seen.add(key)
                out.append(item)
                added += 1
        if len(batch) < 500 or added == 0 or max_t >= end_ms:
            break
        cur = max_t + 1
        time.sleep(0.25)
    return out


def build_orders_compact(existing_orders: list, hist_orders: list[dict], open_orders: list[dict], now_ms: int) -> list:
    # Keep existing orders keyed by oid; update with latest lifecycle status
    by_oid: dict[int, list] = {}
    for row in existing_orders:
        if isinstance(row, list) and len(row) >= 10:
            by_oid[int(row[0])] = list(row)

    # Track per-oid earliest open timestamp & latest status
    open_ts_map: dict[int, int] = {}
    latest_map: dict[int, tuple[int, dict]] = {}
    for item in hist_orders:
        o = item.get("order") or {}
        if o.get("coin") != "BTC":
            continue
        oid = int(o.get("oid") or 0)
        ts = int(item.get("statusTimestamp") or o.get("timestamp") or 0)
        ot = int(o.get("timestamp") or ts)
        if oid not in open_ts_map or (ot and ot < open_ts_map[oid]):
            open_ts_map[oid] = ot
        if oid not in latest_map or ts >= latest_map[oid][0]:
            latest_map[oid] = (ts, item)

    open_oids = {int(o["oid"]) for o in open_orders if o.get("coin") == "BTC"}
    for oid, (status_ts, item) in latest_map.items():
        o = item.get("order") or {}
        st = str(item.get("status") or "").lower()
        if oid in open_oids or st == "open":
            st_code = 3
        elif st == "filled":
            st_code = 0
        elif "reject" in st:
            st_code = 2
        else:
            st_code = 1
        side_code = 0 if o.get("side") == "B" else 1
        orig_sz = float(o.get("origSz") or o.get("sz") or 0.0)
        rem_sz = float(o.get("sz") or 0.0)
        row = [
            oid,
            side_code,
            float(o.get("limitPx") or 0.0),
            orig_sz,
            rem_sz,
            st_code,
            open_ts_map.get(oid, int(o.get("timestamp") or status_ts)),
            status_ts,
            0,
            0,
        ]
        by_oid[oid] = row

    # Ensure currently open orders are marked open (code 3)
    for o in open_orders:
        if o.get("coin") != "BTC":
            continue
        oid = int(o["oid"])
        if oid in by_oid:
            by_oid[oid][5] = 3
            by_oid[oid][4] = float(o.get("sz") or by_oid[oid][4])
            by_oid[oid][7] = max(int(by_oid[oid][7]), now_ms)
        else:
            by_oid[oid] = [
                oid,
                0 if o.get("side") == "B" else 1,
                float(o.get("limitPx") or 0.0),
                float(o.get("origSz") or o.get("sz") or 0.0),
                float(o.get("sz") or 0.0),
                3,
                int(o.get("timestamp") or now_ms),
                now_ms,
                0,
                0,
            ]

    return sorted(by_oid.values(), key=lambda r: (r[6], r[0]))


def main() -> int:
    parser = argparse.ArgumentParser(description="Update coolish/trades Hyperliquid snapshot")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--only-if-material", action="store_true", help="Exit 0 with no baseline write if fills/pos/openOrders unchanged (live_snapshot always refreshed)")
    args = parser.parse_args()

    now_dt = datetime.now(timezone.utc)
    now_ms = int(now_dt.timestamp() * 1000)
    now_iso = now_dt.strftime("%Y-%m-%dT%H:%M:%S.%fZ")

    base = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    old_summary = base.get("summary") or {}

    ch = hl_post({"type": "clearinghouseState", "user": HL_USER})
    open_orders = hl_post({"type": "openOrders", "user": HL_USER})
    hist_orders = hl_post({"type": "historicalOrders", "user": HL_USER})
    fills_raw = hl_post({"type": "userFills", "user": HL_USER})

    # Incremental funding & ledger since last recorded timestamps (with 1h overlap)
    existing_funding = base.get("funding") or []
    f_start = max(1763200000000, int(existing_funding[-1]["time"]) - 3_600_000) if existing_funding else 1763200000000
    new_funding_raw = fetch_paginated_by_time("userFunding", f_start, now_ms)

    existing_ledger = base.get("ledger") or []
    l_start = max(1763200000000, int(existing_ledger[-1]["time"]) - 3_600_000) if existing_ledger else 1763200000000
    new_ledger_raw = fetch_paginated_by_time("userNonFundingLedgerUpdates", l_start, now_ms)

    # Merge fills by tid
    fills_by_tid = {int(f["tid"]): f for f in (base.get("fills") or []) if "tid" in f}
    for f in (fills_raw or []):
        if f.get("coin") != "BTC":
            continue
        tid = int(f["tid"])
        sz = float(f["sz"])
        side = str(f["side"])
        start_pos = float(f.get("startPosition") or 0.0)
        pos_after = round(start_pos + (sz if side == "B" else -sz), 8)
        fills_by_tid[tid] = {
            "tid": tid,
            "oid": int(f["oid"]),
            "time": int(f["time"]),
            "side": "B" if side == "B" else "A",
            "px": _safe_float(f["px"]),
            "sz": _safe_float(sz),
            "closedPnl": _safe_float(f.get("closedPnl") or 0.0),
            "fee": _safe_float(f.get("fee") or 0.0),
            "crossed": bool(f.get("crossed")),
            "dir": _safe_label(f.get("dir"), 32),
            "posAfter": pos_after,
        }
    merged_fills = sorted(fills_by_tid.values(), key=lambda x: (x["time"], x["tid"]))

    # Merge funding by timestamp
    funding_by_t = {int(x["time"]): float(x["usdc"]) for x in existing_funding}
    for item in new_funding_raw:
        d = item.get("delta") or {}
        if d.get("type") == "funding" and d.get("coin") == "BTC":
            funding_by_t[int(item["time"])] = float(d.get("usdc") or 0.0)
    merged_funding = [{"time": t, "usdc": u} for t, u in sorted(funding_by_t.items())]

    # Merge ledger by (time, type, usdc)
    ledger_map = {(int(x["time"]), str(x["type"]), round(float(x["usdc"]), 6)): x for x in existing_ledger}
    for item in new_ledger_raw:
        d = item.get("delta") or {}
        typ = _safe_label(d.get("type"), 32)
        usdc = _safe_float(d.get("usdc") or 0.0)
        if typ:
            k = (int(item["time"]), typ, round(usdc, 6))
            ledger_map[k] = {"time": int(item["time"]), "type": typ, "usdc": usdc}
    merged_ledger = sorted(ledger_map.values(), key=lambda x: x["time"])

    # Merge orders
    merged_orders = build_orders_compact(base.get("orders") or [], hist_orders or [], open_orders or [], now_ms)

    # Extract live account state (plus spot balance for Hyperliquid unified-account transparency)
    spot_ch = hl_post({"type": "spotClearinghouseState", "user": HL_USER}) or {}
    spot_usdc_bal = next((b for b in (spot_ch.get("balances") or []) if b.get("coin") == "USDC"), {}) or {}
    spot_usdc_total = round(float(spot_usdc_bal.get("total") or 0.0), 2)

    ms = ch.get("marginSummary") or {}
    account_val = round(float(ms.get("accountValue") or 0.0), 2)
    btc_pos_obj = next((ap.get("position") for ap in (ch.get("assetPositions") or []) if (ap.get("position") or {}).get("coin") == "BTC"), {}) or {}
    btc_pos = float(btc_pos_obj.get("szi") or 0.0)
    pos_val = round(float(btc_pos_obj.get("positionValue") or 0.0), 2)
    entry_px = round(float(btc_pos_obj.get("entryPx") or 0.0), 2)
    unrl_pnl = round(float(btc_pos_obj.get("unrealizedPnl") or 0.0), 2)
    mark_px = round(abs(pos_val / btc_pos), 2) if btc_pos else 0.0
    liq_px = round(float(btc_pos_obj.get("liquidationPx") or 0.0), 2) if btc_pos_obj.get("liquidationPx") else None
    hl_alltime_funding = round(-float(((btc_pos_obj.get("cumFunding") or {}).get("allTime")) or 0.0), 2)
    signed_lev = round((pos_val / account_val), 4) if account_val > 0 else 0.0

    # Reconciliation checks
    reconstructed_pos = round(merged_fills[-1]["posAfter"], 8) if merged_fills else 0.0
    pos_diff = round(btc_pos - reconstructed_pos, 8)
    cum_deposits = round(sum(x["usdc"] for x in merged_ledger if "deposit" in x["type"].lower()) - sum(x["usdc"] for x in merged_ledger if "withdraw" in x["type"].lower()), 2)
    cum_realized = sum(f["closedPnl"] - f["fee"] for f in merged_fills)
    cum_funding = sum(f["usdc"] for f in merged_funding)
    reconstructed_av = round(cum_deposits + cum_realized + cum_funding + unrl_pnl, 2)
    av_residual = round(account_val - reconstructed_av, 2)
    unified_residual = round(spot_usdc_total - (cum_deposits + cum_realized + hl_alltime_funding + unrl_pnl), 2) if spot_usdc_total else av_residual
    cum_pnl = round(account_val - cum_deposits, 2)

    new_summary = {
        "user": HL_USER,
        "fetchedAt": now_iso,
        "fetchedAtMs": now_ms,
        "archiveCapturedAt": str(old_summary.get("archiveCapturedAt") or now_iso),
        "accountValueUsd": account_val,
        "spotUsdcTotalUsd": spot_usdc_total,
        "reconstructedAvUsd": reconstructed_av,
        "avResidualUsd": av_residual,
        "unifiedResidualUsd": unified_residual,
        "hlAllTimeFundingUsd": hl_alltime_funding,
        "btcPos": round(btc_pos, 8),
        "reconstructedPos": reconstructed_pos,
        "posDiffBtc": pos_diff,
        "positionValueUsd": pos_val,
        "entryPx": entry_px,
        "markPx": mark_px,
        "unrealizedPnlUsd": unrl_pnl,
        "liquidationPx": liq_px,
        "signedLeverage": signed_lev,
        "cumDepositsUsd": cum_deposits,
        "cumPnlUsd": cum_pnl,
        "openOrdersCount": len(open_orders or []),
        "totalOrdersCount": len(merged_orders),
        "totalFillsCount": len(merged_fills),
        "fundingEventsCount": len(merged_funding),
        "discontinuities": 0 if abs(pos_diff) < 1e-5 else 1,
    }

    material_change = (
        len(merged_fills) != int(old_summary.get("totalFillsCount") or 0)
        or round(btc_pos, 6) != round(float(old_summary.get("btcPos") or 0.0), 6)
        or len(open_orders or []) != int(old_summary.get("openOrdersCount") or 0)
        or abs(len(merged_funding) - int(old_summary.get("fundingEventsCount") or 0)) >= 24
    )

    print("=== Hyperliquid Live Update Summary ===")
    print(f"  time         : {now_iso}")
    print(f"  accountValue : ${old_summary.get('accountValueUsd')} -> ${account_val} (spotUsdc=${spot_usdc_total}, unifiedResidual=${unified_residual}, perpDiff=${av_residual})")
    print(f"  btcPos       : {old_summary.get('btcPos')} -> {btc_pos} (diff={pos_diff})")
    print(f"  entry / mark : ${entry_px} / ${mark_px} (uPnL=${unrl_pnl}, liq=${liq_px})")
    print(f"  fills        : {old_summary.get('totalFillsCount')} -> {len(merged_fills)}")
    print(f"  openOrders   : {old_summary.get('openOrdersCount')} -> {len(open_orders or [])}")
    print(f"  funding      : {old_summary.get('fundingEventsCount')} -> {len(merged_funding)}")
    print(f"  orders       : {old_summary.get('totalOrdersCount')} -> {len(merged_orders)}")
    print(f"  material     : {material_change}")

    if args.dry_run:
        return 0

    sanitized_open_orders = [
        clean_o for clean_o in (_sanitize_open_order(o) for o in (open_orders or [])) if clean_o is not None
    ]
    live_payload = {
        "updatedAt": now_iso,
        "summary": new_summary,
        "openOrders": sanitized_open_orders,
        "recentFills": merged_fills[-30:],
    }

    if args.only_if_material and not material_change:
        print("No material trade/order/position change; skipping baseline rewrite.")
        return 0

    new_base = {
        "summary": new_summary,
        "orders": merged_orders,
        "fills": merged_fills,
        "funding": merged_funding,
        "ledger": merged_ledger,
    }
    BASELINE_PATH.write_text(json.dumps(new_base, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    LIVE_PATH.write_text(json.dumps(live_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    manifest["hyperliquid"] = new_summary
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Updated baseline.json, live_snapshot.json, and manifest.json OK.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
