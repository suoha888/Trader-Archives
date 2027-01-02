#!/usr/bin/env python3
"""Trader-Archives read-only repository audit.

Scans every trader directory, the root index.html and the existing scripts/ and
answers four questions with measured numbers (nothing is hard-coded):

  1. Storage and file duplication  (whole-repo size, top files, byte-identical
     groups, and record-level overlap between tweets/featured/domains/csv/rag/html)
  2. Upstream-crawl data quality   (dup tweet_id, dup/near-dup text, retweets,
     empty bodies, incomplete fields, per-trader dirtiness ranking and the
     upstream-vs-landing attribution)
  3. Front-end / link defects      (broken local links, missing images, duplicate
     cards/ids, directory-structure and schema inconsistencies, README claims)
  4. Shared-shell opportunity      (how much of each sub-site's HTML is the same
     boilerplate), used to size the proposed refactor

The script is strictly READ-ONLY: it never writes, moves or deletes anything in
the repository (the only subprocesses are read-only 'git ls-files -ci' and
'git count-objects -v'). Standard library only, no network access, deterministic
output.

Usage:
    python3 scripts/audit_repo.py              # human readable report on stdout
    python3 scripts/audit_repo.py --json       # machine-readable report on stdout
    python3 scripts/audit_repo.py --candidates # full list of clean-up CANDIDATES (never deletes anything)
Exit code is 0 whenever the audit itself ran to completion (findings are
reported, they do not fail the run).
"""
from __future__ import annotations

import csv
import hashlib
import html as htmllib
import json
import re
import subprocess
import sys
import time
import unicodedata
import zlib
from collections import Counter, defaultdict
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote

REPO_ROOT = Path(__file__).resolve().parent.parent
NON_TRADER_DIRS = {"scripts", "images", ".git", ".github"}
# The audit's own deliverables are excluded so the numbers describe the repository as it was before this PR.
SELF_FILES = {"scripts/audit_repo.py", "REFACTOR_AUDIT.md"}
IMG_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".ico"}
TEXT_EXT = {".html", ".json", ".jsonl", ".csv", ".md", ".js", ".txt"}
csv.field_size_limit(1 << 30)

URL_RE = re.compile(r"https?://\S+")
MENTION_RE = re.compile(r"@\w+")
NON_WORD_RE = re.compile(r"[\W_]+", re.UNICODE)
ENTITY_RE = re.compile(r"&(?:gt|lt|amp|quot|#39);")


# --------------------------------------------------------------------------- utils
def fmt_bytes(n: int) -> str:
    x = float(n)
    for unit in ("B", "KiB", "MiB", "GiB"):
        if x < 1024 or unit == "GiB":
            return f"{x:.0f} {unit}" if unit == "B" else f"{x:.2f} {unit}"
        x /= 1024
    return f"{n} B"


def pct(a: float, b: float) -> float:
    return round(100.0 * a / b, 2) if b else 0.0


def rel(p: Path) -> str:
    return p.relative_to(REPO_ROOT).as_posix()


def read_text(p: Path) -> str:
    return p.read_text(encoding="utf-8", errors="ignore")


def load_json(p: Path):
    try:
        with p.open("r", encoding="utf-8-sig") as f:
            return json.load(f)
    except Exception:
        return None


def load_records(p: Path) -> list[dict] | None:
    """Load a tweet-like record list from .json / .jsonl / .csv; None if not a record list."""
    suf = p.suffix.lower()
    try:
        if suf == ".json":
            d = load_json(p)
            if isinstance(d, list):
                return [r for r in d if isinstance(r, dict)]
            return None
        if suf == ".jsonl":
            out = []
            with p.open("r", encoding="utf-8-sig") as f:
                for line in f:
                    line = line.strip()
                    if line:
                        try:
                            o = json.loads(line)
                        except Exception:
                            continue
                        if isinstance(o, dict):
                            out.append(o)
            return out
        if suf == ".csv":
            with p.open("r", encoding="utf-8-sig", newline="") as f:
                return list(csv.DictReader(f))
    except Exception:
        return None
    return None


def parse_date(v) -> datetime | None:
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        try:
            return datetime.fromtimestamp(v / 1000 if v > 1e11 else v, tz=timezone.utc)
        except Exception:
            return None
    s = str(v).strip()
    for fmt in ("%a %b %d %H:%M:%S %z %Y", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d",
                "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%S.%f%z", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    return None


def rec_date(r: dict):
    for k in ("createdAt", "date", "timestamp", "time"):
        if k in r and r[k] not in (None, ""):
            return r[k]
    return None


def norm_text(t: str) -> str:
    t = unicodedata.normalize("NFKC", t or "").casefold()
    t = URL_RE.sub(" ", t)
    t = MENTION_RE.sub(" ", t)
    return NON_WORD_RE.sub("", t)


def sketch(norm: str, k: int = 32) -> tuple[int, ...]:
    """Bottom-k sketch of 4-gram hashes (deterministic, stdlib only)."""
    if len(norm) < 4:
        return ()
    hs = {zlib.crc32(norm[i:i + 4].encode("utf-8")) for i in range(len(norm) - 3)}
    return tuple(sorted(hs)[:k])


def jaccard_est(a: tuple[int, ...], b: tuple[int, ...], k: int = 32) -> float:
    sa, sb = set(a), set(b)
    union = sorted(sa | sb)[:k]
    if not union:
        return 0.0
    return sum(1 for x in union if x in sa and x in sb) / len(union)


class UnionFind:
    def __init__(self, n: int):
        self.p = list(range(n))

    def find(self, x: int) -> int:
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]
            x = self.p[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[max(ra, rb)] = min(ra, rb)


# --------------------------------------------------------------------------- 1. storage
def walk_files() -> list[tuple[Path, int]]:
    out = []
    stack = [REPO_ROOT]
    while stack:
        d = stack.pop()
        try:
            entries = sorted(d.iterdir())
        except OSError:
            continue
        for e in entries:
            if e.name in (".git", "__pycache__") or e.is_symlink():
                continue
            if e.is_dir():
                stack.append(e)
            elif e.is_file() and rel(e) not in SELF_FILES:
                out.append((e, e.stat().st_size))
    out.sort(key=lambda t: rel(t[0]))
    return out


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def top_dir(p: Path) -> str:
    parts = p.relative_to(REPO_ROOT).parts
    return parts[0] if len(parts) > 1 else "(root files)"


def file_category(path: str) -> str:
    ext = Path(path).suffix.lower()
    if ext in IMG_EXT:
        return "image"
    if ext == ".pdf":
        return "pdf"
    if ext in (".json", ".jsonl", ".csv"):
        return "data"
    if ext == ".html":
        return "html"
    if ext == ".md":
        return "markdown"
    return "other"


def role_of(path: str) -> str:
    parts = path.split("/")
    name = parts[-1]
    low = path.lower()
    if len(parts) > 2 and parts[1] == "images" or parts[0] == "images":
        return "images/*"
    if name.endswith("_tweets_ultra_raw.json"):
        return "data/*_ultra_raw.json"
    if "/data/platforms/" in path:
        return "data/platforms/*.jsonl"
    if "/data/domains/" in path:
        return "data/domains/*.json" if name.endswith(".json") else "csv mirrors (tweets/featured/domains)"
    if name.endswith("_tweets.json"):
        return "data/*_tweets.json"
    if name.endswith("_featured.json"):
        return "data/*_featured.json"
    if name.endswith("_early_archive.json"):
        return "data/*_early_archive.json"
    if "/data/" in path and name.endswith(".csv"):
        return "csv mirrors (tweets/featured/domains)"
    if name == "ai_rag_index.json":
        return "data/ai_rag_index.json"
    if name.endswith("_articles_full.json"):
        return "data/*_articles_full.json"
    if "/docs/" in path and name.endswith(".md"):
        return "docs/**/*.md"
    if name == "index.html":
        return "index.html"
    if low.endswith(".pdf"):
        return "pdf"
    if "/trades/" in path:
        return "trades/*"
    return "other"


def audit_storage(files: list[tuple[Path, int]]) -> dict:
    total = sum(s for _, s in files)
    by_role: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for p, s in files:
        rr = by_role[role_of(rel(p))]
        rr[0] += 1
        rr[1] += s
    by_ext: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    by_dir: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for p, s in files:
        e = p.suffix.lower() or "(none)"
        by_ext[e][0] += 1
        by_ext[e][1] += s
        d = top_dir(p)
        by_dir[d][0] += 1
        by_dir[d][1] += s
    top10 = sorted(files, key=lambda t: (-t[1], rel(t[0])))[:10]

    # byte-identical groups: bucket by size first, hash only collisions
    by_size: dict[int, list[Path]] = defaultdict(list)
    for p, s in files:
        if s > 0:
            by_size[s].append(p)
    groups = []
    for s, ps in by_size.items():
        if len(ps) < 2:
            continue
        by_hash: dict[str, list[Path]] = defaultdict(list)
        for p in ps:
            by_hash[sha256_file(p)].append(p)
        for h, members in by_hash.items():
            if len(members) > 1:
                groups.append({"sha256": h, "size": s, "paths": sorted(rel(m) for m in members)})
    groups.sort(key=lambda g: (-(len(g["paths"]) - 1) * g["size"], g["paths"][0]))

    wasted: Counter = Counter()
    wasted_files: Counter = Counter()
    cross = within = 0
    for g in groups:
        extra = (len(g["paths"]) - 1) * g["size"]
        c = file_category(g["paths"][0])
        wasted[c] += extra
        wasted_files[c] += len(g["paths"]) - 1
        if len({p.split("/")[0] for p in g["paths"]}) > 1:
            cross += extra
        else:
            within += extra

    per_trader: dict[str, list[dict]] = defaultdict(list)
    for g in groups:
        by_top: dict[str, list[str]] = defaultdict(list)
        for p in g["paths"]:
            by_top[p.split("/")[0]].append(p)
        for t, ps in by_top.items():
            if len(ps) > 1:
                per_trader[t].append({"size": g["size"], "paths": ps})

    tracked_ignored: list[str] = []
    git_pack = None
    try:
        r = subprocess.run(["git", "-C", str(REPO_ROOT), "ls-files", "-ci", "--exclude-standard"],
                           capture_output=True, text=True, timeout=300)
        if r.returncode == 0:
            tracked_ignored = sorted(x for x in r.stdout.splitlines() if x)
        r2 = subprocess.run(["git", "-C", str(REPO_ROOT), "count-objects", "-v"],
                            capture_output=True, text=True, timeout=120)
        if r2.returncode == 0:
            kv = dict(line.split(": ", 1) for line in r2.stdout.splitlines() if ": " in line)
            git_pack = (int(kv.get("size-pack", 0)) + int(kv.get("size", 0))) * 1024
    except Exception:
        pass
    ti_set = set(tracked_ignored)
    ti_bytes = sum(s for p, s in files if rel(p) in ti_set)

    return {
        "total_bytes": total,
        "file_count": len(files),
        "by_ext": {k: {"files": v[0], "bytes": v[1]} for k, v in sorted(by_ext.items(), key=lambda kv: -kv[1][1])},
        "by_top_dir": {k: {"files": v[0], "bytes": v[1]} for k, v in sorted(by_dir.items(), key=lambda kv: -kv[1][1])},
        "by_role": {k: {"files": v[0], "bytes": v[1]} for k, v in sorted(by_role.items(), key=lambda kv: -kv[1][1])},
        "top10_files": [{"path": rel(p), "bytes": s} for p, s in top10],
        "identical_groups": len(groups),
        "identical_redundant_files": sum(len(g["paths"]) - 1 for g in groups),
        "identical_redundant_bytes": sum((len(g["paths"]) - 1) * g["size"] for g in groups),
        "identical_redundant_by_category": {k: {"files": wasted_files[k], "bytes": wasted[k]} for k in sorted(wasted)},
        "identical_redundant_cross_trader_bytes": cross,
        "identical_redundant_within_trader_bytes": within,
        "top_identical_groups": groups[:15],
        "identical_groups_all": groups,
        "identical_by_trader": {t: v for t, v in sorted(per_trader.items())},
        "tracked_but_gitignored": tracked_ignored,
        "tracked_but_gitignored_bytes": ti_bytes,
        "git_local_pack_bytes": git_pack,
    }


# --------------------------------------------------------------------------- html helpers
class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.refs: list[tuple[str, str, str, int]] = []   # (tag, attr, value, line)
        self.blank_no_rel: list[tuple[str, int]] = []
        self.ids: list[str] = []
        self.anchors: list[tuple[str, int]] = []
        self.tids: list[str] = []
        self.card_classes: Counter = Counter()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        line = self.getpos()[0]
        for k in ("href", "src", "poster", "data-modal-src"):
            v = a.get(k)
            if v:
                self.refs.append((tag, k, v, line))
                if k == "href" and v.startswith("#") and len(v) > 1:
                    self.anchors.append((v[1:], line))
        if tag == "a" and a.get("target") == "_blank":
            relv = (a.get("rel") or "").split()
            if "noopener" not in relv or "noreferrer" not in relv:
                self.blank_no_rel.append((a.get("href") or "", line))
        if a.get("id"):
            self.ids.append(a["id"])
        if a.get("name"):
            self.ids.append(a["name"])
        classes = (a.get("class") or "").split()
        if "tweet-card" in classes and a.get("data-tid"):
            self.tids.append(a["data-tid"])
        for c in classes:
            if c in ("kol-card", "monograph-card", "tweet-card", "topic-card", "model-card"):
                self.card_classes[c] += 1

    handle_startendtag = handle_starttag


def parse_html(p: Path) -> tuple[str, PageParser]:
    txt = read_text(p)
    pp = PageParser()
    try:
        pp.feed(txt)
    except Exception:
        pass
    return txt, pp


def is_external(v: str) -> bool:
    return v.strip().lower().startswith(("http://", "https://", "//", "mailto:", "tel:", "data:", "javascript:", "blob:"))


def resolve_local(base_dir: Path, v: str) -> Path | None:
    v = v.strip()
    if not v or v.startswith("#") or is_external(v):
        return None
    v = v.split("#", 1)[0].split("?", 1)[0]
    if not v:
        return None
    v = unquote(v)
    if "$" "{" in v or "{{" in v or "'+" in v or "+'" in v:
        return None   # JS template fragment, cannot be resolved statically
    base = REPO_ROOT if v.startswith("/") else base_dir
    try:
        return (base / v.lstrip("/")).resolve()
    except Exception:
        return None


def target_exists(p: Path) -> bool:
    if p.is_file():
        return True
    return p.is_dir() and (p / "index.html").is_file()


GH_RE = re.compile(r"https://github\.com/suoha888/Trader-Archives/(?:blob|tree)/main/([^\s\"'#?)`$]*)(?![\w$`])")
PAGES_RE = re.compile(r"https://suoha888\.github\.io/Trader-Archives/([^\s\"'#?)`$]*)(?![\w$`])")


def extract_const_json(txt: str, name: str):
    m = re.search(rf"const {name} = (\{{.*?\}}|\[.*?\]);\n", txt, re.S)
    if not m:
        return None, 0
    raw = m.group(1)
    try:
        return json.loads(raw), len(raw.encode("utf-8"))
    except Exception:
        return None, len(raw.encode("utf-8"))


# --------------------------------------------------------------------------- 2. data quality
def analyze_layer(records: list[dict], label: str, handle: str | None = None) -> dict:
    n = len(records)
    missing_id = missing_text = bad_date = missing_date = 0
    rt = empty = linkonly = foreign = url_mismatch = nonnumeric = entity_rows = 0
    text_by_id: dict[str, set] = defaultdict(set)
    flagged: set[int] = set()
    seen_first: dict[str, int] = {}
    dup_id_extra = 0
    texts_for_dup: list[tuple[int, str]] = []
    for i, r in enumerate(records):
        rid = r.get("id")
        sid = str(rid).strip() if rid not in (None, "") else ""
        if not sid:
            missing_id += 1
            flagged.add(i)
        elif not sid.isdigit():
            nonnumeric += 1   # source-prefixed id (zh-12, tg-3, bsq_..., wb_...): schema choice, informational only
        txt = r.get("text")
        stxt = txt if isinstance(txt, str) else ""
        if ENTITY_RE.search(stxt):
            entity_rows += 1
        if not isinstance(txt, str):
            missing_text += 1
            flagged.add(i)
        d = rec_date(r)
        if d is None:
            missing_date += 1
            flagged.add(i)
        else:
            dt = parse_date(d)
            if dt is None or dt.year < 2006 or dt.year > 2100:
                bad_date += 1
                flagged.add(i)
        if sid:
            text_by_id[sid].add(stxt.strip())
            if sid in seen_first:
                dup_id_extra += 1
                flagged.add(i)
            else:
                seen_first[sid] = i
        is_rt = stxt.lstrip().startswith("RT @") or bool(r.get("retweetedStatus")) or bool(r.get("isRetweet"))
        if is_rt:
            rt += 1
            flagged.add(i)
        if isinstance(txt, str) and not stxt.strip():
            empty += 1
            flagged.add(i)
        elif stxt.strip() and not is_rt:
            stripped = MENTION_RE.sub("", URL_RE.sub("", stxt))
            if not NON_WORD_RE.sub("", stripped):
                linkonly += 1
                flagged.add(i)
        tu = r.get("tweetUrl") or r.get("url")
        if isinstance(tu, str) and sid and "/status/" in tu and f"/status/{sid}" not in tu:
            url_mismatch += 1
            flagged.add(i)
        if handle and r.get("userScreenName") and str(r["userScreenName"]).lower() != handle.lower():
            foreign += 1
            flagged.add(i)
        if sid and stxt.strip() and not is_rt and seen_first.get(sid) == i:
            texts_for_dup.append((i, stxt))
    unique_ids = len(seen_first)
    conflicting = sum(1 for v in text_by_id.values() if len(v) > 1)

    # exact / near-duplicate text among distinct ids (retweets excluded: counted separately)
    groups: dict[str, list[int]] = defaultdict(list)
    cands = []
    for i, t in texts_for_dup:
        nt = norm_text(t)
        if len(nt) >= 8:
            groups[nt].append(i)
            if len(nt) >= 20:
                cands.append((i, nt))
    exact_extra = sum(len(v) - 1 for v in groups.values() if len(v) > 1)
    exact_groups = sum(1 for v in groups.values() if len(v) > 1)
    uf = UnionFind(n)
    for v in groups.values():
        for j in v[1:]:
            uf.union(v[0], j)
    sk: dict[int, tuple[int, ...]] = {}
    buckets: dict[int, list[int]] = defaultdict(list)
    seen_norm: set[str] = set()
    for i, nt in cands:
        if nt in seen_norm:
            continue
        seen_norm.add(nt)
        s = sketch(nt)
        if not s:
            continue
        sk[i] = s
        for h in s[:3]:
            buckets[h].append(i)
    checked: set[tuple[int, int]] = set()
    for members in buckets.values():
        if len(members) < 2 or len(members) > 200:
            continue
        for a in range(len(members)):
            for b in range(a + 1, len(members)):
                pair = (members[a], members[b])
                if pair in checked:
                    continue
                checked.add(pair)
                if uf.find(pair[0]) == uf.find(pair[1]):
                    continue
                if jaccard_est(sk[pair[0]], sk[pair[1]]) >= 0.9:
                    uf.union(*pair)
    clusters: dict[int, list[int]] = defaultdict(list)
    for i, _ in texts_for_dup:
        clusters[uf.find(i)].append(i)
    all_text_extra = 0
    for members in clusters.values():
        if len(members) > 1:
            all_text_extra += len(members) - 1
            for j in sorted(members)[1:]:
                flagged.add(j)
    return {
        "layer": label,
        "records": n,
        "unique_ids": unique_ids,
        "dup_id_extra": dup_id_extra,
        "dup_id_conflicting_text_ids": conflicting,
        "missing_id": missing_id,
        "nonnumeric_id": nonnumeric,
        "html_entity_escaped_rows": entity_rows,
        "missing_text_field": missing_text,
        "missing_date": missing_date,
        "bad_date": bad_date,
        "pure_retweets": rt,
        "empty_body": empty,
        "link_or_mention_only": linkonly,
        "exact_dup_text_extra": exact_extra,
        "exact_dup_text_groups": exact_groups,
        "near_dup_text_extra": all_text_extra - exact_extra,
        "tweeturl_id_mismatch": url_mismatch,
        "foreign_author_records": foreign,
        "flagged_records": len(flagged),
        "flagged_pct": pct(len(flagged), n),
    }


def load_ids_texts(records: list[dict]) -> dict[str, str]:
    out: dict[str, str] = {}
    for r in records:
        rid = r.get("id")
        if rid in (None, ""):
            continue
        out.setdefault(str(rid).strip(), r.get("text") if isinstance(r.get("text"), str) else "")
    return out


def audit_trader(slug: str) -> dict:
    root = REPO_ROOT / slug
    data = root / "data"
    info = load_json(data / f"{slug}_user_info.json") or load_json(data / "user_info.json") or {}
    handle = info.get("screenName") if isinstance(info, dict) else None
    res: dict = {"slug": slug, "handle": handle}
    arts: dict[str, dict] = {}

    def reg(role: str, path: Path | None, recs: list[dict] | None, extra_bytes: int | None = None):
        if recs is None:
            return
        ids, tb = [], 0
        for r in recs:
            rid = r.get("id")
            if rid in (None, ""):
                continue
            ids.append(str(rid).strip())
            t = r.get("text")
            if isinstance(t, str):
                tb += len(t.encode("utf-8"))
        arts[role] = {"path": rel(path) if path else None,
                      "bytes": extra_bytes if extra_bytes is not None else (path.stat().st_size if path else 0),
                      "records": len(ids), "unique_ids": len(set(ids)), "text_bytes": tb, "ids": set(ids)}

    tw = load_records(data / f"{slug}_tweets.json")
    ft = load_records(data / f"{slug}_featured.json")
    ea = load_records(data / f"{slug}_early_archive.json")
    raw = load_records(data / f"{slug}_tweets_ultra_raw.json")
    reg("tweets.json", data / f"{slug}_tweets.json", tw)
    reg("featured.json", data / f"{slug}_featured.json", ft)
    reg("early_archive.json", data / f"{slug}_early_archive.json", ea)
    reg("ultra_raw.json", data / f"{slug}_tweets_ultra_raw.json", raw)

    dom_ids: list[str] = []
    dom_bytes = dom_text = 0
    dom_dir = data / "domains"
    dom_files = sorted(dom_dir.glob("*.json")) if dom_dir.is_dir() else []
    dom_per_id: Counter = Counter()
    for f in dom_files:
        dom_bytes += f.stat().st_size
        for r in load_records(f) or []:
            rid = str(r.get("id", "")).strip()
            if rid:
                dom_ids.append(rid)
                dom_per_id[rid] += 1
                t = r.get("text")
                if isinstance(t, str):
                    dom_text += len(t.encode("utf-8"))
    if dom_files:
        arts["domains/*.json"] = {"path": f"{slug}/data/domains/*.json", "bytes": dom_bytes, "records": len(dom_ids),
                                  "unique_ids": len(set(dom_ids)), "text_bytes": dom_text, "ids": set(dom_ids)}

    csv_mirror = []
    csv_bytes = csv_text = 0
    for name in ("tweets", "featured", "early_archive"):
        cp, jp = data / f"{slug}_{name}.csv", data / f"{slug}_{name}.json"
        if cp.is_file():
            rows = load_records(cp) or []
            csv_bytes += cp.stat().st_size
            cids = [str(r.get("id", "")).strip() for r in rows]
            csv_text += sum(len((r.get("text") or "").encode("utf-8")) for r in rows)
            jrecs = load_records(jp) if jp.is_file() else None
            jids = [str(r.get("id", "")).strip() for r in jrecs] if jrecs is not None else None
            csv_mirror.append({"csv": rel(cp), "rows": len(rows), "json_records": len(jids) if jids is not None else None,
                               "same_id_set": (set(cids) == set(jids)) if jids is not None else None})
    if dom_dir.is_dir():
        csv_bytes += sum(f.stat().st_size for f in dom_dir.glob("*.csv"))
    if csv_bytes:
        arts["csv mirrors"] = {"path": f"{slug}/data/*.csv + domains/*.csv", "bytes": csv_bytes, "records": None,
                               "unique_ids": None, "text_bytes": csv_text, "ids": set()}

    plat_dir = data / "platforms"
    if plat_dir.is_dir():
        pids, pbytes, ptext = [], 0, 0
        for f in sorted(plat_dir.rglob("*.jsonl")):
            pbytes += f.stat().st_size
            for r in load_records(f) or []:
                rid = r.get("id")
                if rid not in (None, ""):
                    pids.append(str(rid).strip())
                    if isinstance(r.get("text"), str):
                        ptext += len(r["text"].encode("utf-8"))
        arts["platforms/*.jsonl"] = {"path": f"{slug}/data/platforms/**/*.jsonl", "bytes": pbytes, "records": len(pids),
                                     "unique_ids": len(set(pids)), "text_bytes": ptext, "ids": set(pids)}

    rag = load_json(data / "ai_rag_index.json")
    rag_docs = [d for d in (rag.get("docs", []) if isinstance(rag, dict) else []) if isinstance(d, dict)]
    if rag_docs:
        arts["ai_rag_index.json"] = {
            "path": f"{slug}/data/ai_rag_index.json", "bytes": (data / "ai_rag_index.json").stat().st_size,
            "records": len(rag_docs), "unique_ids": len({str(d.get("id")) for d in rag_docs}),
            "text_bytes": sum(len((d.get("x") or "").encode("utf-8")) for d in rag_docs),
            "ids": {str(d.get("id")).strip() for d in rag_docs if str(d.get("id", "")).isdigit()}}

    html_p = root / "index.html"
    if html_p.is_file():
        txt = read_text(html_p)
        fb, fb_b = extract_const_json(txt, "FALLBACK_TWEETS")
        ef, ef_b = extract_const_json(txt, "EARLY_FALLBACK")
        if isinstance(fb, list):
            reg("html FALLBACK_TWEETS", html_p, [r for r in fb if isinstance(r, dict)], extra_bytes=fb_b)
        if isinstance(ef, list):
            reg("html EARLY_FALLBACK", html_p, [r for r in ef if isinstance(r, dict)], extra_bytes=ef_b)
        _, cfg_b = extract_const_json(txt, "CJ_AI_CONFIG")
        res["html_bytes"] = len(txt.encode("utf-8"))
        res["html_cj_ai_config_bytes"] = cfg_b
        tids = re.findall(r'class="tweet-card"[^>]*data-tid="(\d+)"', txt)
        if tids:
            arts["html static cards"] = {"path": rel(html_p), "bytes": 0, "records": len(tids), "unique_ids": len(set(tids)),
                                         "text_bytes": 0, "ids": set(tids)}

    main_ids = arts.get("tweets.json", {}).get("ids", set()) | arts.get("early_archive.json", {}).get("ids", set())
    res["artifacts"] = {k: {kk: vv for kk, vv in v.items() if kk != "ids"} for k, v in arts.items()}
    res["rag_tweet_doc_ids"] = len(arts.get("ai_rag_index.json", {}).get("ids", ()))

    cross: dict = {}
    if "featured.json" in arts and "tweets.json" in arts:
        cross["featured_not_in_tweets"] = len(arts["featured.json"]["ids"] - arts["tweets.json"]["ids"])
        cross["featured_ids_equal_tweets_ids"] = arts["featured.json"]["ids"] == arts["tweets.json"]["ids"]
        canon = lambda recs: sorted(json.dumps(x, sort_keys=True, ensure_ascii=False) for x in recs)
        cross["featured_records_identical_to_tweets_ignoring_order"] = canon(ft or []) == canon(tw or [])
    if "domains/*.json" in arts and "tweets.json" in arts:
        cross["domain_ids_not_in_tweets"] = len(arts["domains/*.json"]["ids"] - arts["tweets.json"]["ids"])
        cross["tweets_not_in_any_domain"] = len(arts["tweets.json"]["ids"] - arts["domains/*.json"]["ids"])
        cross["ids_in_multiple_domains"] = sum(1 for c in dom_per_id.values() if c > 1)
    if "ultra_raw.json" in arts and "tweets.json" in arts:
        raw_ids = arts["ultra_raw.json"]["ids"]
        cross["tweets_not_in_raw"] = len(arts["tweets.json"]["ids"] - raw_ids)
        cross["raw_not_in_tweets"] = len(raw_ids - arts["tweets.json"]["ids"])
        rt_, rr_ = load_ids_texts(tw or []), load_ids_texts(raw or [])
        common = set(rt_) & set(rr_)
        ws = lambda s: re.sub(r"\s+", " ", s).strip()
        cross["common_ids"] = len(common)
        diff_ws = [i for i in common if ws(rt_[i]) != ws(rr_[i])]
        cross["text_differs_vs_raw"] = len(diff_ws)
        cross["text_differs_vs_raw_only_html_entities"] = sum(1 for i in diff_ws if ws(htmllib.unescape(rr_[i])) == ws(rt_[i]))
        cross["text_differs_vs_raw_real"] = sum(1 for i in diff_ws if ws(htmllib.unescape(rr_[i])) != ws(rt_[i]))
    if "ai_rag_index.json" in arts:
        universe = main_ids | arts.get("ultra_raw.json", {}).get("ids", set())
        cross["rag_tweet_ids_not_in_tweets_or_raw"] = len(arts["ai_rag_index.json"]["ids"] - universe)
    for k in ("html FALLBACK_TWEETS", "html EARLY_FALLBACK", "html static cards"):
        if k in arts:
            cross[f"{k}_not_in_tweets"] = len(arts[k]["ids"] - main_ids)
    cross["csv_mirror"] = csv_mirror
    res["cross_layer"] = cross

    if "tweets.json" in arts:
        copies: Counter = Counter()
        for role, a in arts.items():
            if role == "csv mirrors":
                continue
            for i in a["ids"] & arts["tweets.json"]["ids"]:
                copies[i] += 1
        n_ids = len(arts["tweets.json"]["ids"])
        res["copies_per_tweet_id_avg"] = round(sum(copies.values()) / n_ids, 2) if n_ids else 0
        res["copies_per_tweet_id_max"] = max(copies.values()) if copies else 0
        tb_total = sum(a["text_bytes"] for a in arts.values())
        tb_unique = arts["tweets.json"]["text_bytes"]
        res["text_bytes_all_copies"] = tb_total
        res["text_bytes_unique_main"] = tb_unique
        res["text_duplication_factor"] = round(tb_total / tb_unique, 2) if tb_unique else None

    q = {}
    if raw is not None:
        q["raw"] = analyze_layer(raw, "ultra_raw", handle)
    if tw is not None:
        q["main"] = analyze_layer(tw, "tweets.json")
    if ft is not None:
        q["featured"] = analyze_layer(ft, "featured.json")
    if ea is not None:
        q["early"] = analyze_layer(ea, "early_archive.json")
    res["quality"] = q

    # attribution: defects observable in the raw crawl vs defects introduced after it
    landing = upstream = 0
    m, rw = q.get("main"), q.get("raw")
    if m:
        # defects that exist in the landed layer itself or only arise when layers are merged / mirrored
        landing = m["dup_id_extra"] + m["missing_id"] + m["tweeturl_id_mismatch"] + m["exact_dup_text_extra"] + m["near_dup_text_extra"]
        landing += m["pure_retweets"] + m["empty_body"] + m["link_or_mention_only"]
        landing += cross.get("featured_not_in_tweets", 0) + cross.get("domain_ids_not_in_tweets", 0)
        landing += cross.get("text_differs_vs_raw_real", 0) + cross.get("rag_tweet_ids_not_in_tweets_or_raw", 0)
        landing += sum(cross.get(f"{k}_not_in_tweets", 0) for k in ("html FALLBACK_TWEETS", "html EARLY_FALLBACK", "html static cards"))
        landing += sum(1 for c in csv_mirror if c["same_id_set"] is False)
        if rw:
            landing += cross.get("tweets_not_in_raw", 0)   # landed tweets the raw crawl does not contain => a second source was merged in
    if rw:
        # defects present in the raw crawl output
        upstream = (rw["dup_id_extra"] + rw["missing_id"] + rw["missing_text_field"] + rw["missing_date"] + rw["bad_date"]
                    + rw["foreign_author_records"] + rw["pure_retweets"] + rw["empty_body"] + rw["link_or_mention_only"]
                    + rw["exact_dup_text_extra"] + rw["near_dup_text_extra"] + rw["html_entity_escaped_rows"])
    res["upstream_defects"] = upstream if rw else None
    res["landing_defects"] = landing if m else None
    # how much of the raw noise survives into the landed layer
    survive = None
    if rw and m:
        raw_noise = rw["pure_retweets"] + rw["empty_body"] + rw["link_or_mention_only"] + rw["exact_dup_text_extra"] + rw["near_dup_text_extra"]
        main_noise = m["pure_retweets"] + m["empty_body"] + m["link_or_mention_only"] + m["exact_dup_text_extra"] + m["near_dup_text_extra"]
        survive = pct(main_noise, raw_noise) if raw_noise else None
    res["raw_noise_surviving_in_main_pct"] = survive
    if rw and m:
        if rw["flagged_pct"] >= 1 and m["flagged_pct"] < 1:
            verdict = "upstream noise, filtered by landing"
        elif rw["flagged_pct"] >= 1:
            verdict = "upstream noise, leaks into landing"
        elif m["flagged_pct"] >= 1 or cross.get("tweets_not_in_raw", 0) or cross.get("text_differs_vs_raw_real", 0):
            verdict = "landing/merge"
        else:
            verdict = "clean"
    elif m:
        verdict = "landing-only (no raw layer to compare)" if m["flagged_pct"] >= 1 else "clean (no raw layer to compare)"
    else:
        verdict = "n/a"
    res["verdict"] = verdict
    return res


# --------------------------------------------------------------------------- 3. front-end
def audit_frontend(slug_dirs: list[str]) -> dict:
    out: dict = {}
    txt, pp = parse_html(REPO_ROOT / "index.html")
    root: dict = {"lines": len(txt.splitlines()), "bytes": len(txt.encode("utf-8"))}
    missing, ext_http = [], []
    for tag, attr, v, line in pp.refs:
        if v.startswith("http://"):
            ext_http.append((v, line))
        t = resolve_local(REPO_ROOT, v)
        if t is not None and not target_exists(t):
            missing.append({"line": line, "tag": tag, "attr": attr, "value": v})
    prim = Counter(re.findall(r'<a href="([^"]+/)" class="btn btn-primary"', txt))
    names = Counter(re.findall(r'<span class="kol-name">([^<]+)</span>', txt))
    ids_set = set(pp.ids)
    root.update({
        "missing_local_targets": missing, "http_insecure_links": ext_http[:20], "target_blank_without_rel": pp.blank_no_rel,
        "duplicate_ids": sorted(k for k, c in Counter(pp.ids).items() if c > 1),
        "broken_anchors": sorted({a for a, _ in pp.anchors if a not in ids_set}),
        "card_counts": dict(pp.card_classes),
        "duplicate_primary_card_links": {k: c for k, c in prim.items() if c > 1},
        "duplicate_card_names": {k: c for k, c in names.items() if c > 1},
        "primary_card_slugs": sorted(k.rstrip("/").split("/")[0] for k in prim),
    })
    root["github_links_missing_path"] = sorted({unquote(m.group(1)).rstrip("/") for m in GH_RE.finditer(txt)
                                                if m.group(1).rstrip("/") and not (REPO_ROOT / unquote(m.group(1)).rstrip("/")).exists()})
    linked = set(root["primary_card_slugs"])
    real = {d for d in slug_dirs if (REPO_ROOT / d / "index.html").is_file()}
    root["subsites_not_linked_from_hub"] = sorted(real - linked)
    root["hub_links_without_dir"] = sorted(s for s in linked if s not in real)
    root["inline_base64_bytes"] = sum(len(m) for m in re.findall(r"data:image/[a-z+]+;base64,[A-Za-z0-9+/=]+", txt))
    out["root"] = root

    subs: dict = {}
    boiler_lines: dict[str, set] = defaultdict(set)
    for slug in slug_dirs:
        hp = REPO_ROOT / slug / "index.html"
        if not hp.is_file():
            continue
        txt, pp = parse_html(hp)
        base = hp.parent
        site: dict = {"html_bytes": len(txt.encode("utf-8"))}
        miss = []
        for tag, attr, v, line in pp.refs:
            t = resolve_local(base, v)
            if t is not None and not target_exists(t):
                miss.append({"line": line, "tag": tag, "attr": attr, "value": v})
        meta, _ = extract_const_json(txt, "KOL_META")
        if isinstance(meta, dict):
            for k in ("avatar", "tweetsJsonUrl", "earlyJsonUrl", "marketTimelineUrl", "klinesJsonUrl", "tgJsonUrl", "zhNotesJsonUrl"):
                v = meta.get(k)
                if v:
                    t = resolve_local(base, v)
                    if t is not None and not target_exists(t):
                        miss.append({"line": 0, "tag": "KOL_META", "attr": k, "value": v})
        cfg, _ = extract_const_json(txt, "CJ_AI_CONFIG")
        if isinstance(cfg, dict) and cfg.get("ragUrl"):
            t = resolve_local(base, cfg["ragUrl"])
            if t is not None and not target_exists(t):
                miss.append({"line": 0, "tag": "CJ_AI_CONFIG", "attr": "ragUrl", "value": cfg["ragUrl"]})
        for m in re.finditer(r"fetch\(\s*['\"]([^'\"]+)['\"]", txt):
            t = resolve_local(base, m.group(1))
            if t is not None and not target_exists(t):
                miss.append({"line": 0, "tag": "fetch", "attr": "url", "value": m.group(1)})
        site["missing_local_targets"] = miss
        ids_set = set(pp.ids)
        site["duplicate_ids"] = sorted(k for k, c in Counter(pp.ids).items() if c > 1)
        site["broken_anchors"] = sorted({a for a, _ in pp.anchors if a not in ids_set})
        site["duplicate_tweet_cards"] = len(pp.tids) - len(set(pp.tids))
        site["tweet_cards"] = len(pp.tids)
        site["external_img_src"] = sum(1 for tag, _, v, _ in pp.refs if tag == "img" and v.lower().startswith(("http://", "https://", "//")))
        site["target_blank_without_rel"] = len(pp.blank_no_rel)
        site["http_insecure_links"] = sum(1 for _, _, v, _ in pp.refs if v.startswith("http://"))
        site["github_links_missing_path"] = sorted({unquote(m.group(1)).rstrip("/") for m in GH_RE.finditer(txt)
                                                    if m.group(1).rstrip("/") and not (REPO_ROOT / unquote(m.group(1)).rstrip("/")).exists()})
        site["pages_links_missing_path"] = sorted({unquote(m.group(1)).rstrip("/") for m in PAGES_RE.finditer(txt)
                                                   if m.group(1).rstrip("/") and not target_exists(REPO_ROOT / unquote(m.group(1)).rstrip("/"))})
        data_bytes = 0
        for line in txt.split("\n"):
            s = line.strip()
            if len(s) > 2000:
                data_bytes += len(line.encode("utf-8"))
            elif len(s) >= 20:
                boiler_lines[s].add(slug)
        site["inline_data_line_bytes"] = data_bytes
        subs[slug] = site
    shared: Counter = Counter()
    for line, sites in boiler_lines.items():
        if len(sites) >= 10:
            b = len(line.encode("utf-8")) + 1
            for s in sites:
                shared[s] += b
    for slug, site in subs.items():
        site["shared_boilerplate_bytes"] = shared.get(slug, 0)
        site["shared_boilerplate_pct"] = pct(site["shared_boilerplate_bytes"], site["html_bytes"])
        site["inline_data_pct"] = pct(site["inline_data_line_bytes"], site["html_bytes"])
    out["subsites"] = subs
    return out


def audit_assets(slug_dirs: list[str]) -> dict:
    """Image files referenced by data/html vs files on disk (missing + orphan)."""
    res = {}
    ext_re = re.compile(rb"\.(?:jpg|jpeg|png|gif|webp|svg)(?![A-Za-z0-9])", re.I)
    name_re = re.compile(rb"[A-Za-z0-9_%\-\.\x80-\xff]+$")
    for slug in slug_dirs:
        d = REPO_ROOT / slug
        img_dir = d / "images"
        on_disk = {f.name: f.stat().st_size for f in img_dir.rglob("*") if f.is_file()} if img_dir.is_dir() else {}
        referenced: set[str] = set()
        for f in sorted(d.rglob("*")):
            if not f.is_file() or f.suffix.lower() not in TEXT_EXT:
                continue
            if f.relative_to(d).parts[0] == "images":
                continue
            try:
                blob = f.read_bytes()
            except OSError:
                continue
            for m in ext_re.finditer(blob):
                seg = blob[max(0, m.start() - 160):m.end()]
                nm = name_re.search(seg)
                if nm:
                    referenced.add(unquote(nm.group(0).decode("utf-8", "ignore")))
        missing_refs: set[str] = set()
        ref_total = 0
        data_dir = d / "data"
        for jf in sorted(data_dir.glob("*.json")) if data_dir.is_dir() else []:
            if jf.name.endswith("_ultra_raw.json"):
                continue
            recs = load_records(jf)
            for r in recs or []:
                li = r.get("local_images")
                if isinstance(li, list):
                    for x in li:
                        if isinstance(x, str):
                            ref_total += 1
                            if not (d / unquote(x.split("?")[0])).exists():
                                missing_refs.add(x)
        orphans = sorted(set(on_disk) - referenced)
        known_ids: set[str] = set()
        for suffix in ("tweets", "early_archive"):
            for r in load_records(data_dir / f"{slug}_{suffix}.json") or []:
                known_ids.add(str(r.get("id", "")))
        of_existing = [o for o in orphans if (re.search(r"\d{15,}", o) and re.search(r"\d{15,}", o).group(0) in known_ids)]
        res[slug] = {"images_on_disk": len(on_disk), "images_bytes": sum(on_disk.values()), "local_images_refs": ref_total,
                     "local_images_missing": len(missing_refs), "local_images_missing_examples": sorted(missing_refs)[:5],
                     "orphan_images": len(orphans), "orphan_image_bytes": sum(on_disk[o] for o in orphans),
                     "orphans_whose_tweet_exists": len(of_existing),
                     "orphan_image_files": [f"{slug}/images/{o}" for o in orphans]}
    return res


def audit_structure(traders: list[str]) -> dict:
    expected = ["README.md", "data/README.md", "data/{s}_tweets.json", "data/{s}_tweets.csv", "data/{s}_featured.json",
                "data/{s}_featured.csv", "data/{s}_mental_models.json", "data/{s}_articles_full.json", "data/{s}_user_info.json",
                "data/ai_rag_index.json", "data/domains", "docs", "images", "index.html"]
    matrix = {}
    schema_sigs: dict[str, list[str]] = defaultdict(list)
    raw_families: dict[str, list[str]] = defaultdict(list)
    for s in traders:
        d = REPO_ROOT / s
        row: dict = {e.replace("{s}", "<slug>"): (d / e.replace("{s}", s)).exists() for e in expected}
        extras = []
        for f in ("data/user_info.json", f"data/{s}_tweets_ultra_raw.json", f"data/{s}_early_archive.json",
                  f"data/{s}_image_map.json", "trades", "pdfs", "llms.txt", "DATASET_MANIFEST.json"):
            if (d / f).exists():
                extras.append(f.replace(s, "<slug>"))
        row["_extras"] = extras
        ui_a, ui_b = d / "data" / "user_info.json", d / "data" / f"{s}_user_info.json"
        if ui_a.is_file() and ui_b.is_file():
            row["_user_info_two_copies_identical"] = ui_a.read_bytes() == ui_b.read_bytes()
        matrix[s] = row
        tw = load_json(d / "data" / f"{s}_tweets.json")
        if isinstance(tw, list) and tw and isinstance(tw[0], dict):
            sample = tw[:200]
            keys = Counter(k for r in sample if isinstance(r, dict) for k in r)
            sig = ",".join(sorted(k for k, c in keys.items() if c >= len(sample) * 0.5))
            schema_sigs[sig].append(s)
        rp = d / "data" / f"{s}_tweets_ultra_raw.json"
        if rp.is_file():
            rr = load_json(rp)
            if isinstance(rr, list) and rr and isinstance(rr[0], dict):
                keys = set(rr[0])
                if "createdAt" in keys:
                    fam = "twitter-api (createdAt/userScreenName)"
                elif any(k.startswith(("jev", "curation")) for k in keys):
                    fam = "scored/curated (jev_*/curation_score) - not really raw"
                else:
                    fam = "legacy-flat (date/likes/retweets)"
                raw_families[fam].append(s)
    return {"matrix": matrix,
            "tweets_json_schema_groups": [{"keys": k.split(","), "traders": v} for k, v in sorted(schema_sigs.items(), key=lambda kv: (-len(kv[1]), kv[0]))],
            "ultra_raw_schema_families": {k: sorted(v) for k, v in raw_families.items()}}


def audit_docs_dups(slug_dirs: list[str]) -> dict:
    """Same-title-different-number and near-identical markdown articles inside docs/."""
    res = {}
    for s in slug_dirs:
        d = REPO_ROOT / s / "docs"
        if not d.is_dir():
            continue
        mds = sorted(p for p in d.rglob("*.md") if p.is_file())
        by_title: dict[str, list[str]] = defaultdict(list)
        sk: dict[str, tuple] = {}
        for p in mds:
            title = re.sub(r"^(?:\d+|[A-Za-z]{3} [A-Za-z]{3} \d+)[_ ]+", "", p.stem)
            by_title[title].append(rel(p))
            if p.stat().st_size < 400_000:
                sk[rel(p)] = sketch(norm_text(read_text(p)))
        same_title = {k: v for k, v in by_title.items() if len(v) > 1}
        extra_bytes = 0
        for v in same_title.values():
            sizes = [(REPO_ROOT / x).stat().st_size for x in v]
            extra_bytes += sum(sizes) - max(sizes)
        keys = sorted(sk)
        near = []
        for i in range(len(keys)):
            for j in range(i + 1, len(keys)):
                if sk[keys[i]] and sk[keys[j]] and jaccard_est(sk[keys[i]], sk[keys[j]]) >= 0.9:
                    near.append([keys[i], keys[j]])
        if same_title or near:
            res[s] = {"md_files": len(mds), "md_bytes": sum(p.stat().st_size for p in mds), "same_title_diff_number": same_title,
                      "same_title_extra_bytes": extra_bytes, "near_duplicate_pairs": near}
    return res


def audit_readme_claims(traders: list[str], quality: dict) -> dict:
    p = REPO_ROOT / "README.md"
    if not p.is_file():
        return {}
    txt = read_text(p)
    num = lambda s: int(s.replace(",", ""))
    total_rag = 0
    for s in traders:
        rag = load_json(REPO_ROOT / s / "data" / "ai_rag_index.json")
        if isinstance(rag, dict):
            total_rag += len(rag.get("docs", []))
    claims: dict = {}
    m = re.search(r"合计\s*([\d,]+)\s*条索引文档", txt)
    if m:
        claims["rag_docs_total"] = {"claimed": num(m.group(1)), "actual": total_rag}
    rows = []
    for line in txt.splitlines():
        m1 = re.search(r"tree/main/([^/]+)/data", line)
        m2 = re.search(r"\*\*([\d,]+)\s*/\s*([\d,]+)\*\*", line)
        if line.startswith("|") and m1 and m2 and m1.group(1) in quality:
            q = quality[m1.group(1)]
            rows.append({"slug": m1.group(1), "claimed_clean": num(m2.group(1)), "actual_tweets_json": q.get("main", {}).get("records"),
                         "claimed_full": num(m2.group(2)), "actual_ultra_raw": q.get("raw", {}).get("records")})
    claims["per_trader_rows"] = rows
    claims["slugs_in_readme_without_dir"] = sorted({m.group(1) for m in re.finditer(r"Trader-Archives/([A-Za-z0-9_\-]+)/\)", txt)
                                                    if not (REPO_ROOT / m.group(1)).is_dir()})
    return claims


# --------------------------------------------------------------------------- scripts/ & main
def audit_scripts() -> dict:
    out: dict = {}
    for p in sorted((REPO_ROOT / "scripts").glob("*")):
        if p.is_file():
            txt = read_text(p)
            out[p.name] = {"bytes": p.stat().st_size, "lines": len(txt.splitlines())}
    wf = REPO_ROOT / ".github" / "workflows"
    out["_workflows"] = sorted(f.name for f in wf.glob("*.yml")) if wf.is_dir() else []
    gi = REPO_ROOT / ".gitignore"
    out["_gitignored_py_scripts"] = sorted(l.strip() for l in read_text(gi).splitlines() if l.strip().endswith(".py")) if gi.is_file() else []
    return out


def run_audit() -> dict:
    t0 = time.perf_counter()

    def step(msg: str) -> None:
        print(f"[audit] {msg} (+{time.perf_counter() - t0:.0f}s)", file=sys.stderr, flush=True)

    files = walk_files()
    step(f"walked {len(files):,} files")
    dirs = sorted(p.name for p in REPO_ROOT.iterdir() if p.is_dir() and p.name not in NON_TRADER_DIRS and not p.name.startswith("."))
    x_archives = [d for d in dirs if (REPO_ROOT / d / "data" / f"{d}_tweets.json").is_file()]
    report: dict = {"trader_dirs": dirs, "x_archive_traders": x_archives, "non_x_archive_dirs": sorted(set(dirs) - set(x_archives))}
    report["storage"] = audit_storage(files)
    step("storage / byte-identical groups done")
    report["traders"] = {s: audit_trader(s) for s in x_archives}
    step("per-trader data quality done")
    report["frontend"] = audit_frontend(dirs)
    step("front-end / links done")
    report["assets"] = audit_assets(dirs)
    step("image references done")
    report["structure"] = audit_structure(x_archives)
    report["docs_duplicates"] = audit_docs_dups(dirs)
    step("structure / docs duplicates done")
    report["readme_claims"] = audit_readme_claims(x_archives, {s: t["quality"] for s, t in report["traders"].items()})
    report["scripts"] = audit_scripts()
    return report


# --------------------------------------------------------------------------- text rendering
def render(r: dict) -> str:
    L: list[str] = []
    add = L.append
    st = r["storage"]
    add("=" * 100)
    add("Trader-Archives read-only audit")
    add("=" * 100)
    add(f"trader dirs: {len(r['trader_dirs'])} (x-archive style: {len(r['x_archive_traders'])}; others: {', '.join(r['non_x_archive_dirs'])})")
    add("")
    add("## 1. STORAGE & DUPLICATION")
    add(f"working-tree size (excl .git): {st['total_bytes']:,} bytes = {fmt_bytes(st['total_bytes'])} in {st['file_count']:,} files")
    if st.get("git_local_pack_bytes") is not None:
        add(f"(informational, depends on local clone) .git object store: {fmt_bytes(st['git_local_pack_bytes'])}")
    add("by extension:")
    for k, v in list(st["by_ext"].items())[:10]:
        add(f"  {k:8s} {v['files']:>7,} files {fmt_bytes(v['bytes']):>12s} ({pct(v['bytes'], st['total_bytes'])}%)")
    add("by top-level dir:")
    for k, v in st["by_top_dir"].items():
        add(f"  {k:18s} {v['files']:>6,} files {fmt_bytes(v['bytes']):>12s} ({pct(v['bytes'], st['total_bytes'])}%)")
    add("by role (path classification):")
    for k, v in st["by_role"].items():
        add(f"  {k:42s} {v['files']:>7,} files {fmt_bytes(v['bytes']):>12s} ({pct(v['bytes'], st['total_bytes'])}%)")
    add("top 10 largest files:")
    for i, f in enumerate(st["top10_files"], 1):
        add(f"  {i:>2}. {f['bytes']:>12,} B  {f['path']}")
    add(f"byte-identical groups: {st['identical_groups']:,}; redundant files: {st['identical_redundant_files']:,}; "
        f"redundant bytes: {st['identical_redundant_bytes']:,} ({fmt_bytes(st['identical_redundant_bytes'])}, "
        f"{pct(st['identical_redundant_bytes'], st['total_bytes'])}% of tree)")
    add(f"  cross-trader redundant bytes: {st['identical_redundant_cross_trader_bytes']:,}; within-trader: {st['identical_redundant_within_trader_bytes']:,}")
    for k, v in st["identical_redundant_by_category"].items():
        add(f"  category {k:9s}: {v['files']:>6,} redundant files, {v['bytes']:>14,} B")
    add("top identical groups (by redundant bytes):")
    for g in st["top_identical_groups"][:10]:
        add(f"  {g['size']:>10,} B x{len(g['paths'])}: {', '.join(g['paths'][:4])}{' ...' if len(g['paths']) > 4 else ''}")
    add(f"tracked in git although .gitignore matches them: {len(st['tracked_but_gitignored'])} files, {st['tracked_but_gitignored_bytes']:,} B")
    for p in st["tracked_but_gitignored"][:20]:
        add(f"  {p}")
    add("")
    add("byte-identical files WITHIN one trader dir:")
    for t, gs in st["identical_by_trader"].items():
        nonimg = [g for g in gs if file_category(g["paths"][0]) != "image"]
        img = [g for g in gs if file_category(g["paths"][0]) == "image"]
        wasted = sum((len(g["paths"]) - 1) * g["size"] for g in gs)
        add(f"  {t}: {len(gs)} groups, {wasted:,} B redundant ({len(img)} image groups, {len(nonimg)} non-image groups)")
        for g in nonimg[:6]:
            add(f"      {g['size']:>10,} B  {' == '.join(Path(p).name for p in g['paths'])}")
    add("")
    add("record-level overlap per trader (reference set = tweets.json ids):")
    add(f"  {'trader':15s} {'tweets':>6s} {'feat':>6s} {'domain':>6s} {'ragT':>6s} {'raw':>6s} {'fbk':>4s} {'cards':>5s} {'copies/id':>9s} {'max':>3s} {'txtByteX':>8s} {'feat==tw':>8s}")
    for s, t in r["traders"].items():
        a = t["artifacts"]
        g = lambda k: a.get(k, {}).get("records", "-")
        add(f"  {s:15s} {g('tweets.json'):>6} {g('featured.json'):>6} {g('domains/*.json'):>6} {t['rag_tweet_doc_ids']:>6} "
            f"{g('ultra_raw.json'):>6} {g('html FALLBACK_TWEETS'):>4} {g('html static cards'):>5} {t.get('copies_per_tweet_id_avg', '-'):>9} "
            f"{t.get('copies_per_tweet_id_max', '-'):>3} {t.get('text_duplication_factor', '-'):>8} {str(t['cross_layer'].get('featured_ids_equal_tweets_ids', '-')):>8}")
    add("")
    add("## 2. UPSTREAM DATA QUALITY (per trader, per layer)")
    add("  dupID=extra rows sharing a tweet_id; conf=ids whose duplicate rows disagree on text; exTxt/nearTxt=extra rows whose normalised text equals / is >=0.9 Jaccard to an earlier distinct id;")
    add("  RT=pure retweets; empty=empty body; lnkOnly=only URLs/@mentions; incompl=missing id/text/date, bad date, tweetUrl!=id; foreign=raw userScreenName != account handle;")
    add("  nonNum=id is not a numeric tweet_id (source-prefixed, informational, NOT counted in flag%); entity=text still HTML-escaped (&gt; &amp; ..., informational, NOT counted in flag%)")
    add(f"  {'trader':15s} {'layer':8s} {'n':>6s} {'dupID':>6s} {'conf':>5s} {'exTxt':>6s} {'nearTxt':>7s} {'RT':>6s} {'empty':>5s} {'lnkOnly':>7s} {'incompl':>7s} {'foreign':>7s} {'nonNum':>6s} {'entity':>6s} {'flag%':>6s}")
    for s, t in r["traders"].items():
        for lk in ("raw", "main", "featured", "early"):
            q = t["quality"].get(lk)
            if not q:
                continue
            incompl = q["missing_id"] + q["missing_text_field"] + q["missing_date"] + q["bad_date"] + q["tweeturl_id_mismatch"]
            add(f"  {s:15s} {lk:8s} {q['records']:>6,} {q['dup_id_extra']:>6} {q['dup_id_conflicting_text_ids']:>5} {q['exact_dup_text_extra']:>6} "
                f"{q['near_dup_text_extra']:>7} {q['pure_retweets']:>6} {q['empty_body']:>5} {q['link_or_mention_only']:>7} {incompl:>7} {q['foreign_author_records']:>7} "
                f"{q['nonnumeric_id']:>6} {q['html_entity_escaped_rows']:>6} {q['flagged_pct']:>6}")
    tot = {}
    for lk in ("raw", "main", "featured", "early"):
        qs = [t["quality"][lk] for t in r["traders"].values() if lk in t["quality"]]
        tot[lk] = {k: sum(q[k] for q in qs) for k in ("records", "dup_id_extra", "exact_dup_text_extra", "near_dup_text_extra", "pure_retweets",
                                                       "empty_body", "link_or_mention_only", "flagged_records", "html_entity_escaped_rows", "nonnumeric_id")}
        tot[lk]["traders"] = len(qs)
    add("TOTAL by layer:")
    for lk, v in tot.items():
        add(f"  {lk:8s} traders={v['traders']:>2} records={v['records']:>7,} dupID={v['dup_id_extra']} exactDupText={v['exact_dup_text_extra']} nearDupText={v['near_dup_text_extra']} "
            f"RT={v['pure_retweets']} empty={v['empty_body']} linkOnly={v['link_or_mention_only']} entityEscaped={v['html_entity_escaped_rows']} nonNumericId={v['nonnumeric_id']} "
            f"flagged={v['flagged_records']:,} ({pct(v['flagged_records'], v['records'])}%)")
    add("")
    add("cross-layer consistency (landing / merge); '!in' = ids of the first set that are missing from the second set")
    add("  feat!tw=featured!in tweets | dom!tw=domains!in tweets | tw!dom=tweets!in domains | multiDom=ids in >1 domain | tw!raw=tweets!in ultra_raw | raw!tw=ultra_raw!in tweets")
    add("  drift=same id, text differs from raw (whitespace-normalised) | driftEnt=of which only HTML-entity unescape | driftReal=remaining real differences")
    add("  rag!=rag tweet ids!in tweets/raw | fbk!=html FALLBACK ids!in tweets | card!=html static card ids!in tweets | csvBad=csv/json id-set or row-count mismatches | ftEq=featured == tweets (ignoring order)")
    add(f"  {'trader':15s} {'feat!tw':>7s} {'dom!tw':>6s} {'tw!dom':>6s} {'multiDom':>8s} {'tw!raw':>6s} {'raw!tw':>6s} {'common':>6s} {'drift':>5s} {'driftEnt':>8s} {'driftReal':>9s} {'rag!':>4s} {'fbk!':>4s} {'card!':>5s} {'csvBad':>6s} {'ftEq':>5s}")
    for s, t in r["traders"].items():
        c = t["cross_layer"]
        g = lambda k: c.get(k, "-")
        bad_mir = sum(1 for m in c.get("csv_mirror", []) if m["same_id_set"] is False or (m["json_records"] is not None and m["rows"] != m["json_records"]))
        add(f"  {s:15s} {g('featured_not_in_tweets'):>7} {g('domain_ids_not_in_tweets'):>6} {g('tweets_not_in_any_domain'):>6} {g('ids_in_multiple_domains'):>8} {g('tweets_not_in_raw'):>6} "
            f"{g('raw_not_in_tweets'):>6} {g('common_ids'):>6} {g('text_differs_vs_raw'):>5} {g('text_differs_vs_raw_only_html_entities'):>8} {g('text_differs_vs_raw_real'):>9} "
            f"{g('rag_tweet_ids_not_in_tweets_or_raw'):>4} {g('html FALLBACK_TWEETS_not_in_tweets'):>4} {g('html static cards_not_in_tweets'):>5} {bad_mir:>6} {str(c.get('featured_records_identical_to_tweets_ignoring_order', '-')):>5}")
    sums = lambda k: sum(t["cross_layer"].get(k, 0) for t in r["traders"].values())
    add(f"  TOTAL tw!raw={sums('tweets_not_in_raw'):,} raw!tw={sums('raw_not_in_tweets'):,} drift={sums('text_differs_vs_raw')} driftEnt={sums('text_differs_vs_raw_only_html_entities')} "
        f"driftReal={sums('text_differs_vs_raw_real')} stale-static-cards={sums('html static cards_not_in_tweets')}")
    add("")
    add("TOP 10 dirtiest accounts by DIRT SCORE = flagged records / records of the raw crawl (ultra_raw) if the trader has one, else of tweets.json; n>=50.")
    add("  (flagged = dup id, missing/bad fields, pure RT, empty body, link/mention-only body, exact or >=0.9-Jaccard duplicate text; see section legend above)")
    rank = []
    for s, t in r["traders"].items():
        q = t["quality"].get("raw") or t["quality"].get("main")
        if q and q["records"] >= 50:
            mq = t["quality"].get("main", {})
            rank.append((q["flagged_pct"], s, q["layer"], q["records"], q["flagged_records"], mq.get("flagged_pct"), t["verdict"], t.get("upstream_defects"), t.get("landing_defects")))
    rank.sort(key=lambda x: (-x[0], x[1]))
    for i, x in enumerate(rank[:10], 1):
        add(f"  {i:>2}. {x[1]:15s} dirt={x[0]:>6}% ({x[4]:,}/{x[3]:,} in {x[2]}); landed tweets.json flagged={x[5]}%  upstream_defects={x[7]} landing_defects={x[8]}")
        add(f"      verdict: {x[6]}")
    add("TOP 10 by LANDED-layer (tweets.json) flagged records + merge anomalies (tweets not in raw, text drift, stale html cards, csv/json id mismatch):")
    rank2 = sorted(((t.get("landing_defects") or 0, s, t["quality"]["main"]["records"]) for s, t in r["traders"].items() if "main" in t["quality"]), key=lambda x: (-x[0], x[1]))
    for i, x in enumerate(rank2[:10], 1):
        add(f"  {i:>2}. {x[1]:15s} landing_defects={x[0]} (tweets.json n={x[2]:,})")
    add("verdict per trader (rule: raw flagged%>=1 and landed flagged%<1 => upstream noise filtered by landing; raw>=1 and landed>=1 => leaks; else landing/merge when landed>=1% or merge anomalies exist):")
    vc = Counter(t["verdict"] for t in r["traders"].values())
    add("  " + ", ".join(f"{k}={v}" for k, v in sorted(vc.items())))
    for s, t in r["traders"].items():
        add(f"  {s:15s} {t['verdict']:40s} upstream={t.get('upstream_defects')} landing={t.get('landing_defects')} raw_noise_surviving_in_main={t.get('raw_noise_surviving_in_main_pct')}%")
    add("")
    add("## 3. FRONT-END & LINK DEFECTS")
    ro = r["frontend"]["root"]
    add(f"root index.html: {ro['lines']:,} lines, {ro['bytes']:,} B; cards={ro['card_counts']}; inline base64={ro['inline_base64_bytes']:,} B")
    add(f"  missing local targets: {len(ro['missing_local_targets'])}; duplicate ids: {ro['duplicate_ids']}; broken #anchors: {ro['broken_anchors']}")
    add(f"  duplicate primary card links: {ro['duplicate_primary_card_links']}; duplicate card names: {ro['duplicate_card_names']}")
    add(f"  target=_blank without rel noopener+noreferrer: {len(ro['target_blank_without_rel'])}; http:// links: {len(ro['http_insecure_links'])}")
    add(f"  GitHub links to non-existent repo path: {ro['github_links_missing_path']}")
    add(f"  sub-sites not linked from hub: {ro['subsites_not_linked_from_hub']}; hub links without dir: {ro['hub_links_without_dir']}")
    for m in ro["missing_local_targets"][:20]:
        add(f"    MISSING root:{m['line']} <{m['tag']} {m['attr']}> {m['value']}")
    tot_missing = 0
    add(f"  {'site':15s} {'htmlKB':>8s} {'inlineData%':>11s} {'shared%':>8s} {'missing':>7s} {'dupId':>5s} {'brkAnch':>7s} {'dupCards':>8s} {'cards':>5s} {'ghMiss':>6s} {'pgMiss':>6s}")
    for s, v in r["frontend"]["subsites"].items():
        tot_missing += len(v["missing_local_targets"])
        add(f"  {s:15s} {v['html_bytes'] // 1024:>8,} {v['inline_data_pct']:>11} {v['shared_boilerplate_pct']:>8} {len(v['missing_local_targets']):>7} "
            f"{len(v['duplicate_ids']):>5} {len(v['broken_anchors']):>7} {v['duplicate_tweet_cards']:>8} {v['tweet_cards']:>5} {len(v['github_links_missing_path']):>6} {len(v['pages_links_missing_path']):>6}")
    add(f"  total missing local targets in sub-sites: {tot_missing}")
    ext_img = {s: v["external_img_src"] for s, v in r["frontend"]["subsites"].items() if v["external_img_src"]}
    add(f"  <img> with external (http/https) src: {sum(ext_img.values())} in {len(ext_img)} sites {ext_img}")
    for s, v in r["frontend"]["subsites"].items():
        for m in v["missing_local_targets"][:5]:
            add(f"    MISSING {s}:{m['line']} <{m['tag']} {m['attr']}> {m['value']}")
        for p in v["github_links_missing_path"][:3]:
            add(f"    GH-LINK {s}: {p}")
        for p in v["pages_links_missing_path"][:3]:
            add(f"    PAGES-LINK {s}: {p}")
    add("images (data refs vs disk):")
    add("  (orphan = file in <trader>/images/ whose file name is not mentioned in any html/json/jsonl/csv/md/js/txt of that trader dir; 'ofExisting' = its tweet id is in tweets.json,")
    add("   i.e. the tweet exists but does not link the image; CANDIDATES ONLY - verify before deleting anything)")
    add(f"  {'dir':15s} {'onDisk':>7s} {'refs':>7s} {'missing':>7s} {'orphans':>7s} {'ofExisting':>10s} {'orphanMiB':>9s} {'imgMiB':>8s}")
    to = tm = tb = 0
    for s, a in r["assets"].items():
        add(f"  {s:15s} {a['images_on_disk']:>7,} {a['local_images_refs']:>7,} {a['local_images_missing']:>7} {a['orphan_images']:>7,} {a['orphans_whose_tweet_exists']:>10,} {a['orphan_image_bytes'] / 1048576:>9.1f} {a['images_bytes'] / 1048576:>8.1f}")
        to += a["orphan_images"]
        tm += a["local_images_missing"]
        tb += a["orphan_image_bytes"]
        if a["local_images_missing_examples"]:
            add(f"      e.g. {a['local_images_missing_examples'][:3]}")
    add(f"  TOTAL orphan images: {to:,} ({tb:,} B); total missing local_images refs: {tm:,}")
    add("structure matrix (False = missing):")
    for s, row in r["structure"]["matrix"].items():
        miss = [k for k, v in row.items() if v is False]
        ui = f" user_info_two_copies_identical={row['_user_info_two_copies_identical']}" if "_user_info_two_copies_identical" in row else ""
        add(f"  {s:15s} missing={miss} extras={row['_extras']}{ui}")
    add("tweets.json schema groups (keys present in >=50% of first 200 rows):")
    for g in r["structure"]["tweets_json_schema_groups"]:
        add(f"  {len(g['traders'])} traders {g['traders']} keys={len(g['keys'])}: {','.join(g['keys'])}")
    add("ultra_raw schema families:")
    for k, v in r["structure"]["ultra_raw_schema_families"].items():
        add(f"  {k}: {v}")
    add("duplicate / near-duplicate markdown articles in docs/:")
    for s, d in r["docs_duplicates"].items():
        add(f"  {s}: {d['md_files']} md files ({d['md_bytes']:,} B); same title different number: {len(d['same_title_diff_number'])} (extra {d['same_title_extra_bytes']:,} B); near-dup pairs (>=0.9): {len(d['near_duplicate_pairs'])}")
        for k, v in list(d["same_title_diff_number"].items())[:3]:
            add(f"      {k[:40]}: {[Path(p).name[:14] for p in v]}")
    add("README claims vs actual:")
    rc = r["readme_claims"]
    if "rag_docs_total" in rc:
        add(f"  rag docs total: claimed {rc['rag_docs_total']['claimed']:,} vs actual {rc['rag_docs_total']['actual']:,}")
    for row in rc.get("per_trader_rows", []):
        flag = "" if row["claimed_clean"] == row["actual_tweets_json"] else "  <-- MISMATCH"
        add(f"  {row['slug']:15s} claimed clean {row['claimed_clean']:>6,} vs tweets.json {row['actual_tweets_json']}{flag}; claimed full {row['claimed_full']:>6,} vs ultra_raw {row['actual_ultra_raw']}")
    add(f"  README slugs without a directory: {rc.get('slugs_in_readme_without_dir')}")
    add("")
    add("## 4. SHARED-SHELL SIZING")
    subs = r["frontend"]["subsites"]
    tot_html = sum(v["html_bytes"] for v in subs.values())
    tot_shared = sum(v["shared_boilerplate_bytes"] for v in subs.values())
    tot_inline = sum(v["inline_data_line_bytes"] for v in subs.values())
    add(f"sub-site index.html: {len(subs)} files, {tot_html:,} B total; lines identical across >=10 sites: {tot_shared:,} B ({pct(tot_shared, tot_html)}%); "
        f"inline JSON data lines (>2000 chars): {tot_inline:,} B ({pct(tot_inline, tot_html)}%)")
    add("scripts/:")
    for k, v in r["scripts"].items():
        add(f"  {k}: {v}")
    add("")
    add("audit complete (read-only; no files were modified)")
    return "\n".join(L)


def render_candidates(r: dict) -> str:
    """Full read-only clean-up candidate list (nothing is deleted by this script)."""
    L = ["# CLEAN-UP CANDIDATES (read-only listing; requires explicit maintainer confirmation before any deletion)"]
    st = r["storage"]
    L.append(f"\n## A. tracked in git although .gitignore matches ({len(st['tracked_but_gitignored'])} files, {st['tracked_but_gitignored_bytes']:,} B)")
    L += [f"  {p}" for p in st["tracked_but_gitignored"]]
    L.append(f"\n## B. byte-identical duplicates: keep first path of each group, list the rest ({st['identical_redundant_files']} files, {st['identical_redundant_bytes']:,} B)")
    for g in st["identical_groups_all"]:
        L.append(f"  [{g['size']:,} B x{len(g['paths'])}] keep {g['paths'][0]}")
        L += [f"      dup  {p}" for p in g["paths"][1:]]
    to = sum(a["orphan_images"] for a in r["assets"].values())
    tb = sum(a["orphan_image_bytes"] for a in r["assets"].values())
    L.append(f"\n## C. orphan images ({to} files, {tb:,} B)")
    for s, a in r["assets"].items():
        if a["orphan_image_files"]:
            L.append(f"  {s}: {a['orphan_images']} files, {a['orphan_image_bytes']:,} B")
            L += [f"      {p}" for p in a["orphan_image_files"]]
    return "\n".join(L)


def main() -> int:
    report = run_audit()
    if "--candidates" in sys.argv[1:]:
        print(render_candidates(report))
    elif "--json" in sys.argv[1:]:
        print(json.dumps(report, ensure_ascii=False, indent=1, sort_keys=True, default=lambda o: sorted(o) if isinstance(o, (set, frozenset)) else str(o)))
    else:
        print(render(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
