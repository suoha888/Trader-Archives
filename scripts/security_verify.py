#!/usr/bin/env python3
"""Trader-Archives Automated Security & Anti-Poisoning Regression Gate.

Enforces deterministic security invariants across the entire repository:
1. Secret scanning across all HTML, JS, CSS, JSON, CSV, and Markdown files.
2. Malware / Safe-Browsing / Phishing URL hygiene across all non-frozen public assets
   (blocks raw IPv4 URLs, :8888/down/ Baota links, executable .exe/.apk/.msi/.bat/.scr/.ps1/.crx links,
   and Punycode xn-- homograph URLs).
3. Repository & supply-chain baselines (.gitignore without BOM, .gitattributes LF normalization,
   SECURITY.md, .gitleaks.toml, CODEOWNERS, and ALL .github/workflows/*.yml SHA-pinned + pre-push gated).
4. Recursive ALL-HTML CSP & Referrer-Policy enforcement (including nested */trades/index.html),
   upgrade-insecure-requests, cryptographic SHA-256 inline script verification & zero 'unsafe-inline'
   on root hub, trades replay apps, and pure-static subsites.
5. Remote Data Poisoning defense: bans ?live_api= query-parameter overrides and requires strict
   ALLOWED_LIVE_API_ORIGINS allowlisting in live trade sync engines.
6. AI Subsite & Gateway anti-poisoning: hardened safeHttpUrl() blocking raw-IP/Punycode/ports/executables,
   canonical single gateway URL, <untrusted_archive_excerpts> RAG isolation, and 100% zero-drift
   SHA-256 systemPrompt verification against ../05_AI_Mentor_Gateway_Vercel/api/chat.js when present.
7. CWE-1236 CSV spreadsheet formula neutralization and Node.js vm.Script syntax validation across all HTML/JS.
"""
from __future__ import annotations

import base64
import csv
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
GATEWAY_CHAT_JS = REPO_ROOT.parent / "05_AI_Mentor_Gateway_Vercel" / "api" / "chat.js"
FROZEN_SLUGS = {"thankucrypto", "laoemo"}
STATIC_NO_AI_SLUGS = {"shuangfantian", "liuyuan", "btcxingchen", "bithuang", "feizhai", "bitlanglang"}
CANONICAL_AI_GATEWAY = "https://trader-archives-ai-gateway.vercel.app/api/chat"

# Pages that have zero inline event handlers and MUST enforce script-src without 'unsafe-inline'
ZERO_UNSAFE_INLINE_HTML = {
    "index.html",
    "bithuang/index.html",
    "bitlanglang/index.html",
    "btcxingchen/index.html",
    "feizhai/index.html",
    "liuyuan/index.html",
    "shuangfantian/index.html",
    "btcxingchen/trades/index.html",
    "coolish/trades/index.html",
    "liuyuan/trades/index.html",
    "shuangfantian/trades/index.html",
}

SECRET_PATTERNS = [
    ("Atria Key (atr_)", re.compile(r"atr_[A-Za-z0-9_-]{12,}")),
    ("OpenAI/Proxy Key (sk-)", re.compile(r"sk-[A-Za-z0-9_-]{20,}")),
    ("Google API Key (AIza)", re.compile(r"AIza[0-9A-Za-z_-]{30,}")),
    ("GitHub Token (ghp/gho/pat)", re.compile(r"(?:gh[po]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})")),
    ("Vercel Token (vcp_/vck_)", re.compile(r"(?<![A-Za-z0-9])vc[pk]_[A-Za-z0-9_-]{16,}")),
    ("JWT Token", re.compile(r"eyJhbGci[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")),
    ("Private Key PEM", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
]

MALICIOUS_URL_PATTERNS = [
    (
        "Raw public IPv4 URL (Safe-Browsing/SmartScreen trigger)",
        re.compile(r"https?://(?!127\.0\.0\.1\b|0\.0\.0\.0\b)\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:/|\b)"),
    ),
    (
        "Baota panel :8888/down/ binary distribution link",
        re.compile(r"https?://[^\s\"'<>\\\)\]]*:8888/down/[^\s\"'<>\\\)\]]*", re.I),
    ),
    (
        "Direct executable malware URL (.exe/.apk/.msi/.bat/.cmd/.scr/.ps1/.vbs/.crx)",
        re.compile(r"https?://[^\s\"'<>\\\)\]]+\.(?:exe|apk|msi|bat|cmd|scr|ps1|vbs|crx)(?:[?#][^\s\"'<>\\\)\]]*)?\b", re.I),
    ),
    (
        "Punycode homograph phishing domain (xn--)",
        re.compile(r"https?://[A-Za-z0-9.-]*xn--[A-Za-z0-9.-]+", re.I),
    ),
]


def is_frozen_path(rel_path: Path) -> bool:
    return bool(rel_path.parts) and rel_path.parts[0].lower() in FROZEN_SLUGS


def check_gitignore_and_gitattributes(errors: list[str]) -> None:
    gi = REPO_ROOT / ".gitignore"
    if not gi.exists():
        errors.append(".gitignore missing")
    else:
        raw = gi.read_bytes()
        if raw.startswith(b"\xef\xbb\xbf"):
            errors.append(".gitignore contains UTF-8 BOM (breaks first ignore rule)")
        txt = raw.decode("utf-8")
        for required in ("*_ultra_raw.json", "*_harvest_report.json", ".env", "*.key", "*.pem"):
            if required not in txt.splitlines():
                errors.append(f".gitignore missing mandatory rule: {required}")

    ga = REPO_ROOT / ".gitattributes"
    if not ga.is_file():
        errors.append("Missing .gitattributes (required for deterministic LF script SHA-256 CSP hashing)")
    else:
        ga_txt = ga.read_text(encoding="utf-8")
        if "*.html text eol=lf" not in ga_txt or "*.js text eol=lf" not in ga_txt:
            errors.append(".gitattributes must enforce '*.html text eol=lf' and '*.js text eol=lf'")


def check_repo_security_and_workflows(errors: list[str]) -> None:
    for rel in (
        "SECURITY.md",
        ".gitleaks.toml",
        ".github/CODEOWNERS",
        ".github/workflows/security-audit.yml",
    ):
        if not (REPO_ROOT / rel).is_file():
            errors.append(f"Missing required security baseline file: {rel}")

    wf_dir = REPO_ROOT / ".github" / "workflows"
    if not wf_dir.is_dir():
        errors.append(".github/workflows directory missing")
        return

    workflows = sorted(list(wf_dir.glob("*.yml")) + list(wf_dir.glob("*.yaml")))
    for wf in workflows:
        rel_wf = wf.relative_to(REPO_ROOT).as_posix()
        txt = wf.read_text(encoding="utf-8")
        if "permissions:" not in txt:
            errors.append(f"{rel_wf} missing explicit top-level least-privilege 'permissions:' block")
        for m in re.finditer(r"uses:\s*([^\s#]+)", txt):
            ref = m.group(1)
            if not re.search(r"@[0-9a-f]{40}$", ref):
                errors.append(f"{rel_wf} GitHub Action not pinned to full 40-char commit SHA: {ref}")
        if "contents: write" in txt and "git push" in txt:
            if "scripts/security_verify.py" not in txt:
                errors.append(
                    f"{rel_wf} has 'contents: write' and runs 'git push' without running 'python scripts/security_verify.py' first"
                )
    print(f"[PASS/SCAN] Audited {len(workflows)} GitHub Actions workflows for supply-chain pinning & pre-push gates")


def check_secrets_and_malicious_urls(errors: list[str]) -> None:
    skip_dirs = {".git", ".github", "scripts"}
    checked = 0
    for path in sorted(REPO_ROOT.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(REPO_ROOT)
        if any(part in skip_dirs for part in rel.parts):
            continue
        if path.name.endswith("_ultra_raw.json"):
            continue
        if path.suffix.lower() not in {".html", ".js", ".css", ".json", ".csv", ".md"}:
            continue
        checked += 1
        try:
            content = path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        for label, pat in SECRET_PATTERNS:
            if pat.search(content):
                errors.append(f"Secret match [{label}] in {rel.as_posix()}")
        if not is_frozen_path(rel):
            for label, pat in MALICIOUS_URL_PATTERNS:
                m = pat.search(content)
                if m:
                    errors.append(f"Unsafe URL [{label}] in {rel.as_posix()}: {m.group(0)[:80]!r}")
    print(f"[PASS/SCAN] Scanned {checked} public text/data files for leaked secrets & high-risk/malware URLs")


def _parse_csp_directives(csp_content: str) -> dict[str, str]:
    directives: dict[str, str] = {}
    for part in csp_content.split(";"):
        part = part.strip()
        if not part:
            continue
        tokens = part.split(None, 1)
        directives[tokens[0].lower()] = tokens[1].strip() if len(tokens) > 1 else ""
    return directives


def check_all_html_files(errors: list[str]) -> None:
    html_files = sorted(
        p for p in REPO_ROOT.rglob("*.html")
        if ".git" not in p.relative_to(REPO_ROOT).parts and not is_frozen_path(p.relative_to(REPO_ROOT))
    )
    for p in html_files:
        rel = p.relative_to(REPO_ROOT).as_posix()
        txt = p.read_text(encoding="utf-8")

        # 1. CSP & Referrer-Policy mandatory on EVERY non-frozen HTML page (including */trades/index.html)
        m_csp = re.search(
            r'<meta\s+http-equiv=(["\'])Content-Security-Policy\1\s+content=(["\'])(.*?)\2',
            txt,
            re.I | re.S,
        )
        if not m_csp:
            errors.append(f"{rel} missing <meta http-equiv='Content-Security-Policy'>")
        else:
            csp_raw = m_csp.group(3)
            dirs = _parse_csp_directives(csp_raw)
            for req_dir, req_val in (
                ("default-src", "'self'"),
                ("object-src", "'none'"),
                ("base-uri", "'self'"),
                ("form-action", "'none'"),
            ):
                if dirs.get(req_dir) != req_val:
                    errors.append(f"{rel} CSP {req_dir} must be {req_val!r}, got {dirs.get(req_dir)!r}")
            if "upgrade-insecure-requests" not in dirs:
                errors.append(f"{rel} CSP missing 'upgrade-insecure-requests;' directive")
            script_src = dirs.get("script-src", "")
            connect_src = dirs.get("connect-src", "")
            if "*" in script_src or "http:" in script_src or "'unsafe-eval'" in script_src:
                errors.append(f"{rel} CSP script-src contains forbidden wildcard/http/unsafe-eval: {script_src}")
            if "*" in connect_src or "http:" in connect_src:
                errors.append(f"{rel} CSP connect-src contains forbidden wildcard/http: {connect_src}")

            if rel in ZERO_UNSAFE_INLINE_HTML:
                if "'unsafe-inline'" in script_src:
                    errors.append(f"{rel} must NOT use 'unsafe-inline' in script-src (use 'self' or 'sha256-...')")
                # Verify zero inline event handlers exist on zero-unsafe-inline pages
                stripped = re.sub(r"<script\b[^>]*>[\s\S]*?</script>", "", txt, flags=re.I)
                stripped = re.sub(r"<style\b[^>]*>[\s\S]*?</style>", "", stripped, flags=re.I)
                if re.search(r"<[a-zA-Z][^>]*\bon[a-z]+\s*=", stripped, flags=re.I):
                    errors.append(f"{rel} contains inline event handler (on*=) under strict non-unsafe-inline CSP")

            # Verify every inline <script> matches declared sha256 hashes when 'unsafe-inline' is absent
            if "'unsafe-inline'" not in script_src:
                declared_hashes = set(re.findall(r"'sha256-([A-Za-z0-9+/=]+)'", script_src))
                for m_sc in re.finditer(r"<script\b([^>]*)>([\s\S]*?)</script>", txt, re.I):
                    attrs, body = m_sc.group(1), m_sc.group(2)
                    if re.search(r"\bsrc\s*=", attrs, re.I) or not body:
                        continue
                    # HTML5 spec normalizes CRLF -> LF for script textContent hashing
                    norm_body = body.replace("\r\n", "\n")
                    b64_hash = base64.b64encode(hashlib.sha256(norm_body.encode("utf-8")).digest()).decode("ascii")
                    if b64_hash not in declared_hashes:
                        errors.append(f"{rel} inline <script> SHA-256 ('sha256-{b64_hash}') missing from CSP script-src")

        if 'name="referrer"' not in txt and "name='referrer'" not in txt:
            errors.append(f"{rel} missing Referrer-Policy meta tag")
        if "abs.twimg.com" in txt:
            errors.append(f"{rel} still references external abs.twimg.com fallback")

        # 2. External target="_blank" link hygiene
        for m in re.finditer(r'<a\b[^>]*target=["\']_blank["\'][^>]*>', txt, re.I):
            tag = m.group(0)
            if "noopener" not in tag or "noreferrer" not in tag:
                errors.append(f"{rel} target=_blank missing rel='noopener noreferrer': {tag[:80]}")
                break

        # 3. Top-level KOL subsite specific checks (*/index.html)
        parts = p.relative_to(REPO_ROOT).parts
        if len(parts) == 2 and parts[1] == "index.html":
            slug = parts[0]
            if slug not in STATIC_NO_AI_SLUGS:
                if ".replace(/'/g,'&#39;')" not in txt and '.replace(/\'/g,"&#39;")' not in txt:
                    errors.append(f"{rel} escHtml does not escape single quotes")
                if "function safeHttpUrl(" not in txt:
                    errors.append(f"{rel} missing safeHttpUrl() scheme validator")
                elif "xn--" not in txt:
                    errors.append(f"{rel} safeHttpUrl() missing anti-phishing (raw-IP / Punycode xn-- / malware ext) filter")
                if "onclick=\"showModalImage('${escHtml(p)}')\"" in txt:
                    errors.append(f"{rel} still uses unsafe inline onclick in dynamic card")
                if "t.roleOrder || 4" in txt and "parseInt(t.roleOrder, 10)" not in txt:
                    errors.append(f"{rel} rCls not coerced to integer")
                if "${cached.ragCount || 0}" in txt:
                    errors.append(f"{rel} cached.ragCount not coerced to Number")
                if "<untrusted_archive_excerpts>" not in txt:
                    errors.append(f"{rel} missing <untrusted_archive_excerpts> prompt boundary")
                if "suoha-archives-ai-gateway.vercel.app" in txt:
                    errors.append(f"{rel} uses legacy split gateway suoha-archives-ai-gateway.vercel.app; must use {CANONICAL_AI_GATEWAY}")
                if CANONICAL_AI_GATEWAY not in txt:
                    errors.append(f"{rel} missing canonical AI gateway {CANONICAL_AI_GATEWAY}")

            for var_name in ("CJ_AI_CONFIG", "FALLBACK_TWEETS", "EARLY_FALLBACK"):
                m = re.search(rf"const {var_name} = ([^\n]+);", txt)
                if m:
                    raw_json = m.group(1)
                    if any(ch in raw_json for ch in ("<", ">", "\u2028", "\u2029")):
                        errors.append(f"{rel} {var_name} contains unescaped <, >, U+2028, or U+2029")
                    try:
                        json.loads(raw_json)
                    except Exception as exc:
                        errors.append(f"{rel} {var_name} invalid JSON: {exc}")

    print(f"[PASS/SCAN] Recursively audited all {len(html_files)} non-frozen HTML pages (hub + subsites + trades)")


def check_live_api_poisoning_and_js(errors: list[str]) -> None:
    js_files = sorted(
        p for p in REPO_ROOT.rglob("*.js")
        if ".git" not in p.relative_to(REPO_ROOT).parts and not is_frozen_path(p.relative_to(REPO_ROOT))
    )
    for p in js_files:
        rel = p.relative_to(REPO_ROOT).as_posix()
        txt = p.read_text(encoding="utf-8", errors="ignore")
        if re.search(r"\.get\(\s*['\"]live_api['\"]\s*\)", txt):
            errors.append(
                f"{rel} accepts arbitrary '?live_api=' URL query parameter (remote data poisoning vector)"
            )
        if "T.meta.live_api" in txt and "ALLOWED_LIVE_API_ORIGINS" not in txt:
            errors.append(
                f"{rel} uses T.meta.live_api without compile-time ALLOWED_LIVE_API_ORIGINS allowlist"
            )
    print(f"[PASS/SCAN] Audited {len(js_files)} non-frozen JS bundles for query-param data poisoning")


def check_ai_gateway_prompt_hash_sync(errors: list[str]) -> None:
    if not GATEWAY_CHAT_JS.is_file():
        return
    chat_txt = GATEWAY_CHAT_JS.read_text(encoding="utf-8")
    allowed_hashes = set(re.findall(r"'([0-9a-f]{64})'", chat_txt))
    checked = 0
    # Include ALL AI subsites (even frozen thankucrypto!) so the gateway allowlist never drifts into 403
    for p in sorted(REPO_ROOT.glob("*/index.html")):
        slug = p.parent.name
        txt = p.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r"const CJ_AI_CONFIG = ([^\n]+);", txt)
        if not m:
            continue
        checked += 1
        cfg = json.loads(m.group(1))
        sp = cfg.get("systemPrompt", "")
        h = hashlib.sha256(sp.encode("utf-8")).hexdigest()
        if h not in allowed_hashes:
            errors.append(
                f"AI Gateway drift: {slug}/index.html systemPrompt SHA-256 ({h}) missing from 05_AI_Mentor_Gateway_Vercel/api/chat.js (causes live 403!)"
            )
    print(f"[PASS/SCAN] Verified 100% SHA-256 systemPrompt alignment across {checked} AI subsites & Edge Gateway")


def check_js_syntax(errors: list[str]) -> None:
    node = shutil.which("node")
    if not node:
        print("[SKIP] node not installed; skipping vm.Script JS syntax verification")
        return
    js_verifier = r"""
const fs = require('fs');
const vm = require('vm');
const payload = JSON.parse(process.argv[1]);
const errs = [];
for (const f of payload.html) {
  const html = fs.readFileSync(f, 'utf8');
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, idx = 0;
  while ((m = re.exec(html)) !== null) {
    idx++;
    const attrs = m[1] || '';
    if (/\btype\s*=\s*["']application\/ld\+json["']/i.test(attrs)) continue;
    const code = m[2].trim();
    if (!code) continue;
    try {
      new vm.Script(code, { filename: `${f}#script-${idx}` });
    } catch (e) {
      errs.push(`${f}#script-${idx}: ${e.message}`);
    }
  }
}
for (const f of payload.js) {
  const code = fs.readFileSync(f, 'utf8');
  if (/\b(?:import|export)\b/.test(code) && /index-[A-Za-z0-9_-]+\.js$/.test(f)) continue;
  try {
    new vm.Script(code, { filename: f });
  } catch (e) {
    errs.push(`${f}: ${e.message}`);
  }
}
if (errs.length) {
  console.error(errs.join('\n'));
  process.exit(1);
}
console.log(`JS syntax OK across ${payload.html.length} HTML files and ${payload.js.length} JS files`);
"""
    html_files = [
        str(p) for p in sorted(REPO_ROOT.rglob("*.html"))
        if ".git" not in p.relative_to(REPO_ROOT).parts and not is_frozen_path(p.relative_to(REPO_ROOT))
    ]
    js_files = [
        str(p) for p in sorted(REPO_ROOT.rglob("*.js"))
        if ".git" not in p.relative_to(REPO_ROOT).parts
        and not is_frozen_path(p.relative_to(REPO_ROOT))
        and "lightweight-charts" not in p.name
    ]
    proc = subprocess.run(
        [node, "-e", js_verifier, json.dumps({"html": html_files, "js": js_files})],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        errors.append(f"JS syntax check failed: {proc.stderr.strip()}")
    else:
        print(f"[PASS/JS] {proc.stdout.strip()}")


def check_csv_formula_injection(errors: list[str]) -> None:
    num_neg = re.compile(r"^-\d+(?:\.\d+)?%?$")
    at_func = re.compile(r"^@[A-Za-z_][A-Za-z0-9_.]*\(")
    checked = 0
    for p in sorted(REPO_ROOT.rglob("*.csv")):
        rel = p.relative_to(REPO_ROOT)
        if any(part in {".git", ".github", "scripts"} for part in rel.parts):
            continue
        if is_frozen_path(rel):
            continue
        checked += 1
        with p.open("r", encoding="utf-8-sig", newline="") as f:
            for rno, row in enumerate(csv.reader(f), 1):
                for cno, cell in enumerate(row):
                    s = cell.lstrip(" ")
                    if not s:
                        continue
                    c0 = s[0]
                    bad = (
                        c0 in ("=", "+", "\t", "\r")
                        or (c0 == "-" and not num_neg.match(s))
                        or (c0 == "@" and bool(at_func.match(s)))
                    )
                    if bad:
                        errors.append(
                            f"CWE-1236 unneutralized CSV formula cell in {rel.as_posix()}:{rno} col={cno}: {s[:40]!r}"
                        )
    print(f"[PASS/CSV] Checked {checked} non-frozen CSV files for CWE-1236 formula injection")


def main() -> int:
    errors: list[str] = []
    check_gitignore_and_gitattributes(errors)
    check_repo_security_and_workflows(errors)
    check_secrets_and_malicious_urls(errors)
    check_csv_formula_injection(errors)
    check_all_html_files(errors)
    check_live_api_poisoning_and_js(errors)
    check_ai_gateway_prompt_hash_sync(errors)
    check_js_syntax(errors)

    if errors:
        print(f"\n[FAIL] Security verification failed with {len(errors)} issue(s):", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1
    print("\n[SUCCESS] All Trader-Archives security & anti-poisoning regression checks passed!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
