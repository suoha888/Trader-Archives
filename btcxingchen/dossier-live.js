/* Optional Live KPI Hydration for Binance Copy-Trade Dossier (Strict Allowlisted Origin Only) */
(function () {
  'use strict';
  const ALLOWED_LIVE_API_ORIGINS = new Set([
    'https://live.suohaai.top',
  ]);
  const root = document.documentElement;
  const pid = String(root.getAttribute('data-portfolio-id') || '').trim();
  const rawApi = String(root.getAttribute('data-live-api') || '').trim();
  if (!/^\d{6,24}$/.test(pid) || !rawApi) return;

  let origin = '';
  try {
    const u = new URL(rawApi);
    if (u.protocol === 'https:' && ALLOWED_LIVE_API_ORIGINS.has(u.origin)) origin = u.origin;
  } catch (e) {
    return;
  }
  if (!origin) return;

  const fmtShort = (v, signed) => {
    const a = Math.abs(v);
    const sg = signed && v > 0 ? '+' : (v < 0 ? '-' : '');
    if (a >= 1e6) return sg + '$' + (a / 1e6).toFixed(2) + 'M';
    if (a >= 1e5) return sg + '$' + Math.round(a / 1e3) + 'K';
    if (a >= 1e4) return sg + '$' + (a / 1e3).toFixed(1) + 'K';
    return sg + '$' + Math.round(a).toLocaleString('en-US');
  };
  const setTxt = (id, txt, cls) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = txt;
    if (cls !== undefined) {
      el.classList.remove('up', 'down', 'amber');
      if (cls) el.classList.add(cls);
    }
  };

  async function hydrate() {
    const badge = document.getElementById('dossier-live-pill');
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 8000);
    try {
      const resp = await fetch(origin + '/api/portfolio?id=' + encodeURIComponent(pid), {
        cache: 'no-store',
        credentials: 'omit',
        signal: ctrl.signal,
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const d = await resp.json();
      const det = (d && d.detail) || {};
      const perf = (d && d.performance) || {};
      if (Number.isFinite(Number(det.marginBalance))) {
        setTxt('kpi-margin', fmtShort(Number(det.marginBalance), false));
      }
      if (Number.isFinite(Number(det.copyAum))) {
        const sub = document.getElementById('kpi-margin-sub');
        const cCur = Number.isFinite(Number(det.currentCopyCount)) ? det.currentCopyCount : null;
        const cMax = Number.isFinite(Number(det.maxCopyCount)) ? det.maxCopyCount : null;
        if (sub) {
          sub.textContent = '跟单 AUM ' + fmtShort(Number(det.copyAum), false) +
            (cCur != null && cMax != null ? (' · ' + cCur + '/' + cMax + ' 人') : '');
        }
      }
      if (Number.isFinite(Number(det.copierPnl))) {
        const v = Number(det.copierPnl);
        setTxt('kpi-copier-pnl', fmtShort(v, true), v > 0 ? 'up' : (v < 0 ? 'down' : ''));
      }
      if (Number.isFinite(Number(perf.cum_pnl))) {
        const v = Number(perf.cum_pnl);
        setTxt('kpi-cum-pnl', fmtShort(v, true), v > 0 ? 'up' : (v < 0 ? 'down' : ''));
      }
      if (badge) {
        badge.hidden = false;
        badge.classList.remove('warn');
        badge.textContent = '● LIVE 已同步';
      }
    } catch (e) {
      if (badge) {
        badge.hidden = false;
        badge.classList.add('warn');
        badge.textContent = '静态快照';
      }
    } finally {
      clearTimeout(tid);
    }
  }

  hydrate();
})();
