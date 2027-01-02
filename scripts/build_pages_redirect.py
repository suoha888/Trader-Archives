#!/usr/bin/env python3
"""Generate lightweight, CSP-hardened redirect pages for GitHub Pages.

Maps every HTML route under https://suoha888.github.io/Trader-Archives/<path>
to the hardened independent origin https://archives.suohaai.top/<path>,
preserving query strings and #section/#art anchors while keeping `main`
as the pure static source of truth synced by the VPS Caddy server.
"""
from __future__ import annotations

import base64
import hashlib
import html
import json
import shutil
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "_pages_redirect_dist"
TARGET_ORIGIN = "https://archives.suohaai.top"


def build_redirect_html(target_url: str, dynamic_404: bool = False) -> str:
    if dynamic_404:
        js_body = (
            "(function(){"
            "var p=location.pathname.replace(/^\\/Trader-Archives(?:\\/|$)/i,'/');"
            "if(!p.startsWith('/'))p='/'+p;"
            f"location.replace({json.dumps(TARGET_ORIGIN)}+p+location.search+location.hash);"
            "})();"
        )
    else:
        js_body = (
            f"location.replace({json.dumps(target_url)}+location.search+location.hash);"
        )
    sha256_b64 = base64.b64encode(hashlib.sha256(js_body.encode("utf-8")).digest()).decode("ascii")
    csp = (
        f"default-src 'none'; script-src 'sha256-{sha256_b64}'; "
        "style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; upgrade-insecure-requests;"
    )
    esc_url = html.escape(target_url, quote=True)
    return (
        "<!DOCTYPE html>\n"
        '<html lang="zh-CN">\n'
        "<head>\n"
        '  <meta charset="UTF-8">\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        '  <meta name="referrer" content="strict-origin-when-cross-origin">\n'
        f'  <meta http-equiv="Content-Security-Policy" content="{csp}">\n'
        f'  <link rel="canonical" href="{esc_url}">\n'
        f'  <meta http-equiv="refresh" content="0; url={esc_url}">\n'
        "  <title>正在跳转至安全升级主站 — Trader-Archives</title>\n"
        "  <style>\n"
        "    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;"
        "background:#FAF8F3;color:#1C1917;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;padding:24px}\n"
        "    .card{max-width:520px;background:#FFFFFF;border:1px solid #EAE2D2;border-radius:14px;padding:28px 30px;"
        "box-shadow:0 6px 24px rgba(31,27,22,.06);text-align:center}\n"
        "    h1{margin:0 0 10px;font-size:20px;color:#111827}\n"
        "    p{margin:0 0 18px;font-size:14px;line-height:1.7;color:#544D42}\n"
        "    a{display:inline-block;padding:10px 20px;border-radius:10px;background:#B45309;color:#FFFFFF;"
        "text-decoration:none;font-weight:700;font-size:14px}\n"
        "    a:hover{background:#92400E}\n"
        "  </style>\n"
        f"  <script>{js_body}</script>\n"
        "</head>\n"
        "<body>\n"
        '  <div class="card">\n'
        "    <h1>Trader-Archives 已升级至独立安全域名</h1>\n"
        "    <p>正在自动为您跳转至具备完整 HTTPS 安全防护的新主站，所有书签与章节锚点均无缝保留。</p>\n"
        f'    <a href="{esc_url}">立即前往 archives.suohaai.top →</a>\n'
        "  </div>\n"
        "</body>\n"
        "</html>\n"
    )


def main() -> int:
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Disable Jekyll processing on GitHub Pages
    (OUT_DIR / ".nojekyll").write_text("", encoding="utf-8")

    count = 0
    for html_file in sorted(REPO_ROOT.rglob("*.html")):
        rel = html_file.relative_to(REPO_ROOT)
        if any(part.startswith(".") or part == "_pages_redirect_dist" for part in rel.parts):
            continue
        rel_posix = rel.as_posix()
        if rel_posix == "index.html":
            target = f"{TARGET_ORIGIN}/"
        elif rel_posix.endswith("/index.html"):
            target = f"{TARGET_ORIGIN}/{rel_posix[:-len('index.html')]}"
        else:
            target = f"{TARGET_ORIGIN}/{rel_posix}"

        dest = OUT_DIR / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(build_redirect_html(target), encoding="utf-8")
        count += 1

    (OUT_DIR / "404.html").write_text(build_redirect_html(f"{TARGET_ORIGIN}/", dynamic_404=True), encoding="utf-8")
    print(f"[OK] Built {count} redirect HTML routes + 404.html -> {TARGET_ORIGIN}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
