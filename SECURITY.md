# Security Policy

## Scope & Architecture

`Trader-Archives` is a public static archive served over hardened HTTPS on its dedicated origin (`https://archives.suohaai.top/`), with the legacy GitHub Pages URL (`https://suoha888.github.io/Trader-Archives/`) transparently redirecting all routes and anchors to the dedicated origin.
All KOL subsites are read-only static HTML/JSON/CSV archives; AI Q&A and live market traffic are proxied through a dedicated, self-hosted, concurrency-bounded gateway (`https://live.suohaai.top/api/chat`) so that zero upstream API keys are ever shipped to the browser.

## Reporting a Vulnerability

If you discover a security vulnerability, exposed secret, XSS vector, or abuse issue affecting `Trader-Archives` or its AI Mentor gateway:

1. **Do NOT open a public GitHub Issue** containing live credentials, exploit payloads, or sensitive details.
2. Report privately via GitHub Security Advisories (**Security → Advisories → Report a vulnerability**) on [`suoha888/Trader-Archives`](https://github.com/suoha888/Trader-Archives/security/advisories/new).
3. Include affected URL/file path, reproduction steps, and potential impact. We aim to acknowledge reports within 48 hours and ship remediations promptly.

## Security Controls Enforced in CI

Every pull request, push to `main`, and automated data-refresh workflow runs `.github/workflows/security-audit.yml` (`scripts/security_verify.py`), enforcing:

- Zero leaked secrets (`atr_*`, `sk-*`, `AIza*`, `ghp_`/`gho_`/`github_pat_`, `vcp_`/`vck_`, JWT `eyJhbGci*`, PEM private keys) across all public HTML, JS, CSS, JSON, CSV, and Markdown files;
- Malware / Safe-Browsing / Phishing URL hygiene across all non-frozen public datasets and pages (blocks raw public IPv4 download links, `:8888/down/` Baota binary links, direct executable `.exe`/`.apk`/`.msi`/`.bat`/`.scr`/`.ps1`/`.crx` URLs, and Punycode `xn--` homograph domains);
- Recursive ALL-HTML strict `<meta http-equiv="Content-Security-Policy">` (including `upgrade-insecure-requests`, locked `img-src 'self' data:`, `form-action 'none'`, `object-src 'none'`, `base-uri 'self'`, and cryptographic `'sha256-...'` / zero-`'unsafe-inline'` `script-src` on root hub, pure-static subsites, and all `*/trades/` replay apps) and `<meta name="referrer" content="strict-origin-when-cross-origin">`;
- Remote Data Poisoning elimination (`?live_api=` URL query-parameter overrides banned; `ALLOWED_LIVE_API_ORIGINS` compile-time HTTPS allowlist + strict numeric schema narrowing on live trade/K-line sync);
- DOM XSS & UGC external-link isolation (`escHtml` single-quote escaping, anti-phishing `safeHttpUrl()` blocking raw-IP/Punycode/odd-ports/executables, `rel="noopener noreferrer nofollow ugc"` on archived third-party links, `data-*` event delegation, full `\u003c`/`\u003e`/`\u0026`/`\u2028`/`\u2029` inline JSON escaping);
- Indirect RAG Prompt Injection isolation (`<untrusted_archive_excerpts>` delimiters + server-side `SERVER_SECURITY_GUARD`, `Sec-Fetch-Site` validation, output-side malicious URL scrubbing, & 100% zero-drift SHA-256 `systemPrompt` verification across all 23 AI subsites);
- CWE-1236 CSV spreadsheet formula neutralization across public CSV datasets;
- Repository & CI supply-chain baseline files (`SECURITY.md`, `.gitleaks.toml`, `.gitattributes`, `.github/CODEOWNERS`, BOM-free `.gitignore`, and 40-char Commit SHA pinning + mandatory pre-push `security_verify.py` gates across ALL `.github/workflows/*.yml`);
- Full `rel="noopener noreferrer"` on external `target="_blank"` links and Node.js `vm.Script` syntax verification across all HTML and JS bundles.

## Historical Key Rotation & Git History Remediation Playbook

> [!IMPORTANT]
> If historical credentials are ever discovered in Git history (such as legacy client-side Atria `atr_*` or `api.b.ai` `sk-*` keys removed from `HEAD` prior to the Vercel Edge Gateway migration):
>
> 1. **Revoke** all exposed keys immediately in the upstream provider dashboard (do not rely on zero remaining balance).
> 2. **Rotate** active server-side credentials (`GEMINI_API_KEY`, `AI_GATEWAY_API_KEY`, `VERCEL_TOKEN`) using dedicated, project-scoped write-only secrets with hard spend caps.
> 3. **Scrub Git History** with `git filter-repo --replace-text` (or BFG Repo-Cleaner) and force-push cleaned refs after maintainer review, then request GitHub Support purge cached dangling commit objects.
> 4. **Enable Platform Defenses**: keep GitHub Secret Scanning and Push Protection enabled on the repository.
