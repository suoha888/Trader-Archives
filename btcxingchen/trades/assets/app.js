/* kol-trade-K Unified Static Replay Engine
 * Supports 4 auto-detected layout modes:
 *   - single_focus   : 1 hero chart (no symbol bar clutter)
 *   - dual_split     : 2 stacked synchronized charts (collapses to solo on click)
 *   - multi_director : 1 main chart + lazy symbol bar + background preload + auto-director + live dots
 *   - hf_clustered   : bucket-aggregated cluster markers + paginated searchable trade list + recent window
 *
 * Security: all dynamic strings escaped via esc(); external URLs checked via safeHttpUrl();
 *           AI review rich text allows ONLY <b> / <strong> tags.
 * Timezone: stores UTC ms; shifts +8h before passing to lightweight-charts; reads pure getUTC*.
 */
(function () {
'use strict';

const TZ = 8 * 3600 * 1000;
const TZ_SHIFT = TZ / 1000;
const $ = (id) => document.getElementById(id);
const BARS = { '15m': 900000, '30m': 1800000, '1H': 3600000, '4H': 14400000 };
const WINDOW = { '15m': 300, '30m': 220, '1H': 150, '4H': 90 };
const MIN_BAR_PX = 0.5;
const NEAR_PX = 18;

const LOGO = {
  BTCUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#F7931A"/><path fill="#fff" d="M46.1 27.4c.6-4.3-2.6-6.5-7-8.1l1.4-5.8-3.5-.9-1.4 5.6-2.8-.7 1.4-5.7-3.5-.9-1.4 5.8-2.2-.5-4.6-1.1-.9 3.5s2.5.6 2.4.6c1.4.3 1.6 1.2 1.6 2l-1.6 6.3-2.2 8.8c-.2.4-.6 1-1.5.6l-2.4-.6-1.7 3.9 4.3 1.1 2.4.6-1.5 5.8 3.5.9 1.4-5.8 2.8.7-1.4 5.7 3.5.9 1.5-5.8c6 1.1 10.5.7 12.4-4.7 1.5-4.4-.1-6.9-3.2-8.5 2.3-.5 4-2 4.5-5.1zM38.1 38.7c-1.1 4.4-8.4 2-10.8 1.4l1.9-7.7c2.4.6 10 1.8 8.9 6.3zm1.2-10.9c-1 4-7.1 2-9.1 1.5l1.7-7c2 .5 8.3 1.4 7.3 5.5z"/></svg>',
  ETHUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#627EEA"/><polygon fill="#fff" fill-opacity=".65" points="32,10 32,26.4 45.8,32.6"/><polygon fill="#fff" points="32,10 18.2,32.6 32,26.4"/><polygon fill="#fff" fill-opacity=".65" points="32,42.5 32,54 45.8,35.3"/><polygon fill="#fff" points="32,54 32,42.5 18.2,35.3"/><polygon fill="#fff" fill-opacity=".25" points="32,40 45.8,32.6 32,26.4"/><polygon fill="#fff" fill-opacity=".6" points="18.2,32.6 32,40 32,26.4"/></svg>',
  SOLUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#14F195"/><rect x="16" y="18" width="32" height="6" rx="3" fill="#0F172A"/><rect x="16" y="29" width="32" height="6" rx="3" fill="#0F172A"/><rect x="16" y="40" width="32" height="6" rx="3" fill="#0F172A"/></svg>',
  ZECUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#F4B728"/><circle cx="32" cy="32" r="24" fill="none" stroke="#fff" stroke-width="3.2"/><path fill="#fff" d="M29.4 13.5h5.2v5.3h9.2v4.6L28.6 40.6h15.2v5h-9.2v5.2h-5.2v-5.2h-9.2v-4.6l15.2-17.2H20.2v-5h9.2v-5.3z"/></svg>',
  CLUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#1E293B"/><path fill="#F59E0B" d="M32 13c0 0-14 16.5-14 26.2a14 14 0 0 0 28 0C46 29.5 32 13 32 13z"/><path fill="#FEF3C7" fill-opacity=".75" d="M26.5 38.5a6.5 6.5 0 0 0 5.5 6.4 9 9 0 0 1-5.5-6.4z"/></svg>',
  SNDKUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#E11D48"/><rect x="19" y="16" width="26" height="32" rx="4" fill="#fff"/><path fill="#E11D48" d="M24 22h16v4H24zm0 8h16v4H24zm0 8h10v4H24z"/></svg>',
  SKHYNIXUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#EA580C"/><path fill="#fff" d="M18 22h28v20H18z" fill-opacity=".18"/><path stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" d="M22 25h20M22 32h20M22 39h20M26 16v6M38 16v6M26 42v6M38 42v6"/></svg>',
  SKHYUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#EA580C"/><path fill="#fff" d="M18 22h28v20H18z" fill-opacity=".18"/><path stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" d="M22 25h20M22 32h20M22 39h20M26 16v6M38 16v6M26 42v6M38 42v6"/></svg>',
  XAUUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#CA8A04"/><polygon fill="#FEF08A" points="18,44 25,22 39,22 46,44"/><polygon fill="#FACC15" points="25,22 39,22 42,32 22,32"/></svg>',
  MUUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#0284C7"/><ellipse cx="32" cy="32" rx="20" ry="10" transform="rotate(-24 32 32)" fill="none" stroke="#fff" stroke-width="3.2"/><circle cx="32" cy="32" r="5" fill="#fff"/></svg>',
  MINIMAXUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#7C3AED"/><path fill="#fff" d="M16 42V22h6l10 12 10-12h6v20h-6V31l-10 11-10-11v11z"/></svg>',
  ANTUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#D97757"/><path fill="#fff" d="M35.8 18h5.4l10.2 28h-5.6l-2.2-6.4H33.5l-2.1 6.4h-5.6L35.8 18zm1.1 16.8h5.2l-2.6-8.2-2.6 8.2zM22.2 18h5.2L17.6 46h-5.4L22.2 18z"/></svg>',
  NVDAUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#76B900"/><path fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" d="M16 32c5-10 17-12 27-6-4 10-14 14-24 10 4-6 11-8 18-5"/></svg>',
  SOXLUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#2563EB"/><rect x="20" y="20" width="24" height="24" rx="4" fill="none" stroke="#fff" stroke-width="3.5"/><rect x="27" y="27" width="10" height="10" rx="2" fill="#FDE047"/></svg>',
  SPCXUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#0F172A"/><path fill="none" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" d="M18 44Q34 22 50 18"/><path fill="#fff" d="M22 22l18 22h-6L16 22z"/></svg>',
  HYPEUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#0D9488"/><path fill="#fff" d="M18 32c0-7 5-12 10-12 6 0 7 6 12 6 3 0 6-2 6-6v24c0-4-3-6-6-6-5 0-6 6-12 6-5 0-10-5-10-12z"/></svg>',
  TRUMPUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#B91C1C"/><polygon fill="#FDE047" points="32,14 36.8,25.6 49.4,26.5 39.8,34.7 42.8,47 32,40.3 21.2,47 24.2,34.7 14.6,26.5 27.2,25.6"/></svg>',
};

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const safeHttpUrl = (u) => {
  const s = String(u || '').trim();
  if (!/^https?:\/\//i.test(s)) return '';
  try {
    const parsed = new URL(s);
    const h = (parsed.hostname || '').toLowerCase();
    if (!h || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) || h.includes('xn--') || h.startsWith('[')) return '';
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return '';
    if (/\.(?:exe|apk|msi|bat|cmd|scr|ps1|vbs|crx)$/i.test(parsed.pathname || '')) return '';
    return s;
  } catch (e) {
    return '';
  }
};

const safeRich = (s) => esc(s)
  .replace(/&lt;(\/?)(b|strong)&gt;/gi, '<$1$2>');

const logoHtml = (key) => LOGO[key] ||
  ('<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#5C5234"/><text x="32" y="40" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="22" fill="#fff">' +
   esc(String(key || '?').slice(0, 2)) + '</text></svg>');

const fmtUSD = (v, d = 0) => {
  if (v == null || isNaN(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return (v < 0 ? '-' : '') + '$' + s;
};
const fmtSig = (v, d = 0) => (v > 0 ? '+' : '') + fmtUSD(v, d);
const fmtShortUSD = (v) => {
  const a = Math.abs(v || 0), sg = v > 0 ? '+' : v < 0 ? '-' : '';
  if (a >= 1e6) return sg + '$' + (a / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return sg + '$' + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
  return sg + '$' + Math.round(a);
};
const fmtMagUSD = (v) => {
  const a = Math.abs(v || 0);
  if (a >= 1e6) return '$' + (a / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
  return '$' + Math.round(a);
};
const fmtPx = (v) => {
  if (v == null || isNaN(v)) return '—';
  const a = Math.abs(v);
  if (a >= 100) return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a >= 1) return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return v.toFixed(5);
};
const fmtPct = (v) => (v == null || isNaN(v)) ? '—' : (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
const fmtVolUSDT = (vM) => {
  if (vM == null || !isFinite(vM)) return '—';
  if (vM >= 100) return (vM / 100).toFixed(2) + '亿 USDT';
  if (vM >= 1) return Math.round(vM * 100).toLocaleString('en-US') + '万 USDT';
  return Math.round(vM * 1e6).toLocaleString('en-US') + ' USDT';
};
const pad2 = (n) => String(n).padStart(2, '0');
const fmtT = (ms) => {
  const d = new Date(ms + TZ);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
};
const fmtMD = (ms) => {
  const d = new Date(ms + TZ);
  return pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
};
const toSec = (ms) => Math.floor(ms / 1000) + TZ_SHIFT;
const fromSec = (s) => (s - TZ_SHIFT) * 1000;
const tickLabel = (time, type) => {
  const d = new Date(time * 1000);
  const k = typeof type === 'number' ? ['Year', 'Month', 'DayOfMonth', 'Time', 'TimeWithSeconds'][type] : type;
  if (k === 'Year') return String(d.getUTCFullYear());
  if (k === 'Month') return (d.getUTCMonth() + 1) + '月';
  if (k === 'DayOfMonth') return String(d.getUTCDate());
  const hm = pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  return k === 'TimeWithSeconds' ? hm + ':' + pad2(d.getUTCSeconds()) : hm;
};
const CONF = { exact: '精确', reported: '有据', inferred: '推断', inferred_same_hour: '同小时' };

/* ---------- Global state ---------- */
let T = null, AI = null, L = null; // L = layout plan
let mode = 'multi_director';
let slots = ['a'];                  // ['a'] or ['a','b'] in dual_split
const slotKey = { a: '', b: '' };
const KCACHE = {};
const LWC_CACHE = {};
const charts = {}, cSeries = {}, vSeries = {}, emaSeries = { a: {}, b: {} }, rsiCharts = {}, rsiSeries = {};
let priceLines = [];
const syncingRsi = { a: false, b: false };
const hoverMs = { a: null, b: null };
const curMarkers = { a: [], b: [] };
const curQuotes = { a: [], b: [] };

let bar = '1H', timeline = [], idx = 0, anchorMs = null;
let view = 'all', playing = false, timer = null, speed = 4;
let range = null, focusT = null, focus = null;
let autoSwitchSym = false, clusterMode = false, showLegs = false, soundOn = true, actx = null;
let showAiOverlay = true, soloUnlock = false, soloLastPhase = '', soloTab = 'ai';
let trFilter = 'all', trQuery = '', symQuery = '', pageIdx = 0, pageSize = 0;
const indOn = { vol: true, ema: false, rsi: false, quotes: true };
let lastCueTradeId = null, lastAutoSwitchIdx = -999;
let dataKey = '', eqSeries = null, eqRange = { max: 1, min: 0 };
let curActives = [];
const fired = new Set(), seenMk = new Set();

const snap = (ms) => Math.floor(ms / BARS[bar]) * BARS[bar];
const tradePnl = (t) => Number(t.pnl != null ? t.pnl : (t.realized || 0));
const tradeKey = (t) => t.key ? String(t.key).toUpperCase() : String(t.inst || '').toUpperCase().replace('-USDT-SWAP', 'USDT');
const tradeSym = (t) => t.sym || tradeKey(t).replace(/USDT$/, '');
const tradeNotional = (t) => t.notional != null ? Number(t.notional) : (t.qty ? Number(t.qty) * Number(t.open_px) : 0);
const tradeMargin = (t) => {
  if (t.margin != null && Number(t.margin) > 0) return Number(t.margin);
  const lev = parseFloat(t.lev) || 1;
  const nt = tradeNotional(t);
  return nt > 0 ? nt / lev : 0;
};
const tradeRoiPct = (t) => {
  if (t.roi_pct != null && !isNaN(t.roi_pct)) return Number(t.roi_pct);
  const m = tradeMargin(t);
  return m > 0 ? tradePnl(t) / m * 100 : null;
};
const tradeHoldH = (t) => {
  if (t.hold_h != null) return Number(t.hold_h);
  if (t.close_ts != null) return Math.round((t.close_ts - t.open_ts) / 3600000 * 100) / 100;
  return 0;
};
const orderSide = (t, isClose) => (isClose ? t.side === 'short' : t.side === 'long') ? 'B' : 'S';

/* ---------- Sound ---------- */
function beep(freq, dur, type, gain, delay) {
  if (!soundOn) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime + (delay || 0);
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.1, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t0); o.stop(t0 + dur);
  } catch (e) {}
}
const SFX = {
  buy: () => { beep(660, 0.09, 'sine', 0.12); beep(880, 0.14, 'sine', 0.12, 0.07); },
  sell: () => { beep(660, 0.09, 'sine', 0.12); beep(440, 0.14, 'sine', 0.12, 0.07); },
  win: () => { beep(523, 0.08, 'triangle', 0.12); beep(659, 0.08, 'triangle', 0.12, 0.08); beep(784, 0.16, 'triangle', 0.12, 0.16); },
  lose: () => { beep(392, 0.12, 'sawtooth', 0.06); beep(294, 0.22, 'sawtooth', 0.06, 0.12); },
};

/* ---------- Indicators ---------- */
function calcEMA(pre, closes, n) {
  const all = pre.concat(closes), offset = pre.length, out = new Array(closes.length);
  const k = 2 / (n + 1);
  if (all.length >= n) {
    let sum = 0; for (let i = 0; i < n; i++) sum += all[i];
    let ema = sum / n;
    if (n - 1 >= offset) out[n - 1 - offset] = ema;
    for (let i = n; i < all.length; i++) {
      ema = all[i] * k + ema * (1 - k);
      if (i >= offset) out[i - offset] = ema;
    }
  }
  return out;
}
function calcRSI(pre, closes, n) {
  const all = pre.concat(closes), offset = pre.length, out = new Array(closes.length);
  if (all.length <= n) return out;
  let gSum = 0, lSum = 0;
  for (let i = 1; i <= n; i++) {
    const d = all[i] - all[i - 1];
    if (d > 0) gSum += d; else lSum -= d;
  }
  let ag = gSum / n, al = lSum / n;
  const toRsi = (g, l) => l === 0 ? 100 : 100 - 100 / (1 + g / l);
  if (n >= offset) out[n - offset] = toRsi(ag, al);
  for (let i = n + 1; i < all.length; i++) {
    const d = all[i] - all[i - 1];
    ag = (ag * (n - 1) + (d > 0 ? d : 0)) / n;
    al = (al * (n - 1) + (d < 0 ? -d : 0)) / n;
    if (i >= offset) out[i - offset] = toRsi(ag, al);
  }
  return out;
}

function prepSymbolLWC(key) {
  const raw = KCACHE[key]; if (!raw) return;
  const pack = { klines: {}, vol: {}, ind: {} };
  for (const b in BARS) {
    const karr = (raw.klines && raw.klines[b]) || [];
    const varr = raw.has_volume && raw.volumes && raw.volumes[b] ? raw.volumes[b] : null;
    const pre = (raw.warmup && raw.warmup[b]) || [];
    const times = karr.map((k) => toSec(k[0]));
    const closes = karr.map((k) => k[4]);
    pack.klines[b] = karr.map((k, i) => ({ time: times[i], open: k[1], high: k[2], low: k[3], close: k[4] }));
    if (varr) {
      const volVal = (x) => Array.isArray(x) ? Number(x[1] || 0) : Number(x || 0);
      pack.vol[b] = karr.map((k, i) => {
        const val = volVal(varr[i]);
        let sum = 0, cnt = 0;
        for (let j = Math.max(0, i - 19); j <= i; j++) { sum += volVal(varr[j]); cnt++; }
        const sma = cnt ? sum / cnt : 0;
        const surge = sma > 0 && val >= sma * 1.5;
        const col = k[4] >= k[1]
          ? (surge ? 'rgba(10,143,91,0.78)' : 'rgba(10,143,91,0.36)')
          : (surge ? 'rgba(217,56,58,0.78)' : 'rgba(217,56,58,0.36)');
        return { time: times[i], value: val, color: col };
      });
    } else pack.vol[b] = [];
    const toPts = (arr) => {
      const pts = []; for (let i = 0; i < arr.length; i++) if (arr[i] != null && isFinite(arr[i])) pts.push({ time: times[i], value: arr[i] });
      return pts;
    };
    const r20 = calcEMA(pre, closes, 20), r60 = calcEMA(pre, closes, 60), r200 = calcEMA(pre, closes, 200), rRsi = calcRSI(pre, closes, 14);
    pack.ind[b] = { e20: toPts(r20), e60: toPts(r60), e200: toPts(r200), rsi: toPts(rRsi), raw: { e20: r20, e60: r60, e200: r200, rsi: rRsi } };
  }
  LWC_CACHE[key] = pack;
}

function safeRelDir(raw) {
  const s = String(raw || '').trim();
  if (!s || /[:\\?#]/.test(s) || s.startsWith('/') || !/^[A-Za-z0-9_./-]+$/.test(s)) return '';
  return s.endsWith('/') ? s : (s + '/');
}

function sliceSharedKlineData(raw) {
  if (!raw || !raw.klines || !T || !T.meta) return raw;
  const t0 = Number(T.meta.t0_ms);
  const t1 = Number(T.meta.t1_ms);
  if (!Number.isFinite(t0) || t0 <= 0) return raw;
  const padMs = 48 * 3600 * 1000;
  const winStart = t0 - padMs;
  const clipEnd = Boolean(T.meta.klines_slice_end && Number.isFinite(t1) && t1 > t0);
  const winEnd = clipEnd ? (t1 + padMs) : Infinity;
  const klinesOut = {}, volsOut = {}, warmupOut = {};
  for (const b in BARS) {
    const arr = (raw.klines && raw.klines[b]) || [];
    const varr = (raw.has_volume && raw.volumes && raw.volumes[b]) || null;
    const pre = (raw.warmup && raw.warmup[b]) || [];
    if (!arr.length) {
      klinesOut[b] = [];
      if (varr) volsOut[b] = [];
      warmupOut[b] = pre;
      continue;
    }
    let lo = 0;
    while (lo < arr.length && arr[lo][0] < winStart) lo++;
    let hi = arr.length;
    if (clipEnd) while (hi > lo && arr[hi - 1][0] > winEnd) hi--;
    if (lo === 0 && hi === arr.length) {
      klinesOut[b] = arr;
      if (varr) volsOut[b] = varr;
      warmupOut[b] = pre;
    } else {
      klinesOut[b] = arr.slice(lo, hi);
      if (varr) volsOut[b] = varr.slice(lo, hi);
      const trimmedCloses = arr.slice(0, lo).map((r) => r[4]);
      const combined = pre.concat(trimmedCloses);
      warmupOut[b] = combined.slice(Math.max(0, combined.length - 320));
    }
  }
  return Object.assign({}, raw, { klines: klinesOut, volumes: raw.has_volume ? volsOut : {}, warmup: warmupOut });
}

async function fetchSymbolJson(key) {
  const enc = encodeURIComponent(key) + '.json';
  const sharedBase = safeRelDir(T && T.meta && T.meta.klines_base_url);
  let r = null, fromShared = false;
  if (sharedBase) {
    r = await fetch(sharedBase + enc);
    if (r.ok) fromShared = true;
  }
  if (!r || !r.ok) r = await fetch('data/klines/' + enc);
  if (!r.ok) throw new Error('klines/' + key + '.json HTTP ' + r.status);
  const raw = await r.json();
  return fromShared ? sliceSharedKlineData(raw) : raw;
}

async function loadSymbolData(key) {
  if (KCACHE[key]) return KCACHE[key];
  const mask = $('chart-loading'); if (mask) mask.hidden = false;
  try {
    KCACHE[key] = await fetchSymbolJson(key);
    prepSymbolLWC(key);
  } finally { if (mask) mask.hidden = true; }
  return KCACHE[key];
}

function barIdxAt(key, ms) {
  const arr = (KCACHE[key] && KCACHE[key].klines && KCACHE[key].klines[bar]) || [];
  const step = BARS[bar];
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (arr[m][0] + step <= ms) lo = m + 1;
    else if (arr[m][0] > ms) hi = m - 1;
    else return m;
  }
  return -1;
}
function candleAt(key, ms) {
  const arr = (KCACHE[key] && KCACHE[key].klines && KCACHE[key].klines[bar]) || [];
  if (!arr.length) return null;
  const m = barIdxAt(key, ms);
  if (m >= 0) return arr[m];
  if (ms >= arr[arr.length - 1][0]) return arr[arr.length - 1];
  return null;
}
function countUpTo(key, ms) {
  const arr = (KCACHE[key] && KCACHE[key].klines && KCACHE[key].klines[bar]) || [];
  let lo = 0, hi = arr.length - 1, ans = 0;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (arr[m][0] <= ms) { ans = m + 1; lo = m + 1; } else hi = m - 1;
  }
  return ans;
}
function volAt(key, ms) {
  const kd = KCACHE[key];
  if (!kd || !kd.has_volume || !kd.volumes || !kd.volumes[bar]) return null;
  const m = barIdxAt(key, ms); if (m < 0) return null;
  const varr = kd.volumes[bar];
  const volVal = (x) => Array.isArray(x) ? Number(x[1] || 0) : Number(x || 0);
  let sum = 0, cnt = 0;
  for (let j = Math.max(0, m - 19); j <= m; j++) { sum += volVal(varr[j]); cnt++; }
  const v = volVal(varr[m]);
  return { v, r: cnt && sum > 0 ? v / (sum / cnt) : 1 };
}
function idxOfMs(ms) {
  let lo = 0, hi = timeline.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (timeline[m] <= ms) lo = m; else hi = m - 1; }
  return lo;
}

/* Running-leg weighted live PnL: accurate on multi-leg / T-trades when legs_status === 'complete' */
function calcLivePnl(t, curMs) {
  const key = tradeKey(t);
  const c = KCACHE[key] ? candleAt(key, curMs) : null;
  const mark = c ? c[4] : t.open_px;
  const lev = parseFloat(t.lev) || 1;
  let curQty = t.open_px > 0 ? (tradeNotional(t) / t.open_px) : 0;
  if (t.close_ts == null && !t.is_open && Number(t.closed_vol || 0) > 0 && Number(t.qty || 0) > Number(t.closed_vol || 0)) {
    curQty = Number(t.qty) - Number(t.closed_vol);
  }
  let avgPx = t.open_px, partRealized = 0;
  if (t.legs_status === 'complete' && t.legs && t.legs.length) {
    let q = 0, cost = 0, real = 0;
    for (const lg of t.legs) {
      if (lg.ts == null || snap(lg.ts) > curMs) continue;
      const isOpen = lg.side === 'open' || lg.event === 'open' || lg.event === 'add';
      const sz = Number(lg.qty != null ? lg.qty : (lg.size || 0));
      if (isOpen) { cost += sz * Number(lg.px); q += sz; }
      else if (q > 0) {
        const a = cost / q, dq = Math.min(q, sz);
        real += (t.side === 'short' ? (a - Number(lg.px)) : (Number(lg.px) - a)) * dq;
        q -= dq; cost = q > 0 ? a * q : 0;
      }
    }
    if (q > 0) { curQty = q; avgPx = cost / q; partRealized = real; }
  }
  const diff = t.side === 'short' ? (avgPx - mark) : (mark - avgPx);
  const upnl = c ? (diff * curQty + partRealized) : 0;
  const m = curQty ? (avgPx * curQty / lev) : tradeMargin(t);
  const roi = m > 0 ? (upnl / m * 100) : ((diff / avgPx) * lev * 100);
  return { mark, upnl, roi, hasPrice: !!c };
}

/* ---------- Chart creation ---------- */
function mkChart(el) {
  return LightweightCharts.createChart(el, {
    width: el.clientWidth || 900, height: el.clientHeight || 260,
    layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#5C5234', fontSize: 11 },
    grid: { vertLines: { color: '#F8F1D2' }, horzLines: { color: '#F8F1D2' } },
    rightPriceScale: { borderColor: '#EFE2B4', minimumWidth: 70, scaleMargins: { top: 0.08, bottom: 0.24 } },
    timeScale: { borderColor: '#EFE2B4', timeVisible: true, secondsVisible: false, rightOffset: 0, tickMarkFormatter: tickLabel },
    localization: { timeFormatter: (t) => fmtT(fromSec(t)), priceFormatter: (p) => fmtPx(p) },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
  });
}
function mkRsiChart(el) {
  return LightweightCharts.createChart(el, {
    width: el.clientWidth || 900, height: el.clientHeight || 64,
    layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#5C5234', fontSize: 10 },
    grid: { vertLines: { color: '#F8F1D2' }, horzLines: { color: '#FBF6E2' } },
    rightPriceScale: { borderColor: '#EFE2B4', minimumWidth: 70, scaleMargins: { top: 0.1, bottom: 0.1 } },
    timeScale: { visible: false, borderColor: '#EFE2B4', rightOffset: 0 },
    localization: { timeFormatter: (t) => fmtT(fromSec(t)), priceFormatter: (p) => p.toFixed(1) },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
  });
}
function initCharts() {
  for (const sl of slots) {
    charts[sl] = mkChart($('chart-' + sl));
    cSeries[sl] = charts[sl].addCandlestickSeries({
      upColor: '#0A8F5B', downColor: '#D9383A', borderVisible: false, wickUpColor: '#0A8F5B', wickDownColor: '#D9383A',
    });
    vSeries[sl] = charts[sl].addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: '', lastValueVisible: false, priceLineVisible: false });
    vSeries[sl].priceScale().applyOptions({ scaleMargins: { top: 0.79, bottom: 0 } });
    emaSeries[sl] = {
      e20: charts[sl].addLineSeries({ color: '#2563EB', lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }),
      e60: charts[sl].addLineSeries({ color: '#D97706', lineWidth: 1.4, priceLineVisible: false, lastValueVisible: false }),
      e200: charts[sl].addLineSeries({ color: '#7C3AED', lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false }),
    };
    rsiCharts[sl] = mkRsiChart($('rsi-' + sl));
    rsiSeries[sl] = rsiCharts[sl].addLineSeries({
      color: '#7C3AED', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: true,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 5, maxValue: 95 } }),
    });
    rsiSeries[sl].createPriceLine({ price: 70, color: 'rgba(217,56,58,.58)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' });
    rsiSeries[sl].createPriceLine({ price: 30, color: 'rgba(10,143,91,.58)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' });

    charts[sl].timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (r && indOn.rsi && !syncingRsi[sl]) {
        syncingRsi[sl] = true;
        try { rsiCharts[sl].timeScale().setVisibleLogicalRange(r); } catch (e) {}
        syncingRsi[sl] = false;
      }
      renderSlotOverlays(sl);
      updateModeHint();
    });
    rsiCharts[sl].timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (r && indOn.rsi && !syncingRsi[sl]) {
        syncingRsi[sl] = true;
        try { charts[sl].timeScale().setVisibleLogicalRange(r); } catch (e) {}
        syncingRsi[sl] = false;
      }
    });
  }
}

function syncOverlay() {
  for (const sl of slots) {
    const c = charts[sl], box = $('ov-' + sl);
    if (!c || !box) continue;
    let pw = 58, th = 24;
    try { pw = c.priceScale('right').width() || 58; } catch (e) {}
    try { th = c.timeScale().height() || 24; } catch (e) {}
    box.style.right = pw + 'px'; box.style.bottom = th + 'px';
  }
}
function fitCharts() {
  for (const sl of slots) {
    const el = $('chart-' + sl);
    if (el && charts[sl] && el.clientWidth > 0 && el.clientHeight > 0) {
      try { charts[sl].resize(el.clientWidth, el.clientHeight); } catch (e) {}
    }
    const rel = $('rsi-' + sl);
    if (rel && rsiCharts[sl] && indOn.rsi && rel.clientWidth > 0 && rel.clientHeight > 0) {
      try { rsiCharts[sl].resize(rel.clientWidth, rel.clientHeight); } catch (e) {}
    }
  }
  syncOverlay();
}
function syncRsiRanges() {
  if (!indOn.rsi) return;
  for (const sl of slots) {
    if (!charts[sl] || !rsiCharts[sl]) continue;
    try {
      const ro = view === 'all' ? (focus ? 4 : 0) : (focusT ? 10 : 8);
      rsiCharts[sl].timeScale().applyOptions({ rightOffset: ro });
      const r = charts[sl].timeScale().getVisibleLogicalRange();
      if (r) { syncingRsi[sl] = true; rsiCharts[sl].timeScale().setVisibleLogicalRange(r); syncingRsi[sl] = false; }
    } catch (e) { syncingRsi[sl] = false; }
  }
}

/* ---------- Timeline anchor (never blindly symbols[0]) ---------- */
function setBar(b) {
  bar = b;
  const step = BARS[b];
  const anchorKey = (L && L.timeline_anchor && KCACHE[L.timeline_anchor]) ? L.timeline_anchor : slotKey.a;
  const arr = (KCACHE[anchorKey] && KCACHE[anchorKey].klines && KCACHE[anchorKey].klines[b]) || [];
  if (arr.length) {
    timeline = arr.map((r) => r[0]);
  } else {
    // Synthetic uniform UTC grid fallback
    const t0 = snap(T.meta.t0_ms || Math.min(...T.trades.map((x) => x.open_ts)));
    const t1 = snap(T.meta.t1_ms || Math.max(...T.trades.map((x) => x.close_ts || x.open_ts)));
    timeline = [];
    for (let ts = t0; ts <= t1; ts += step) timeline.push(ts);
  }
  idx = Math.min(idx, Math.max(0, timeline.length - 1));
  dataKey = '';
  seenMk.clear();
  fired.clear();
  buildEquitySeries();
}

function buildEquitySeries() {
  const n = timeline.length;
  const initCap = (L.equity_mode === 'account_balance' && T.meta.init_capital) ? Number(T.meta.init_capital) : 0;
  const lock = new Array(n), up = new Array(n), eq = new Array(n), closes = [];
  const tInfo = T.trades.map((t) => {
    const partialReal = (t.close_ts == null && !t.is_open && tradePnl(t) !== 0);
    const lastLegTs = (partialReal && t.legs && t.legs.length) ? snap(t.legs[t.legs.length - 1].ts) : null;
    return { t, key: tradeKey(t), oc: snap(t.open_ts), cc: t.close_ts != null ? snap(t.close_ts) : Infinity, partialReal, partTs: lastLegTs || (n ? timeline[n - 1] : Infinity), pnl: tradePnl(t) };
  });
  let real = 0, mx = initCap || 1, mn = initCap || 0;
  for (let i = 0; i < n; i++) {
    const ms = timeline[i];
    let floating = 0;
    for (const it of tInfo) {
      if (it.cc === ms) { real += it.pnl; closes.push({ i, v: initCap + real }); }
      else {
        if (it.partialReal && it.partTs === ms) { real += it.pnl; closes.push({ i, v: initCap + real }); }
        if (it.oc <= ms && ms < it.cc && KCACHE[it.key]) {
          floating += calcLivePnl(it.t, ms).upnl;
        }
      }
    }
    lock[i] = initCap + real;
    up[i] = floating;
    eq[i] = initCap + real + floating;
    if (eq[i] > mx) mx = eq[i];
    if (eq[i] < mn) mn = eq[i];
    if (lock[i] > mx) mx = lock[i];
    if (lock[i] < mn) mn = lock[i];
  }
  eqSeries = { n, lock, up, eq, closes, initCap };
  eqRange = { max: mx, min: Math.min(0, mn) };
}
function eqStats(m) {
  if (!eqSeries || m <= 0) return { peak: 0, peakAt: 0, mdd: 0, ddAt: 0 };
  let peak = -Infinity, peakAt = 0, mdd = 0, ddAt = 0;
  for (let i = 0; i < m; i++) {
    const v = L.equity_mode === 'account_balance' ? eqSeries.eq[i] : eqSeries.lock[i];
    if (v > peak) { peak = v; peakAt = i; }
    const dd = v - peak;
    if (dd < mdd) { mdd = dd; ddAt = i; }
  }
  return { peak, peakAt, mdd, ddAt };
}

function clearPriceLines() {
  for (const pl of priceLines) { try { pl.s.removePriceLine(pl.l); } catch (e) {} }
  priceLines = [];
}
function setChartData(curMs) {
  const indSig = (indOn.vol ? 1 : 0) + '' + (indOn.ema ? 1 : 0) + '' + (indOn.rsi ? 1 : 0);
  const key = view + '|' + bar + '|' + indSig + '|' + slotKey.a + '|' + slotKey.b + '|' + (view === 'all' ? 'full' : idx);
  if (key === dataKey) return;
  dataKey = key;
  for (const sl of slots) {
    const sk = slotKey[sl];
    const pack = LWC_CACHE[sk];
    if (!pack) continue;
    const f = pack.klines[bar] || [];
    const v = pack.vol[bar] || [];
    const ind = pack.ind[bar];
    const n = view === 'all' ? f.length : countUpTo(sk, curMs);
    cSeries[sl].setData(view === 'all' ? f : f.slice(0, n));
    const hasVol = !!(KCACHE[sk] && KCACHE[sk].has_volume && indOn.vol);
    vSeries[sl].setData(hasVol ? (view === 'all' ? v : v.slice(0, n)) : []);
    charts[sl].priceScale('right').applyOptions({ scaleMargins: hasVol ? { top: 0.08, bottom: 0.24 } : { top: 0.06, bottom: 0.05 } });
    for (const ek of ['e20', 'e60', 'e200']) {
      if (!indOn.ema || !ind) { emaSeries[sl][ek].setData([]); continue; }
      const pts = ind[ek];
      emaSeries[sl][ek].setData(view === 'all' ? pts : (pts.length === f.length ? pts.slice(0, n) : pts.filter((p) => fromSec(p.time) <= curMs)));
    }
    if (!indOn.rsi || !ind) rsiSeries[sl].setData([]);
    else {
      const pts = ind.rsi;
      rsiSeries[sl].setData(view === 'all' ? pts : (pts.length === f.length ? pts.slice(0, n) : pts.filter((p) => fromSec(p.time) <= curMs)));
    }
  }
}

/* ---------- Header Readout ---------- */
function updateHeaderReadout(sl, ms, isHover) {
  const sk = slotKey[sl]; if (!sk) return;
  const c = candleAt(sk, ms);
  $(sl + '-px-lbl').textContent = isHover ? fmtMD(ms) : '最新';
  $(sl + '-px').textContent = c ? fmtPx(c[4]) : '—';
  const vEl = $(sl + '-vol');
  const vb = volAt(sk, ms);
  if (vb) {
    vEl.textContent = '成交额 ' + fmtVolUSDT(vb.v) + ' (' + vb.r.toFixed(2) + '×)';
    vEl.classList.toggle('surge', vb.r >= 1.5);
  } else { vEl.textContent = ''; vEl.classList.remove('surge'); }

  const iEl = $(sl + '-ind'), rLbl = $('rsi-lbl-' + sl);
  const m = barIdxAt(sk, ms);
  const rawInd = LWC_CACHE[sk] && LWC_CACHE[sk].ind[bar] && LWC_CACHE[sk].ind[bar].raw;
  let ih = '';
  if (rawInd && m >= 0) {
    if (indOn.ema) {
      if (rawInd.e20[m] != null) ih += '<span class="e20">E20 ' + fmtPx(rawInd.e20[m]) + '</span>';
      if (rawInd.e60[m] != null) ih += '<span class="e60">E60 ' + fmtPx(rawInd.e60[m]) + '</span>';
      if (rawInd.e200[m] != null) ih += '<span class="e200">E200 ' + fmtPx(rawInd.e200[m]) + '</span>';
    }
    const rv = rawInd.rsi[m];
    if (rv != null) {
      const cls = rv >= 70 ? ' hi' : (rv <= 30 ? ' lo' : '');
      if (indOn.rsi) ih += '<span class="rsi' + cls + '">RSI14 ' + rv.toFixed(1) + '</span>';
      rLbl.textContent = 'RSI(14) ' + rv.toFixed(1) + (rv >= 70 ? ' · 超买' : (rv <= 30 ? ' · 超卖' : ''));
      rLbl.className = 'rsi-lbl' + cls;
    }
  }
  iEl.innerHTML = ih;
}

/* ---------- Markers + HF Cluster Aggregation ---------- */
function buildMarkers(curMs) {
  for (const sl of slots) {
    curMarkers[sl] = [];
    const sk = slotKey[sl]; if (!sk) continue;
    if (focusT) {
      if (tradeKey(focusT) !== sk) continue;
      const rev = view === 'play' && !soloUnlock;
      const oc = snap(focusT.open_ts), cc = focusT.close_ts != null ? snap(focusT.close_ts) : null;
      if (!rev || oc <= curMs) curMarkers[sl].push(mkTradeMark(focusT, false, oc, true));
      if (cc != null && (!rev || cc <= curMs)) curMarkers[sl].push(mkTradeMark(focusT, true, cc, true));
      for (const lg of (focusT.legs || [])) {
        if (lg.ts == null) continue;
        const ls = snap(lg.ts);
        if (!rev || ls <= curMs) curMarkers[sl].push(mkLegMark(focusT, lg, ls));
      }
      continue;
    }
    const reveal = view === 'play';
    const list = T.trades.filter((t) => tradeKey(t) === sk);
    if (clusterMode && view === 'all') {
      const bMs = L.cluster_bucket === 'hour' ? 3600000 : (L.cluster_bucket === 'session_6h' ? 21600000 : 86400000);
      const buckets = new Map();
      for (const t of list) {
        const ref = t.close_ts != null ? t.close_ts : t.open_ts;
        const bk = Math.floor((ref + TZ) / bMs) * bMs - TZ;
        if (!buckets.has(bk)) buckets.set(bk, []);
        buckets.get(bk).push(t);
      }
      for (const [bk, ts] of buckets.entries()) {
        if (ts.length === 1) {
          const t = ts[0];
          curMarkers[sl].push(mkTradeMark(t, false, snap(t.open_ts), false));
          if (t.close_ts != null) curMarkers[sl].push(mkTradeMark(t, true, snap(t.close_ts), false));
        } else {
          const net = ts.reduce((s, x) => s + tradePnl(x), 0);
          const ms = snap(bk);
          const c = candleAt(sk, ms);
          const txt = ts.length + '单 ' + fmtShortUSD(net);
          curMarkers[sl].push({
            cluster: true, trades: ts, time: toSec(ms), ms,
            hi: c ? c[2] : ts[0].open_px, lo: c ? c[3] : ts[0].open_px,
            above: net < 0, cls: 'cluster ' + (net >= 0 ? 'win' : 'lose'),
            text: txt, w: Math.max(70, txt.length * 7.8 + 16), h: 19,
            key: 'cl|' + sk + '|' + bk,
          });
        }
      }
      continue;
    }
    for (const t of list) {
      const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : null;
      if (!reveal || oc <= curMs) curMarkers[sl].push(mkTradeMark(t, false, oc, false));
      if (cc != null && (!reveal || cc <= curMs)) curMarkers[sl].push(mkTradeMark(t, true, cc, false));
      if (showLegs && (t.legs || []).length >= 2) {
        for (const lg of t.legs) {
          if (lg.ts == null) continue;
          const ls = snap(lg.ts);
          if (!reveal || ls <= curMs) curMarkers[sl].push(mkLegMark(t, lg, ls));
        }
      }
    }
  }
}

function mkTradeMark(t, isClose, ms, solo) {
  const b = orderSide(t, isClose) === 'B';
  const sk = tradeKey(t);
  const c = candleAt(sk, ms);
  const p = isClose ? t.close_px : t.open_px;
  return {
    time: toSec(ms), hi: c ? c[2] : p, lo: c ? c[3] : p, above: !b,
    cls: (b ? 'b' : 's') + (isClose ? ' hollow' : '') + (solo ? ' wide' : ''),
    text: solo ? (b ? '买 @' : '卖 @') + fmtPx(p) : (b ? 'B' : 'S') + t.id,
    w: solo ? 104 : 26, h: solo ? 20 : 15, t, isClose,
    key: sk + (isClose ? '|c' : '|o') + t.id + '|' + ms,
  };
}
function mkLegMark(t, lg, ms) {
  const isOpen = lg.side === 'open' || lg.event === 'open' || lg.event === 'add';
  const b = t.side === 'short' ? !isOpen : isOpen;
  const sk = tradeKey(t);
  const c = candleAt(sk, ms);
  const qty = Number(lg.qty != null ? lg.qty : (lg.size || 0));
  const sz = qty >= 1000 ? (qty / 1000).toFixed(qty % 1000 === 0 ? 0 : 1) + 'k' : String(Math.round(qty * 100) / 100);
  return {
    time: toSec(ms), hi: c ? c[2] : lg.px, lo: c ? c[3] : lg.px, above: !b,
    cls: 'leg ' + (b ? 'b' : 's') + (isOpen ? '' : ' hollow'),
    text: (b ? '买' : '卖') + sz, w: 44, h: 14, leg: true, t, lg,
    key: sk + '|leg|' + t.id + '|' + lg.ts + '|' + qty,
  };
}

function renderMarkers(sl) {
  const box = $('mk-' + sl), c = charts[sl], s = cSeries[sl];
  if (!box || !c || !s) return;
  const W = box.clientWidth, H = box.clientHeight;
  if (W <= 0 || H <= 0) { box.innerHTML = ''; return; }
  const placed = [], items = [];
  for (const m of curMarkers[sl]) {
    let x = null, y = null;
    try { x = c.timeScale().timeToCoordinate(m.time); y = s.priceToCoordinate(m.above ? m.hi : m.lo); } catch (e) {}
    if (x == null || y == null || !isFinite(x) || !isFinite(y) || x < -2 || x > W + 2) continue;
    const half = Math.min(m.w / 2, Math.max(8, W / 2 - 4));
    const cx = Math.max(half + 4, Math.min(W - half - 4, x));
    const maxY = Math.max(20, H - (indOn.vol && KCACHE[slotKey[sl]]?.has_volume ? H * 0.22 : 6));
    const cy = Math.max(4, Math.min(maxY - 4, y));
    items.push({ m, x: cx, y: cy, maxTop: Math.max(2, maxY - m.h - 2) });
  }
  const order = items.slice().sort((a, b) => (a.m.above === b.m.above ? a.x - b.x : (a.m.above ? -1 : 1)));
  let htmlOut = '';
  for (const it of order) {
    const mh = it.m.h, mw = it.m.w, gap = 3;
    let best = null;
    for (let k = 0; k < 12; k++) {
      const top = it.m.above ? it.y - 5 - k * (mh + gap) - mh : it.y + 5 + k * (mh + gap);
      if (top < 2 || top > it.maxTop) continue;
      const l = it.x - mw / 2 - 2, r = it.x + mw / 2 + 2;
      if (!placed.some((p) => !(r <= p.l || l >= p.r || top + mh <= p.t || top >= p.b))) { best = top; break; }
    }
    if (best === null) {
      const start = it.m.above ? 2 : it.maxTop;
      const step = it.m.above ? (mh + gap) : -(mh + gap);
      for (let top = start; it.m.above ? top <= it.maxTop : top >= 2; top += step) {
        const l = it.x - mw / 2 - 2, r = it.x + mw / 2 + 2;
        if (!placed.some((p) => !(r <= p.l || l >= p.r || top + mh <= p.t || top >= p.b))) { best = top; break; }
      }
    }
    if (best === null) best = Math.max(2, Math.min(it.maxTop, it.m.above ? it.y - 5 - mh : it.y + 5));
    placed.push({ l: it.x - mw / 2 - 2, r: it.x + mw / 2 + 2, t: best - 1, b: best + mh + 1 });
    htmlOut += '<div class="mk ' + it.m.cls + '" data-midx="' + curMarkers[sl].indexOf(it.m) +
      '" style="left:' + it.x.toFixed(1) + 'px;top:' + best.toFixed(1) + 'px">' + esc(it.m.text) + '</div>';
  }
  box.innerHTML = htmlOut;
  box.querySelectorAll('.mk.cluster').forEach((el) => {
    el.onclick = () => {
      const m = curMarkers[sl][+el.dataset.midx];
      if (!m || !m.trades || !m.trades.length) return;
      clusterMode = false;
      $('chk-cluster').checked = false;
      jumpToTrade(m.trades[0]);
    };
  });
}

function renderQuoteDots(sl) {
  const box = $('qt-' + sl), c = charts[sl], s = cSeries[sl];
  curQuotes[sl] = [];
  if (!box || !c || !s || !indOn.quotes || !L.features.enable_quotes) { if (box) box.innerHTML = ''; return; }
  const W = box.clientWidth, H = box.clientHeight; if (W <= 0 || H <= 0) { box.innerHTML = ''; return; }
  const sk = slotKey[sl], curMs = timeline[idx] || 0;
  const src = focusT
    ? (tradeKey(focusT) === sk ? (focusT.quotes || []) : [])
    : (T.posts || []).filter((p) => (p.symbols || []).some((sym) => sym === sk || sym === sk.replace(/USDT$/, '')));
  const guard = !!(view === 'play' && (!focusT || !soloUnlock));
  let h = '';
  for (const q of src) {
    if (guard && q.ts > curMs + BARS[bar] - 1) continue;
    const ms = snap(q.ts);
    const barC = candleAt(sk, ms);
    let x = null, y = null;
    try { x = c.timeScale().timeToCoordinate(toSec(ms)); y = s.priceToCoordinate(barC ? barC[2] : (cSeries[sl].options().lastValueVisible ? 0 : 0)); } catch (e) {}
    if (x == null || !isFinite(x) || x < 8 || x > W - 8) continue;
    const topY = (y != null && isFinite(y)) ? Math.max(14, Math.min(H * 0.72, y - 22)) : 18;
    const qi = curQuotes[sl].length;
    curQuotes[sl].push({ q, x, y: topY });
    const dCls = q.dir > 0 ? 'bull' : (q.dir < 0 ? 'bear' : 'neu');
    const url = safeHttpUrl(q.url);
    h += '<a class="qdot ' + dCls + '" data-qidx="' + qi + '" href="' + esc(url || '#') + '" target="_blank" rel="noopener noreferrer" style="left:' + x.toFixed(1) + 'px;top:' + topY.toFixed(1) + 'px">💬</a>';
  }
  box.innerHTML = h;
  box.querySelectorAll('.qdot').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      const it = curQuotes[sl][+el.dataset.qidx]; if (!it) return;
      const tip = $('tip-' + sl);
      tip.innerHTML = '<b>💬 原话 · ' + esc(it.q.sgt || fmtMD(it.q.ts)) + '</b><div class="tip-qt">' + esc(String(it.q.text || '').slice(0, 220)) + '</div><i>点击打开原帖 ↗</i>';
      tip.style.display = 'block';
      tip.style.left = Math.max(6, Math.min(W - 290, it.x + 12)) + 'px';
      tip.style.top = Math.max(6, Math.min(H - 120, it.y - 20)) + 'px';
    });
    el.addEventListener('mouseleave', () => { $('tip-' + sl).style.display = 'none'; });
  });
}

function renderAiLayer(sl) {
  const box = $('ai-' + sl), c = charts[sl], s = cSeries[sl];
  if (!box || !c || !s) return;
  const sk = slotKey[sl];
  const hasVol = !!(KCACHE[sk] && KCACHE[sk].has_volume && indOn.vol);
  const volChrome = hasVol ? '<div class="ai-vol-sep"></div>' : '';
  const rev = (focusT && tradeKey(focusT) === sk && AI && AI.reviews) ? AI.reviews[String(focusT.id)] : null;
  if (!rev || !showAiOverlay) { box.innerHTML = volChrome; return; }
  const W = box.clientWidth, H = box.clientHeight; if (W <= 0 || H <= 0) { box.innerHTML = ''; return; }
  const maxY = hasVol ? H * 0.77 : H * 0.94;
  let h = volChrome;
  const placedC = [], leftTagYs = [];
  const mkBox = $('mk-' + sl);
  if (mkBox) mkBox.querySelectorAll('.mk').forEach((m) => {
    const mx = parseFloat(m.style.left), my = parseFloat(m.style.top);
    if (isFinite(mx) && isFinite(my)) placedC.push({ x: mx, y: my, w: m.classList.contains('wide') ? 104 : 34, h: 24 });
  });
  for (const z of (rev.zones || [])) {
    let y1 = null, y2 = null;
    try { y1 = s.priceToCoordinate(z.hi); y2 = s.priceToCoordinate(z.lo); } catch (e) {}
    if (y1 == null || y2 == null || !isFinite(y1) || !isFinite(y2)) continue;
    let top = Math.min(y1, y2), bot = Math.max(y1, y2);
    if (bot < 0 || top > maxY) continue;
    if (bot - top < 16) { const mid = (top + bot) / 2; top = mid - 8; bot = mid + 8; }
    top = Math.max(2, top); bot = Math.min(maxY, bot);
    const zH = Math.max(14, bot - top), zMid = top + zH / 2;
    leftTagYs.push(zMid);
    const zw = Math.min(280, String(z.label).length * 9 + 22);
    placedC.push({ x: 8 + zw / 2, y: zMid, w: zw, h: 22 });
    h += '<div class="ai-zone ' + esc(z.type || z.kind || 'flip') + '" style="top:' + top.toFixed(1) + 'px;height:' + zH.toFixed(1) + 'px"><span class="ai-ztag">' + esc(z.label) + '</span></div>';
  }
  const soloPlay = !!(focusT && view === 'play');
  const curMs = timeline[idx];
  const hideSlPre = soloPlay && !soloUnlock && curMs < snap(focusT.open_ts);
  if (!hideSlPre) {
    for (const ln of (rev.lines || [])) {
      let y = null; try { y = s.priceToCoordinate(ln.px); } catch (e) {}
      if (y == null || !isFinite(y) || y < 8 || y > maxY) continue;
      let tc = y - 2, hitLeft = false;
      for (const zy of leftTagYs) {
        if (Math.abs(tc - zy) < 21) {
          const ty = y <= zy ? zy - 22 : zy + 22;
          if (ty >= 12 && ty <= maxY - 12 && !leftTagYs.some((o) => Math.abs(ty - o) < 18)) tc = ty;
          else hitLeft = true;
        }
      }
      const slStyle = 'top:' + (tc - 9 - y).toFixed(1) + 'px' + (hitLeft ? ';left:auto;right:8px' : '');
      h += '<div class="ai-slline" style="top:' + y.toFixed(1) + 'px"><span class="ai-sltag" style="' + slStyle + '">' + esc(ln.label) + '</span></div>';
    }
  }
  let svgLines = '';
  for (const co of (rev.callouts || [])) {
    if (soloPlay && !soloUnlock && (co.is_exit ? (focusT.close_ts == null || curMs < snap(focusT.close_ts)) : snap(co.ts) > curMs)) continue;
    let ax = null, ay = null;
    try { ax = c.timeScale().timeToCoordinate(toSec(snap(co.ts))); ay = s.priceToCoordinate(co.px); } catch (e) {}
    if (ax == null || ay == null || !isFinite(ax) || !isFinite(ay) || ax < 10 || ax > W - 10 || ay < 6 || ay > maxY) continue;
    const coTxt = co.txt != null ? co.txt : (co.text || '');
    const bw = Math.min(250, String(coTxt).length * 9 + 24), bh = 24;
    let lx = Math.max(bw / 2 + 8, Math.min(W - bw / 2 - 8, ax + (co.dx || 0)));
    let ly = Math.max(16, Math.min(maxY - bh / 2 - 4, ay + (co.dy || (co.pos === 'above' ? -36 : 36))));
    const collides = (tx, ty) => placedC.some((p) => Math.abs(p.x - tx) < (p.w + bw) * 0.48 && Math.abs(p.y - ty) < ((p.h || bh) + bh) * 0.5 + 3);
    if (collides(lx, ly)) {
      const dirY = co.pos === 'above' ? -1 : 1;
      for (const [cx, cy] of [[lx, ly + dirY * 26], [lx, ly - dirY * 26], [lx + 80, ly], [lx - 80, ly], [lx, ly + dirY * 52], [lx, ly - dirY * 52]]) {
        const nx = Math.max(bw / 2 + 8, Math.min(W - bw / 2 - 8, cx)), ny = Math.max(16, Math.min(maxY - bh / 2 - 4, cy));
        if (!collides(nx, ny)) { lx = nx; ly = ny; break; }
      }
    }
    placedC.push({ x: lx, y: ly, w: bw, h: bh });
    const stroke = co.tone === 'down' ? '#D9383A' : (co.tone === 'up' ? '#0A8F5B' : (co.tone === 'info' ? '#2563EB' : '#D97706'));
    svgLines += '<line x1="' + ax.toFixed(1) + '" y1="' + ay.toFixed(1) + '" x2="' + lx.toFixed(1) + '" y2="' + ly.toFixed(1) + '" stroke="' + stroke + '" stroke-width="1.3" stroke-dasharray="3 2" opacity="0.85"/><circle cx="' + ax.toFixed(1) + '" cy="' + ay.toFixed(1) + '" r="3.6" fill="' + stroke + '" stroke="#fff" stroke-width="1.5"/>';
    h += '<div class="ai-callout ' + esc(co.tone || 'warn') + '" style="left:' + lx.toFixed(1) + 'px;top:' + ly.toFixed(1) + 'px">' + esc(coTxt) + '</div>';
  }
  if (svgLines) h = '<svg class="ai-svg" viewBox="0 0 ' + W + ' ' + H + '">' + svgLines + '</svg>' + h;
  box.innerHTML = h;
}

function renderPosLabels(sl) {
  const box = $('pl-' + sl), s = cSeries[sl];
  if (!box || !s) return;
  if (focusT) { box.innerHTML = ''; return; }
  const sk = slotKey[sl];
  let h = '';
  for (const t of curActives) {
    if (tradeKey(t) !== sk) continue;
    let y = null; try { y = s.priceToCoordinate(t.open_px); } catch (e) {}
    if (y == null || !isFinite(y)) continue;
    const cls = t._pnl >= 0 ? 'up' : 'down';
    h += '<div class="plabel ' + cls + '" style="top:' + y.toFixed(1) + 'px">#' + esc(t.id) + ' ' + (t.side === 'short' ? '空' : '多') + ' ' + esc(t.lev || '') + ' · ' + fmtSig(t._pnl) + '</div>';
  }
  box.innerHTML = h;
}
function renderNowLine(sl) {
  const box = $('nw-' + sl), c = charts[sl];
  if (!box || !c) return;
  let el = box.querySelector('.nowline');
  if (view !== 'all' || (focusT && !playing)) { if (el) el.remove(); return; }
  let x = null; try { x = c.timeScale().timeToCoordinate(toSec(timeline[idx])); } catch (e) {}
  if (x == null || !isFinite(x)) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.className = 'nowline'; box.appendChild(el); }
  el.style.left = x.toFixed(1) + 'px';
}
function renderSlotOverlays(sl) {
  renderPosLabels(sl); renderNowLine(sl); renderMarkers(sl); renderQuoteDots(sl); renderAiLayer(sl);
}
function renderAllOverlays() { for (const sl of slots) renderSlotOverlays(sl); updateModeHint(); }

/* ---------- Equity curve ---------- */
function drawEquity() {
  const box = $('chart-eq'); if (!box || !eqSeries) return;
  const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  const n = eqSeries.n, m = Math.min(idx + 1, n);
  if (m < 2) { box.innerHTML = '<div class="eq-empty">播放或拖动时间轴查看曲线</div>'; return; }
  const pad = { l: 8, r: 74, t: 22, b: 18 }, x0 = pad.l, x1 = W - pad.r, y0 = pad.t, y1 = H - pad.b;
  const vmax = eqRange.max, vmin = eqRange.min;
  const X = (i) => x0 + (n <= 1 ? 0 : i / (n - 1)) * (x1 - x0);
  const Y = (v) => y1 - (v - vmin) / ((vmax - vmin) || 1) * (y1 - y0);
  const f1 = (v) => v.toFixed(1);
  const stepI = Math.max(1, Math.ceil(m / 240));
  const ids = []; for (let i = 0; i < m; i += stepI) ids.push(i); if (ids[ids.length - 1] !== m - 1) ids.push(m - 1);
  let lockD = 'M' + f1(X(0)) + ' ' + f1(Y(eqSeries.lock[0])), prev = eqSeries.lock[0];
  for (const c of eqSeries.closes) { if (c.i > idx) break; lockD += 'L' + f1(X(c.i)) + ' ' + f1(Y(prev)) + 'L' + f1(X(c.i)) + ' ' + f1(Y(c.v)); prev = c.v; }
  lockD += 'L' + f1(X(m - 1)) + ' ' + f1(Y(prev));
  const zeroY = Y(Math.max(vmin, 0));
  const lockArea = 'M' + f1(X(0)) + ' ' + f1(zeroY) + 'L' + lockD.slice(1) + 'L' + f1(X(m - 1)) + ' ' + f1(zeroY) + 'Z';
  let eqD = ''; for (let k = 0; k < ids.length; k++) eqD += (k ? 'L' : 'M') + f1(X(ids[k])) + ' ' + f1(Y(eqSeries.eq[ids[k]]));
  let svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
  for (const tv of [vmax, (vmax + vmin) / 2, vmin]) {
    svg += '<line x1="' + x0 + '" y1="' + f1(Y(tv)) + '" x2="' + x1 + '" y2="' + f1(Y(tv)) + '" stroke="#F3EBC8" stroke-width="1"/>' +
      '<text x="' + (x1 + 6) + '" y="' + f1(Y(tv) + 3.5) + '" font-size="10" fill="#5C5234">' + esc(fmtShortUSD(tv)) + '</text>';
  }
  svg += '<path d="' + lockArea + '" fill="rgba(255,216,77,.32)"/>' +
    '<path d="' + lockD + '" fill="none" stroke="#E8A200" stroke-width="1.6" stroke-dasharray="4 3"/>' +
    '<path d="' + eqD + '" fill="none" stroke="#1F1B10" stroke-width="2"/>' +
    '<line x1="' + f1(X(idx)) + '" y1="' + y0 + '" x2="' + f1(X(idx)) + '" y2="' + y1 + '" stroke="#1F1B10" stroke-width="1" stroke-dasharray="3 3"/>' +
    '<circle cx="' + f1(X(idx)) + '" cy="' + f1(Y(eqSeries.eq[idx])) + '" r="4" fill="#1F1B10" stroke="#fff" stroke-width="1.5"/>' +
    '<text x="' + x0 + '" y="' + (H - 4) + '" font-size="9.5" fill="#9A8F6E">' + esc(fmtMD(timeline[0])) + '</text>' +
    '<text x="' + (x1 - 70) + '" y="' + (H - 4) + '" font-size="9.5" fill="#9A8F6E">' + esc(fmtMD(timeline[n - 1])) + '</text></svg>';
  box.innerHTML = svg;
}

/* ---------- Core render ---------- */
function render() {
  if (!timeline.length) return;
  const curMs = timeline[idx];
  setChartData(curMs);
  clearPriceLines();
  buildMarkers(curMs);

  let realized = 0, closedCount = 0, winCount = 0;
  const actives = [];
  for (const t of T.trades) {
    const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : Infinity;
    const isPartialReal = (t.close_ts == null && !t.is_open && tradePnl(t) !== 0);
    const partTs = (isPartialReal && t.legs && t.legs.length) ? snap(t.legs[t.legs.length - 1].ts) : (timeline.length ? timeline[timeline.length - 1] : Infinity);
    if (cc <= curMs) { realized += tradePnl(t); closedCount++; if (tradePnl(t) > 0) winCount++; }
    else {
      if (isPartialReal && partTs <= curMs) { realized += tradePnl(t); closedCount++; if (tradePnl(t) > 0) winCount++; }
      if (oc <= curMs) actives.push(t);
    }
  }
  let upnl = 0;
  for (const t of actives) {
    const lv = calcLivePnl(t, curMs);
    t._mark = lv.mark; t._pnl = lv.upnl; t._roi = lv.roi;
    if (lv.hasPrice) upnl += lv.upnl;
    if (!focusT) {
      for (const sl of slots) if (slotKey[sl] === tradeKey(t)) {
        priceLines.push({ s: cSeries[sl], l: cSeries[sl].createPriceLine({ price: t.open_px, color: t.side === 'short' ? '#D9383A' : '#0A8F5B', lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '' }) });
      }
    }
  }
  if (focusT) {
    const sk = tradeKey(focusT);
    const rev = view === 'play' && !soloUnlock;
    const oc = snap(focusT.open_ts), cc = focusT.close_ts != null ? snap(focusT.close_ts) : null;
    for (const sl of slots) if (slotKey[sl] === sk) {
      if (!rev || oc <= curMs) priceLines.push({ s: cSeries[sl], l: cSeries[sl].createPriceLine({ price: focusT.open_px, color: focusT.side === 'short' ? '#D9383A' : '#0A8F5B', lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '开仓' }) });
      if (focusT.close_px != null && (!rev || (cc != null && cc <= curMs))) priceLines.push({ s: cSeries[sl], l: cSeries[sl].createPriceLine({ price: focusT.close_px, color: tradePnl(focusT) >= 0 ? '#0A8F5B' : '#D9383A', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '平仓' }) });
    }
  }

  curActives = actives;
  renderAllOverlays();
  updateSoloBarState(curMs);
  drawEquity();

  const base = L.equity_mode === 'account_balance' ? Number(T.meta.init_capital || 0) : 0;
  const dyn = base + realized + upnl;
  $('p-equity').textContent = L.equity_mode === 'account_balance' ? fmtUSD(dyn) : fmtSig(dyn);
  $('p-equity').className = dyn >= 0 ? 'up' : 'down';
  const st = eqStats(Math.min(idx + 1, eqSeries ? eqSeries.n : 0));
  $('acct-sub').innerHTML = '峰值 ' + esc(fmtUSD(st.peak)) + ' · 最大回撤 <span class="dn">' + esc(fmtShortUSD(st.mdd)) + '</span>';
  $('p-realized').textContent = fmtSig(realized); $('p-realized').className = realized >= 0 ? 'up' : 'down';
  $('p-upnl').textContent = fmtSig(upnl); $('p-upnl').className = upnl > 0 ? 'up' : (upnl < 0 ? 'down' : '');
  $('p-count').textContent = closedCount + ' / ' + T.trades.length;
  $('p-wr').textContent = closedCount ? (winCount / closedCount * 100).toFixed(1) + '%' : '—';
  if (L.features.enable_quotes) {
    $('p-posts').textContent = (T.posts || []).filter((p) => p.ts <= curMs + BARS[bar]).length + ' / ' + (T.posts || []).length;
  }
  if (T.anchors && T.anchors.length) {
    let wd = 0; for (const a of T.anchors) if (a.withdraw && a.ts < curMs + BARS[bar]) wd = a.withdraw;
    $('p-wd').textContent = fmtUSD(wd);
  }
  $('p-time').textContent = fmtT(curMs);
  $('clock').textContent = fmtT(curMs);
  $('p-prog').style.width = (timeline.length > 1 ? (idx / (timeline.length - 1) * 100) : 0).toFixed(1) + '%';

  for (const sl of slots) {
    updateHeaderReadout(sl, hoverMs[sl] != null ? hoverMs[sl] : curMs, hoverMs[sl] != null);
    const list = actives.filter((t) => tradeKey(t) === slotKey[sl]);
    const bEl = $('badge-' + sl);
    bEl.textContent = list.length ? list.map((t) => (t.side === 'short' ? '空' : '多') + '#' + t.id).join(' ') : '空仓';
    bEl.className = 'pos-badge' + (list.length ? ' ' + list[0].side : '');
  }

  // Symbar live breathing dots
  const actBySym = new Map();
  for (const t of actives) { const k = tradeKey(t); if (!actBySym.has(k)) actBySym.set(k, []); actBySym.get(k).push(t); }
  document.querySelectorAll('#symbar .symbtn').forEach((btn) => {
    const list = actBySym.get(btn.dataset.key);
    btn.classList.toggle('live-long', !!(list && list.some((x) => x.side === 'long')));
    btn.classList.toggle('live-short', !!(list && !list.some((x) => x.side === 'long') && list.some((x) => x.side === 'short')));
  });

  // Active positions cards
  if (actives.length) {
    $('pos-empty').style.display = 'none'; $('pos-body').style.display = 'block';
    $('pos-count').textContent = actives.length + ' 个在场';
    $('pos-list').innerHTML = actives.slice(0, 12).map((t) => {
      const k = tradeKey(t), cls = t._pnl >= 0 ? 'up' : 'down';
      return '<div class="poscard" data-tid="' + esc(t.id) + '">' +
        '<div class="pos-head"><span class="coin">' + logoHtml(k) + '</span><span class="pos-sym">' + esc(tradeSym(t)) + '</span>' +
        '<span class="side ' + esc(t.side) + '">' + (t.side === 'short' ? '空' : '多') + '</span><span class="lev">' + esc(t.lev || '') + '</span><span class="pid">#' + esc(t.id) + '</span></div>' +
        '<div class="pos-grid"><div><label>开仓均价</label><b>' + fmtPx(t.open_px) + '</b></div><div><label>估算浮盈</label><b class="' + cls + '">' + (KCACHE[k] ? fmtSig(t._pnl) : '切图算') + '</b></div></div></div>';
    }).join('');
    $('pos-list').querySelectorAll('.poscard').forEach((card) => {
      card.onclick = () => { const t = T.trades.find((x) => String(x.id) === card.dataset.tid); if (t) jumpToTrade(t); };
    });
  } else {
    $('pos-empty').style.display = 'block'; $('pos-body').style.display = 'none'; $('pos-list').innerHTML = ''; $('pos-count').textContent = '0 个在场';
  }
  document.querySelectorAll('.tr').forEach((el) => {
    const t = T.trades.find((x) => String(x.id) === el.dataset.id);
    el.classList.toggle('active', !!focusT && String(focusT.id) === el.dataset.id);
    el.classList.toggle('done', !!(t && t.close_ts != null && t.close_ts <= curMs));
  });
  $('seek').value = timeline.length > 1 ? Math.round(idx / (timeline.length - 1) * 100) : 0;
}

function applyView() {
  const w = $('chart-a').clientWidth || 900;
  for (const sl of slots) {
    const c = charts[sl]; if (!c) continue;
    try {
      if (view === 'all') {
        const k = slotKey[sl];
        const sArr = (LWC_CACHE[k] && LWC_CACHE[k].klines && LWC_CACHE[k].klines[bar]) || [];
        if (focus) {
          c.timeScale().applyOptions({ rightOffset: 4 });
          if (sArr.length && timeline.length) {
            const msA = timeline[Math.max(0, Math.min(timeline.length - 1, focus.zoomFrom))];
            const msB = timeline[Math.max(0, Math.min(timeline.length - 1, focus.zoomTo))];
            const secA = toSec(msA), secB = toSec(msB);
            let iA = sArr.findIndex((x) => x.time >= secA);
            if (iA < 0) iA = 0;
            let iB = sArr.length - 1;
            for (let j = sArr.length - 1; j >= 0; j--) { if (sArr[j].time <= secB) { iB = j; break; } }
            if (iB < iA) iB = Math.min(sArr.length - 1, iA + 20);
            c.timeScale().setVisibleLogicalRange({ from: iA, to: iB + (iB >= sArr.length - 1 ? 6 : 2) });
          } else {
            c.timeScale().setVisibleLogicalRange({ from: focus.zoomFrom, to: focus.zoomTo + (focus.zoomTo >= timeline.length - 1 ? 6 : 2) });
          }
        } else if (L.default_view_window === 'recent_window' && sArr.length > Math.floor(w / MIN_BAR_PX)) {
          const maxB = Math.floor(w / MIN_BAR_PX);
          c.timeScale().setVisibleLogicalRange({ from: Math.max(0, sArr.length - maxB), to: sArr.length - 1 });
        } else {
          c.timeScale().applyOptions({ rightOffset: 0 });
          c.timeScale().fitContent();
        }
      } else {
        const winB = focusT ? ((L.solo_win && L.solo_win[bar]) || 72) : (WINDOW[bar] || 150);
        c.timeScale().applyOptions({ barSpacing: Math.max(focusT ? 4 : 2.5, w / winB), rightOffset: focusT ? 10 : 8 });
        c.timeScale().scrollToRealTime();
      }
    } catch (e) {}
  }
  syncRsiRanges(); syncOverlay(); updateDensityNote();
}
function updateDensityNote() {
  const el = $('dense'), box = $('ov-a'); if (!el || !box) return;
  const maxBars = Math.floor(box.clientWidth / MIN_BAR_PX);
  if (view !== 'all' || focusT || timeline.length <= maxBars) { el.hidden = true; return; }
  const days = (maxBars * BARS[bar] / 86400000).toFixed(1);
  el.hidden = false;
  el.textContent = '⚠ ' + bar + ' 较密（下限 0.5px/根），全景约展最近 ' + days + ' 天；请切更粗周期或点单笔/聚簇放大。';
}
function updateModeHint() {
  if (focusT) {
    const pre = (L.solo_pre && L.solo_pre[bar]) || 16;
    $('modehint').textContent = view === 'play'
      ? '单笔演练 #' + focusT.id + '：从开仓前 ' + pre + ' 根(' + bar + ')无剧透推进'
      : '单笔复盘 #' + focusT.id + '：点「▶ 演练本单」重演全过程';
    return;
  }
  $('modehint').textContent = '[' + mode + '] ' + (clusterMode ? '聚簇聚合视图（点气泡放大）' : (view === 'play' && autoSwitchSym ? '自动切品种导播已开' : '全景/实时自由缩放'));
}

/* ---------- Director & symbol switching ---------- */
function preloadAllSymbols() {
  const rest = (T.symbols || []).map((s) => s.key).filter((k) => !KCACHE[k]);
  (async () => {
    for (const k of rest) {
      if (KCACHE[k]) continue;
      try {
        KCACHE[k] = await fetchSymbolJson(k);
        prepSymbolLWC(k);
      } catch (e) {}
    }
    buildEquitySeries(); render();
  })();
}
function maybeAutoSwitchSymbol(curMs) {
  if (!autoSwitchSym || mode === 'dual_split' || focusT) return;
  const lead = ((L.lead_bars && L.lead_bars[bar]) || 6) * BARS[bar];
  const upcoming = T.trades.filter((t) => { const oc = snap(t.open_ts); return curMs >= oc - lead && curMs <= oc + BARS[bar]; }).sort((a, b) => a.open_ts - b.open_ts);
  if (upcoming.length) {
    const pick = upcoming.find((t) => snap(t.open_ts) >= curMs) || upcoming[0];
    const pk = tradeKey(pick);
    if (pk !== slotKey.a && KCACHE[pk]) {
      lastAutoSwitchIdx = idx; lastCueTradeId = pick.id;
      slotKey.a = pk; setSlotHeader('a', pk); dataKey = ''; seenMk.clear();
      pushFlash('cue', '🎬 切至 ' + tradeSym(pick) + ' · #' + pick.id + ' 即将入场');
      document.querySelectorAll('.symbtn').forEach((b) => b.classList.toggle('on', b.dataset.key === pk));
    }
  }
}
function setSlotHeader(sl, key) {
  const symInfo = (T.symbols || []).find((s) => s.key === key);
  $('coin-' + sl).innerHTML = logoHtml(key);
  $('sym-' + sl).textContent = symInfo ? (symInfo.inst || key) : key;
  $('bar-label-' + sl).textContent = bar;
  if (sl === 'a' && $('tf-sym-btn')) $('tf-sym-btn').textContent = '仅 ' + (symInfo ? symInfo.sym : key.replace(/USDT$/, ''));
}
async function selectSymbol(key, keepFocus) {
  if (!keepFocus && focusT && tradeKey(focusT) !== key) clearFocus();
  slotKey.a = key; setSlotHeader('a', key);
  document.querySelectorAll('.symbtn').forEach((b) => b.classList.toggle('on', b.dataset.key === key));
  await loadSymbolData(key);
  const prevMs = anchorMs != null ? anchorMs : timeline[idx];
  setBar(bar); idx = idxOfMs(prevMs || timeline[0]); anchorMs = timeline[idx];
  if (focusT) recomputeFocus();
  buildSeekMarks(); buildPostMarks(); if (trFilter === 'sym') { pageIdx = 0; buildTrades(); }
  render(); applyView();
  if (liveApi) syncLiveKlines(key, bar);
}

/* ---------- Solo replay & 3-Tab panel ---------- */
function recomputeFocus() {
  if (!focusT) { focus = null; range = null; return; }
  const a = idxOfMs(snap(focusT.open_ts));
  const b = focusT.close_ts != null ? idxOfMs(snap(focusT.close_ts)) : timeline.length - 1;
  const pad = Math.max(22, Math.round((b - a) * 0.4));
  const pre = (L.solo_pre && L.solo_pre[bar]) || 16;
  const post = (L.solo_post && L.solo_post[bar]) || 10;
  focus = { id: focusT.id, openIdx: a, closeIdx: b, preBars: pre, postBars: post, zoomFrom: Math.max(0, a - pad), zoomTo: Math.min(timeline.length - 1, b + pad), playFrom: Math.max(0, a - pre), playTo: Math.min(timeline.length - 1, b + post) };
  range = { from: focus.playFrom, to: focus.playTo };
}
function renderSoloDetail(t) {
  const el = $('solodetail'); if (!el) return;
  if (!t) { el.hidden = true; el.innerHTML = ''; return; }
  const rev = (AI && AI.reviews) ? AI.reviews[String(t.id)] : null;
  const curMs = timeline[idx] || 0, oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : Infinity;
  const guard = !!(focusT && view === 'play' && !soloUnlock && curMs < cc);
  const visQ = guard ? (t.quotes || []).filter((q) => q.ts <= curMs + BARS[bar] - 1) : (t.quotes || []);
  const visL = guard ? (t.legs || []).filter((lg) => lg.ts <= curMs + BARS[bar] - 1) : (t.legs || []);
  const visS = guard ? [] : (t.shots || []);
  if (!rev && soloTab === 'ai') soloTab = visQ.length ? 'quotes' : 'legs';

  let tabs = '<div class="sd-tabs">';
  if (rev) tabs += '<button class="sd-tab' + (soloTab === 'ai' ? ' on' : '') + '" data-sdtab="ai">🧠 裸K复盘</button>';
  if (L.features.enable_quotes || L.features.enable_shots) tabs += '<button class="sd-tab' + (soloTab === 'quotes' ? ' on' : '') + '" data-sdtab="quotes">💬 喊单(' + visQ.length + (visS.length ? '+' + visS.length + '图' : '') + ')</button>';
  tabs += '<button class="sd-tab' + (soloTab === 'legs' ? ' on' : '') + '" data-sdtab="legs">📋 交割(' + visL.length + ')</button>';
  if (rev) tabs += '<button class="solo-ai-btn' + (showAiOverlay ? ' on' : '') + '" id="solo-ai-toggle">图上线</button>';
  tabs += '</div>';

  let body = '';
  if (soloTab === 'ai' && guard) {
    body = '<div class="ai-card"><div class="replay-lock"><h4>🔒 演练中 · 答案已隐藏</h4><p>' +
      (curMs < oc ? '开仓前铺垫阶段：先看结构、成交量与均线自己判断。' : '持仓演练中：走到平仓柱自动揭晓完整复盘。') +
      '</p><button class="solo-x" id="btn-unlock-solo">🔓 提前看完整复盘</button></div></div>';
  } else if (soloTab === 'ai' && rev) {
    const barHint = (rev.best_bar && rev.best_bar !== bar) ? '<button class="ai-barbtn" id="ai-switch-bar" data-bar="' + esc(rev.best_bar) + '">🔎 切 ' + esc(rev.best_bar) + '</button>' : '';
    const pnl = tradePnl(t), roi = tradeRoiPct(t);
    body = '<div class="ai-card"><div class="ai-toprow"><span class="ai-setup">' + esc(rev.setup_tag) + '</span>' + barHint + '</div>' +
      '<div class="ai-recap">' +
      '<div class="ai-rc"><label>仓位</label><b>' + esc(tradeSym(t)) + ' ' + (t.side === 'short' ? '空' : '多') + ' ' + esc(t.lev || '') + '</b></div>' +
      '<div class="ai-rc"><label>净盈亏 / 回报</label><b class="' + (t.is_open && pnl === 0 ? '' : (pnl >= 0 ? 'up' : 'down')) + '">' + (t.is_open && pnl === 0 ? '在场(未实现)' : (fmtSig(pnl) + ' (' + fmtPct(roi) + ')')) + '</b></div>' +
      '<div class="ai-rc"><label>入场</label><b>' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</b></div>' +
      '<div class="ai-rc"><label>出场' + (t.close_conf ? ' (' + esc(CONF[t.close_conf] || t.close_conf) + ')' : '') + '</label><b>' + (t.close_ts != null ? fmtMD(t.close_ts) + ' @' + fmtPx(t.close_px) : (t.is_open ? '未平仓(在场)' : '部分平仓(仍留仓)')) + '</b></div></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">开仓依据</div><ul class="ai-ul">' + (rev.entry_points || []).map((x) => '<li>' + safeRich(x) + '</li>').join('') + '</ul></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">止盈 / 防守参考</div><ul class="ai-ul">' + (rev.exit_sl || []).map((x) => '<li>' + safeRich(x) + '</li>').join('') + '</ul></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">背景与宏观</div><div class="ai-macro">' + esc(rev.macro) + '</div></div>' +
      '<div class="ai-rules">' + (rev.rules || []).map((r) => '<span class="ai-pill ' + (r.ok ? 'ok' : 'warn') + '">' + (r.ok ? '✅ ' : '⚠️ ') + esc(r.txt) + '</span>').join('') + '</div>' +
      '<div class="ai-foot">' + esc(rev.confidence_note || '') + ' · ' + esc(AI.disclaimer || '') + '</div></div>';
  } else if (soloTab === 'quotes') {
    let qh = '<div class="ai-card">';
    if (visQ.length) {
      for (const q of visQ) {
        const u = safeHttpUrl(q.url);
        qh += '<div class="qt-item"><div class="qt-h"><span class="qt-time">' + esc(q.sgt || fmtMD(q.ts)) + '</span>' +
          '<span class="qt-dir ' + (q.dir > 0 ? 'bull' : (q.dir < 0 ? 'bear' : 'neu')) + '">' + (q.dir > 0 ? '看多' : (q.dir < 0 ? '看空' : '观点')) + '</span>' +
          (u ? '<a class="qt-link" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">原帖 ↗</a>' : '') +
          '</div><div class="qt-txt">' + esc(q.text) + '</div></div>';
      }
    } else qh += '<div class="sd-empty">' + (guard ? '截至当前暂无已发原话' : '该笔无匹配原话') + '</div>';
    if (visS.length) {
      qh += '<div class="shot-thumbs">' + visS.map((sh) => '<div class="shot-th" data-shot="' + esc(sh.file) + '" data-stitle="' + esc(sh.title) + '"><img src="assets/shots/' + encodeURIComponent(sh.file) + '" alt="' + esc(sh.title) + '"><span>' + esc(sh.title) + '</span></div>').join('') + '</div>';
    }
    body = qh + '</div>';
  } else {
    let lh = '<div class="sd-legs-wrap"><div class="sd-legs-h"><span>逐腿交割明细</span><span>时间 / 动作 / 数量 / 价</span></div>';
    if (visL.length) {
      lh += visL.map((lg) => {
        const isOpen = lg.side === 'open' || lg.event === 'open' || lg.event === 'add';
        const b = t.side === 'short' ? !isOpen : isOpen;
        const qty = Number(lg.qty != null ? lg.qty : (lg.size || 0));
        return '<div class="sd-leg"><span class="tm">' + esc(fmtMD(lg.ts)) + '</span><span class="ac ' + (b ? 'b' : 's') + (isOpen ? '' : ' hollow') + '">' + esc(lg.action || (isOpen ? '开' : '平')) + '</span><span class="sz">' + qty.toLocaleString('en-US') + '</span><span class="px">@' + fmtPx(lg.px) + '</span></div>';
      }).join('');
    } else lh += '<div class="sd-empty">暂无公开逐腿明细</div>';
    body = lh + '</div>';
  }
  el.hidden = false; el.innerHTML = tabs + body;
  el.querySelectorAll('.sd-tab').forEach((btn) => { btn.onclick = () => { soloTab = btn.dataset.sdtab; renderSoloDetail(t); }; });
  const unl = $('btn-unlock-solo'); if (unl) unl.onclick = () => { soloUnlock = true; renderSoloDetail(t); render(); };
  const ab = $('solo-ai-toggle'); if (ab) ab.onclick = () => { showAiOverlay = !showAiOverlay; ab.classList.toggle('on', showAiOverlay); renderAllOverlays(); };
  const sw = $('ai-switch-bar'); if (sw) sw.onclick = () => switchBar(sw.dataset.bar);
  el.querySelectorAll('.shot-th').forEach((th) => { th.onclick = () => openShotModal(th.dataset.shot, th.dataset.stitle); });
}

function applySolo() {
  const Lp = $('left-pane'), Rp = $('right-pane'), barEl = $('solobar');
  const t = focusT;
  Lp.classList.toggle('solomode', !!t); Rp.classList.toggle('solomode', !!t);
  if (t && mode === 'dual_split') Lp.dataset.solo = tradeKey(t) === slotKey.b ? 'b' : 'a';
  else delete Lp.dataset.solo;
  if (!t) { barEl.hidden = true; barEl.innerHTML = ''; }
  else {
    barEl.hidden = false;
    barEl.innerHTML = '<div class="solo-id"><span class="coin">' + logoHtml(tradeKey(t)) + '</span><b>#' + esc(t.id) + '</b><span>' + esc(tradeSym(t)) + '</span>' +
      '<span class="side ' + esc(t.side) + '">' + (t.side === 'short' ? '空' : '多') + '</span><span class="lev">' + esc(t.lev || '') + '</span></div>' +
      '<div class="solo-pts" id="solo-pts"></div><div class="solo-pnl" id="solo-pnl"></div>' +
      '<div class="solo-acts"><button class="solo-play" id="solo-play">▶ 演练本单</button><button class="solo-x" id="solo-full" hidden>▦ 全段</button><button class="solo-x" id="solo-close">✕ 全景</button></div>';
    $('solo-play').onclick = () => (view === 'play' && playing) ? stop() : startSoloReplay();
    $('solo-full').onclick = () => exitSoloReplay();
    $('solo-close').onclick = () => { stop(); clearFocus(); buildSeekMarks(); render(); applyView(); };
    updateSoloBarState(timeline[idx]);
  }
  renderSoloDetail(t); fitCharts();
}
function updateSoloBarState(curMs) {
  if (!focusT || !focus) return;
  const pnlEl = $('solo-pnl'), ptsEl = $('solo-pts'), playBtn = $('solo-play'), fullBtn = $('solo-full');
  const soloPlay = view === 'play', guard = soloPlay && !soloUnlock;
  if (fullBtn) fullBtn.hidden = !soloPlay;
  if (playBtn) {
    playBtn.classList.toggle('playing', soloPlay && playing);
    playBtn.textContent = !soloPlay ? '▶ 演练本单' : (playing ? '⏸ 暂停' : (idx >= focus.playTo ? '↺ 重播本单' : '▶ 继续'));
  }
  const t = focusT, oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : Infinity;
  if (ptsEl) {
    if (!guard || curMs >= cc) ptsEl.innerHTML = '<span class="solo-pt"><span class="k">开</span><span class="v">' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</span></span>' + (t.close_ts != null ? '<span class="solo-pt"><span class="k">平</span><span class="v">' + fmtMD(t.close_ts) + ' @' + fmtPx(t.close_px) + '</span></span>' : '');
    else if (curMs < oc) ptsEl.innerHTML = '<span class="solo-pt"><span class="k">开</span><span class="v">待触发</span></span><span class="solo-pt"><span class="k">平</span><span class="v">待触发</span></span>';
    else ptsEl.innerHTML = '<span class="solo-pt"><span class="k">开</span><span class="v">' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</span></span><span class="solo-pt"><span class="k">平</span><span class="v">持仓中…</span></span>';
  }
  const phase = !soloPlay ? 'all' : (curMs < oc ? 'pre' : (curMs < cc ? 'hold' : 'done'));
  if (phase !== soloLastPhase) { soloLastPhase = phase; renderSoloDetail(t); }
  if (!pnlEl) return;
  const pnl = tradePnl(t), roi = tradeRoiPct(t);
  if (!soloPlay) {
    if (t.is_open && pnl === 0) {
      const lv = calcLivePnl(t, timeline[timeline.length - 1] || curMs);
      pnlEl.className = 'solo-pnl ' + (lv.upnl >= 0 ? 'up' : 'down');
      pnlEl.innerHTML = '<span class="k">估算浮盈</span><b>' + fmtSig(lv.upnl) + '</b><span class="p">在场(推断)</span>';
    } else {
      pnlEl.className = 'solo-pnl ' + (pnl >= 0 ? 'up' : 'down');
      pnlEl.innerHTML = '<span class="k">盈亏</span><b>' + fmtSig(pnl) + '</b><span class="p">' + fmtPct(roi) + '</span>';
    }
  }
  else if (curMs < oc) { pnlEl.className = 'solo-pnl pre'; pnlEl.innerHTML = '<span class="k">开仓铺垫</span><b class="pre">距开仓 ' + Math.max(1, focus.openIdx - idx) + ' 根</b>'; }
  else if (curMs < cc) { const lv = calcLivePnl(t, curMs); pnlEl.className = 'solo-pnl ' + (lv.upnl >= 0 ? 'up' : 'down'); pnlEl.innerHTML = '<span class="k">实时浮盈</span><b>' + fmtSig(lv.upnl) + '</b><span class="p">' + fmtPct(lv.roi) + '</span>'; }
  else { pnlEl.className = 'solo-pnl ' + (pnl >= 0 ? 'up' : 'down'); pnlEl.innerHTML = '<span class="k">已落袋</span><b>' + fmtSig(pnl) + '</b><span class="p">' + fmtPct(roi) + '</span>'; }
}
function startSoloReplay() {
  if (!focusT || !focus) return;
  const fresh = view !== 'play' || idx < focus.playFrom || idx >= focus.playTo;
  view = 'play';
  document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'play'));
  if (fresh) { soloUnlock = false; soloLastPhase = ''; idx = focus.playFrom; anchorMs = timeline[idx]; dataKey = ''; seenMk.clear(); fired.clear(); }
  renderSoloDetail(focusT); render(); applyView(); play(); updateSoloBarState(timeline[idx]);
}
function exitSoloReplay() {
  if (!focusT || !focus) return;
  stop(); soloUnlock = false; soloLastPhase = ''; view = 'all';
  document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all'));
  idx = focus.openIdx; anchorMs = timeline[idx]; dataKey = ''; seenMk.clear(); fired.clear();
  renderSoloDetail(focusT); render(); applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
}
function clearFocus() { focusT = null; recomputeFocus(); $('focus').hidden = true; $('btn-fit').classList.remove('on'); applySolo(); }
async function jumpToTrade(t) {
  stop();
  if (view !== 'all') { view = 'all'; document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all')); dataKey = ''; }
  focusT = t; soloTab = (AI && AI.reviews && AI.reviews[String(t.id)]) ? 'ai' : ((t.quotes && t.quotes.length) ? 'quotes' : 'legs');
  const tk = tradeKey(t);
  if (mode !== 'dual_split' && tk !== slotKey.a) await selectSymbol(tk, true);
  recomputeFocus(); idx = focus.openIdx; anchorMs = timeline[idx];
  $('focus').hidden = false; $('focus-txt').textContent = '#' + t.id + ' ' + tradeSym(t); $('btn-fit').classList.add('on');
  applySolo(); render(); applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
}
function switchBar(targetBar) {
  if (!BARS[targetBar] || bar === targetBar) return;
  const curMs = timeline[idx]; stop();
  document.querySelectorAll('.barbtn').forEach((x) => x.classList.toggle('on', x.dataset.bar === targetBar));
  setBar(targetBar); idx = idxOfMs(anchorMs != null ? anchorMs : curMs); anchorMs = timeline[idx];
  recomputeFocus(); if (focusT && focus && view === 'play') { idx = Math.max(focus.playFrom, Math.min(focus.playTo, idx)); anchorMs = timeline[idx]; }
  for (const sl of slots) $('bar-label-' + sl).textContent = bar;
  buildSeekMarks(); buildPostMarks(); render(); applyView(); if (focusT) renderSoloDetail(focusT);
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
  setTimeout(() => { syncRsiRanges(); renderAllOverlays(); }, 120);
  if (liveApi) syncLiveKlines(slotKey.a, bar);
}
function toggleInd(name) {
  indOn[name] = !indOn[name];
  document.querySelectorAll('.indbtn').forEach((b) => { if (b.dataset.ind === name) b.classList.toggle('on', indOn[name]); });
  if (name === 'rsi') { for (const sl of slots) $('rsi-wrap-' + sl).hidden = !indOn.rsi; fitCharts(); }
  dataKey = ''; render(); applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
}

/* ---------- Playback ---------- */
function pushFlash(cls, text) {
  const box = $('flash'); if (!box) return;
  while (box.children.length >= 3) box.firstElementChild.remove();
  const el = document.createElement('div'); el.className = 'flash-item ' + cls; el.textContent = text;
  box.appendChild(el); setTimeout(() => el.remove(), 2200);
}
function step() {
  const lim = range ? range.to : timeline.length - 1;
  if (idx >= lim) { stop(); if (focusT) updateSoloBarState(timeline[idx]); return; }
  idx++; anchorMs = timeline[idx];
  maybeAutoSwitchSymbol(timeline[idx]);
  for (const t of (focusT ? [focusT] : T.trades)) {
    if (snap(t.open_ts) === timeline[idx] && !fired.has('o' + t.id)) { fired.add('o' + t.id); (orderSide(t, false) === 'B' ? SFX.buy : SFX.sell)(); pushFlash(orderSide(t, false) === 'B' ? 'b' : 's', '#' + t.id + ' ' + tradeSym(t) + (t.side === 'short' ? ' 开空' : ' 开多')); }
    if (t.close_ts != null && snap(t.close_ts) === timeline[idx] && !fired.has('c' + t.id)) { fired.add('c' + t.id); (tradePnl(t) >= 0 ? SFX.win : SFX.lose)(); pushFlash(tradePnl(t) >= 0 ? 'w' : 'l', '#' + t.id + ' 平仓 ' + fmtSig(tradePnl(t))); }
  }
  render(); if (view === 'play') applyView();
}
function play() {
  if (playing) return;
  const lim = range ? range.to : timeline.length - 1;
  if (idx >= lim) { idx = range ? range.from : 0; fired.clear(); seenMk.clear(); dataKey = ''; }
  playing = true; $('btn-play').textContent = '⏸ 暂停'; $('live-dot').classList.add('on');
  timer = setInterval(step, Math.max(45, Math.round(920 / speed)));
}
function stop() {
  playing = false; if (timer) { clearInterval(timer); timer = null; }
  $('btn-play').textContent = '▶ 播放'; $('live-dot').classList.remove('on');
  if (focusT) updateSoloBarState(timeline[idx]);
}

/* ---------- Symbar, paginated trade list, seek, posts, shots ---------- */
function buildSymbar() {
  if (L.features.symbar_mode === 'hidden') { $('symbar-wrap').hidden = true; return; }
  $('symbar-wrap').hidden = false;
  $('sym-search').hidden = L.features.symbar_mode !== 'scrollable_search';
  const q = symQuery.trim().toUpperCase();
  const list = (T.symbols || []).filter((s) => !q || s.key.includes(q) || String(s.sym || '').toUpperCase().includes(q));
  $('symbar').innerHTML = list.map((s) =>
    '<button class="symbtn' + (s.key === slotKey.a ? ' on' : '') + '" data-key="' + esc(s.key) + '">' +
    '<span class="coin sym-coin">' + logoHtml(s.key) + '</span><span>' + esc(s.sym || s.key) + '</span>' +
    '<span class="spnl ' + ((s.pnl || 0) >= 0 ? 'up' : 'down') + '">' + fmtShortUSD(s.pnl || 0) + '</span></button>'
  ).join('');
  $('symbar').querySelectorAll('.symbtn').forEach((b) => { b.onclick = () => selectSymbol(b.dataset.key, false); });
}
function buildTrades() {
  const q = trQuery.trim().toUpperCase();
  const filtered = T.trades.filter((t) => {
    if (trFilter === 'sym' && tradeKey(t) !== slotKey.a) return false;
    if (trFilter === 'win' && tradePnl(t) <= 0) return false;
    if (trFilter === 'lose' && tradePnl(t) >= 0) return false;
    if (trFilter === 'quoted' && !(t.quotes && t.quotes.length)) return false;
    if (q && !(('#' + t.id).includes(q) || tradeKey(t).includes(q) || tradeSym(t).toUpperCase().includes(q) || fmtMD(t.open_ts).includes(q))) return false;
    return true;
  });
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(filtered.length / pageSize)) : 1;
  pageIdx = Math.max(0, Math.min(pageIdx, totalPages - 1));
  const slice = pageSize > 0 ? filtered.slice(pageIdx * pageSize, (pageIdx + 1) * pageSize) : filtered;
  $('trades').innerHTML = slice.map((t) => {
    const p = tradePnl(t), isOpenUnsettled = !!(t.is_open && t.close_ts == null && p === 0), w = p >= 0, roi = tradeRoiPct(t);
    const qb = (t.quotes && t.quotes.length) ? '<span class="tbadge">💬' + t.quotes.length + '</span>' : '';
    const lb = (t.legs && t.legs.length >= 2) ? '<span class="tbadge leg">腿' + t.legs.length + '</span>' : '';
    const cb = t.close_conf ? '<span class="conf ' + esc(t.close_conf) + '">' + esc(CONF[t.close_conf] || t.close_conf) + '</span>' : '';
    const endTxt = t.close_ts != null ? fmtMD(t.close_ts) : (t.is_open ? '在场' : '留仓');
    const valHtml = isOpenUnsettled ? '<b style="color:var(--accent)">在场(推断)</b><small>未平仓</small>' : ('<b>' + fmtSig(p) + '</b><small>' + fmtPct(roi) + '</small>');
    return '<div class="tr ' + (isOpenUnsettled ? '' : (w ? 'win' : 'lose')) + (focusT && focusT.id === t.id ? ' active' : '') + '" data-id="' + esc(t.id) + '">' +
      '<div class="n">' + esc(t.id) + '</div><div class="m"><div class="l1"><span>' + esc(tradeSym(t)) + ' ' + (t.side === 'short' ? '空' : '多') + ' ' + esc(t.lev || '') + '</span>' + cb + qb + lb + '</div>' +
      '<span class="l2">' + fmtMD(t.open_ts) + ' → ' + endTxt + ' · ' + (t.close_ts != null ? (tradeHoldH(t) + 'h') : '进行中') + '</span></div>' +
      '<div class="v">' + valHtml + '</div></div>';
  }).join('') || '<div class="sd-empty">无匹配交易</div>';
  $('trades').querySelectorAll('.tr').forEach((el) => {
    el.onclick = () => { const t = T.trades.find((x) => String(x.id) === el.dataset.id); if (t) jumpToTrade(t); };
  });
  const pager = $('tr-pager');
  pager.hidden = !(pageSize > 0 && filtered.length > pageSize);
  if (!pager.hidden) {
    $('pg-info').textContent = (pageIdx + 1) + ' / ' + totalPages + '（共 ' + filtered.length + ' 笔）';
    $('pg-prev').disabled = pageIdx <= 0; $('pg-next').disabled = pageIdx >= totalPages - 1;
  }
}
function buildSeekMarks() {
  const box = $('seek-marks'); if (!box || timeline.length < 2) return;
  const n = timeline.length - 1, step = Math.max(1, Math.ceil(T.trades.length / 180));
  box.innerHTML = T.trades.filter((_, i) => i % step === 0).map((t) =>
    '<i class="' + (tradePnl(t) >= 0 ? 'win' : 'lose') + '" style="left:' + (idxOfMs(snap(t.close_ts != null ? t.close_ts : t.open_ts)) / n * 100).toFixed(2) + '%" data-id="' + esc(t.id) + '" title="#' + esc(t.id) + ' ' + esc(tradeSym(t)) + '"></i>'
  ).join('');
  box.querySelectorAll('i').forEach((el) => { el.onclick = () => { const t = T.trades.find((x) => String(x.id) === el.dataset.id); if (t) jumpToTrade(t); }; });
}
function buildPostMarks() {
  const strip = $('post-strip'), box = $('post-marks');
  if (!L.features.enable_quotes || !(T.posts && T.posts.length) || timeline.length < 2) { strip.hidden = true; return; }
  strip.hidden = false;
  const t0 = timeline[0], span = Math.max(1, timeline[timeline.length - 1] - t0);
  box.innerHTML = T.posts.map((p, i) => '<span class="ps-dot ' + (p.dir > 0 ? 'bull' : (p.dir < 0 ? 'bear' : 'neu')) + '" data-pidx="' + i + '" style="left:' + Math.max(0, Math.min(100, (p.ts - t0) / span * 100)).toFixed(2) + '%" title="' + esc((p.sgt || '') + ' ' + String(p.text || '').slice(0, 80)) + '"></span>').join('');
}
function openShotModal(singleFile, singleTitle) {
  const modal = $('shot-modal'), body = $('modal-body'), title = $('modal-title');
  modal.hidden = false;
  if (singleFile) {
    title.textContent = '📷 ' + (singleTitle || singleFile); body.className = 'modal-body single';
    body.innerHTML = '<img src="assets/shots/' + encodeURIComponent(singleFile) + '" alt="' + esc(singleTitle) + '"><div style="margin-top:8px"><button class="solo-x" id="shot-back-all">← 全部截图</button></div>';
    $('shot-back-all').onclick = () => openShotModal(null, null);
  } else {
    title.textContent = '📷 实盘截图证据（' + (T.shots || []).length + ' 张）'; body.className = 'modal-body';
    body.innerHTML = (T.shots || []).map((sh) => '<div class="shot-card" data-f="' + esc(sh.file) + '" data-t="' + esc(sh.title) + '"><img src="assets/shots/' + encodeURIComponent(sh.file) + '" alt="' + esc(sh.title) + '" loading="lazy"><div class="sc-t">' + esc(sh.title) + '</div></div>').join('');
    body.querySelectorAll('.shot-card').forEach((c) => { c.onclick = () => openShotModal(c.dataset.f, c.dataset.t); });
  }
}

function bindTips() {
  for (const sl of slots) {
    charts[sl].subscribeCrosshairMove((param) => {
      const tip = $('tip-' + sl);
      if (!param || !param.point || param.time === undefined) {
        hoverMs[sl] = null; tip.style.display = 'none';
        if (timeline.length) updateHeaderReadout(sl, timeline[idx], false);
        return;
      }
      const ms = fromSec(param.time); hoverMs[sl] = ms;
      updateHeaderReadout(sl, ms, true);
      const hits = curMarkers[sl].filter((m) => {
        let mx = null; try { mx = charts[sl].timeScale().timeToCoordinate(m.time); } catch (e) {}
        return mx != null && Math.abs(mx - param.point.x) <= NEAR_PX;
      });
      if (!hits.length) { tip.style.display = 'none'; return; }
      const blocks = hits.slice(0, 3).map((m) => {
        if (m.cluster) return '<b>聚簇 · ' + m.trades.length + ' 笔</b><br>净盈亏：' + fmtSig(m.trades.reduce((s, x) => s + tradePnl(x), 0)) + '<br><i>点击气泡放大至单笔明细</i>';
        const t = m.t, p = tradePnl(t);
        if (m.leg && m.lg) return '<b>#' + esc(t.id) + ' 逐腿</b> ' + esc(tradeSym(t)) + '<br>' + fmtMD(m.lg.ts) + ' ' + esc(m.lg.action || '') + ' @' + fmtPx(m.lg.px);
        return '<b>#' + esc(t.id) + ' ' + esc(tradeSym(t)) + ' ' + (t.side === 'short' ? '空' : '多') + ' ' + esc(t.lev || '') + '</b><br>' +
          '开：' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '<br>平：' + (t.close_ts != null ? fmtMD(t.close_ts) + ' @' + fmtPx(t.close_px) : (t.is_open ? '未平仓(在场)' : '部分平仓(仍留仓)')) +
          '<br>盈亏：' + (t.is_open && p === 0 ? '<span>在场(未实现)</span>' : ('<span class="' + (p >= 0 ? 'pos' : 'neg') + '">' + fmtSig(p) + '</span>'));
      });
      const vb = volAt(slotKey[sl], ms);
      tip.innerHTML = blocks.join('<hr>') + (vb ? '<hr><i>当根成交额 ' + fmtVolUSDT(vb.v) + '（' + vb.r.toFixed(2) + '× 均量）</i>' : '');
      tip.style.display = 'block';
      const W = $('chart-' + sl).clientWidth, H = $('chart-' + sl).clientHeight;
      tip.style.left = Math.max(4, Math.min(W - (tip.offsetWidth || 240) - 8, param.point.x + 14)) + 'px';
      tip.style.top = Math.max(4, Math.min(H - (tip.offsetHeight || 90) - 8, param.point.y + 14)) + 'px';
    });
  }
}

function bindControls() {
  $('btn-play').onclick = () => playing ? stop() : (focusT && view === 'all' ? startSoloReplay() : play());
  $('btn-reset').onclick = () => { stop(); clearFocus(); view = 'all'; document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all')); idx = timeline.length - 1; anchorMs = timeline[idx]; dataKey = ''; render(); applyView(); };
  document.querySelectorAll('.barbtn').forEach((b) => { b.onclick = () => switchBar(b.dataset.bar); });
  $('sel-speed').onchange = (e) => { speed = +e.target.value; if (playing) { stop(); play(); } };
  document.querySelectorAll('.viewbtn').forEach((b) => {
    b.onclick = () => {
      const nv = b.dataset.view;
      if (focusT) { if (nv === 'play') startSoloReplay(); else exitSoloReplay(); return; }
      view = nv; document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x === b));
      if (nv === 'play') { idx = 0; anchorMs = timeline[0]; }
      dataKey = ''; seenMk.clear(); fired.clear(); render(); applyView();
      if (nv === 'play') play();
    };
  });
  $('chk-autosym').onchange = (e) => { autoSwitchSym = e.target.checked; updateModeHint(); };
  $('chk-cluster').onchange = (e) => { clusterMode = e.target.checked; render(); updateModeHint(); };
  $('chk-legs').onchange = (e) => { showLegs = e.target.checked; render(); };
  $('chk-sound').onchange = (e) => { soundOn = e.target.checked; };
  document.querySelectorAll('.indbtn').forEach((b) => { b.onclick = () => toggleInd(b.dataset.ind); });
  $('focus-x').onclick = () => { stop(); clearFocus(); render(); applyView(); };
  $('btn-fit').onclick = () => { if (focusT) { stop(); clearFocus(); render(); applyView(); } else { applyView(); renderAllOverlays(); } };
  $('btn-shots').onclick = () => openShotModal(null, null);
  $('modal-close').onclick = () => { $('shot-modal').hidden = true; };
  $('shot-modal').onclick = (e) => { if (e.target === $('shot-modal')) $('shot-modal').hidden = true; };
  $('seek').oninput = (e) => { stop(); idx = Math.round((+e.target.value / 100) * Math.max(0, timeline.length - 1)); anchorMs = timeline[idx]; render(); if (view === 'play') applyView(); };
  document.querySelectorAll('.tfbtn').forEach((b) => {
    b.onclick = () => { trFilter = b.dataset.f; pageIdx = 0; document.querySelectorAll('.tfbtn').forEach((x) => x.classList.toggle('on', x === b)); buildTrades(); };
  });
  $('tr-search').oninput = (e) => { trQuery = e.target.value; pageIdx = 0; buildTrades(); };
  $('sym-search').oninput = (e) => { symQuery = e.target.value; buildSymbar(); };
  $('pg-prev').onclick = () => { if (pageIdx > 0) { pageIdx--; buildTrades(); } };
  $('pg-next').onclick = () => { pageIdx++; buildTrades(); };
  window.addEventListener('resize', () => { fitCharts(); drawEquity(); renderAllOverlays(); });
}

function hydrateMetaAndKpis() {
  const m = T.meta || {};
  $('page-title').textContent = m.title || '实盘 K 线复盘站';
  $('page-sub').textContent = m.subtitle || (T.trades.length + ' 笔实盘复盘 · 四周期 K 线');
  if (m.archive_url) $('nav-archive').href = safeHttpUrl(m.archive_url) || m.archive_url;
  if (m.hub_url) $('nav-hub').href = safeHttpUrl(m.hub_url) || m.hub_url;
  if (m.author_name) $('author-txt').textContent = m.author_name;
  if (m.author_url && safeHttpUrl(m.author_url)) $('author-link').href = safeHttpUrl(m.author_url);
  if (m.has_avatar) {
    const img = $('trader-logo'); img.src = 'assets/avatar.jpg'; img.hidden = false;
  }
  if (m.has_author_avatar) {
    const img = $('author-logo'); img.src = 'assets/author.jpg'; img.hidden = false;
  }
  const settledTrades = T.trades.filter((t) => !(t.is_open && t.close_ts == null && tradePnl(t) === 0));
  const pnls = settledTrades.map(tradePnl), total = pnls.reduce((a, b) => a + b, 0);
  const wins = pnls.filter((x) => x > 0).length, wr = m.official_win_rate != null ? m.official_win_rate : (settledTrades.length ? (wins / settledTrades.length * 100).toFixed(2) + '%' : '—');
  const sorted = pnls.slice().sort((a, b) => b - a);
  const kpis = [];
  if (L.equity_mode === 'account_balance' && m.init_capital) {
    kpis.push(['初始资金', fmtUSD(m.init_capital), '']);
    kpis.push(['累计收益', fmtSig(m.official_cum_pnl != null ? m.official_cum_pnl : total), total >= 0 ? 'up' : 'down']);
    if (m.official_withdraw != null) kpis.push(['累计提现', fmtUSD(m.official_withdraw), '']);
    kpis.push(['总收益率', Math.round((m.official_cum_pnl != null ? m.official_cum_pnl : total) / m.init_capital * 100).toLocaleString('en-US') + '%', 'up']);
  } else {
    kpis.push(['阶段净盈亏', fmtSig(m.total_realized != null ? m.total_realized : total), total >= 0 ? 'up' : 'down']);
    if (sorted.length >= 2) kpis.push(['剔最大1笔', fmtSig(m.ex_top1_realized != null ? m.ex_top1_realized : (total - sorted[0])), (total - sorted[0]) >= 0 ? 'up' : 'down']);
    if (m.max_dd_realized != null) kpis.push(['最大回撤', fmtUSD(m.max_dd_realized), 'down']);
    if (m.account_margin != null) kpis.push(['保证金余额', fmtUSD(m.account_margin), '']);
  }
  kpis.push(['胜率', wr, '']);
  $('topstats').innerHTML = kpis.slice(0, 5).map(([l, v, cls]) => '<div class="ts"><label>' + esc(l) + '</label><b class="' + esc(cls) + '">' + esc(v) + '</b></div>').join('');

  $('acct-title').textContent = L.equity_mode === 'account_balance' ? '账户权益走势' : '阶段盈亏曲线';
  $('acct-tag').textContent = L.equity_mode === 'account_balance' ? '未扣提现' : '已实现净额';
  $('acct-big-lbl').textContent = L.equity_mode === 'account_balance' ? '账户权益' : '动态盈亏（已实现+浮盈）';
  $('tr-title').textContent = T.trades.length + ' 笔交易';
  if (T.anchors && T.anchors.length) $('kv-wd').hidden = false;
  if (L.features.enable_quotes) {
    $('kv-posts').hidden = false; $('btn-ind-quotes').hidden = false; $('lg-qt').hidden = false; $('tf-qt-btn').hidden = false;
  }
  if (L.features.enable_shots && T.shots && T.shots.length) {
    $('btn-shots').hidden = false; $('btn-shots').textContent = '📷 截图(' + T.shots.length + ')';
  }
  if (L.features.enable_legs) { $('lbl-legs').hidden = false; $('lg-leg').hidden = false; }
  if (L.features.enable_autosym_director) { $('lbl-autosym').hidden = false; autoSwitchSym = true; }
  if (mode === 'hf_clustered') { $('lbl-cluster').hidden = false; $('chk-cluster').checked = true; clusterMode = true; $('tr-search-wrap').hidden = false; }
  if ((T.symbols || []).length >= 2 && mode !== 'dual_split') $('tf-sym-btn').hidden = false;
  $('p-note').textContent = m.disclaimer || '仅作复盘学习，不构成任何投资建议。';
  if ($('footer-note') && Array.isArray(m.footer_notes) && m.footer_notes.length) {
    $('footer-note').innerHTML = '<b>数据说明</b>' + m.footer_notes.map((s) => '<span>' + esc(s) + '</span>').join('') + '<span>布局模式：<b>' + esc(mode) + '</b></span>';
  }
}

/* ---------- Optional Live Incremental Sync (Strict Allowlisted HTTPS Relay Only) ---------- */
const ALLOWED_LIVE_API_ORIGINS = new Set([
  'https://live.suohaai.top',
]);
const LIVE_FETCH_TIMEOUT_MS = 8000;
const MAX_LIVE_MERGE_ITEMS = 250;
let liveApi = '', livePortfolioId = '', liveLastSyncMs = 0, liveBarsAdded = 0, livePortfolioSynced = false;
let liveKlineTimer = null, livePortTimer = null;

function resolveAllowedLiveOrigin(rawUrl) {
  const s = safeHttpUrl(rawUrl || '');
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:' || !ALLOWED_LIVE_API_ORIGINS.has(parsed.origin)) return '';
    return parsed.origin;
  } catch (e) {
    return '';
  }
}

async function fetchLiveJson(url) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), LIVE_FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: ctrl.signal });
    if (!resp.ok) return null;
    return await resp.json();
  } finally {
    clearTimeout(tid);
  }
}

function resolveLiveConfig() {
  // Security: never accept ?live_api= from URL query parameters (prevents remote data poisoning).
  liveApi = resolveAllowedLiveOrigin((T && T.meta && T.meta.live_api) || '');
  const mPid = (T && T.meta && T.meta.portfolio_id) ? String(T.meta.portfolio_id) : '';
  if (/^\d{6,24}$/.test(mPid)) livePortfolioId = mPid;
  else {
    const src = String((T && T.meta && (T.meta.trader_handle || T.meta.account)) || '');
    const m = src.match(/(\d{15,24})/);
    if (m) livePortfolioId = m[1];
  }
}

function updateLiveBadge(ok, note) {
  const el = $('live-badge'); if (!el || !liveApi) return;
  el.hidden = false;
  el.classList.toggle('warn', !ok);
  const t = liveLastSyncMs ? fmtMD(liveLastSyncMs).slice(6) : '';
  el.textContent = ok ? ('LIVE ' + (note || t)) : ('快照模式');
}

async function syncLiveKlines(key, tf) {
  if (!liveApi || !key || !KCACHE[key] || !KCACHE[key].klines || !KCACHE[key].klines[tf]) return false;
  const karr = KCACHE[key].klines[tf];
  if (!karr.length) return false;
  const lastTs = karr[karr.length - 1][0];
  try {
    const url = liveApi + '/api/klines?symbol=' + encodeURIComponent(key) + '&bar=' + encodeURIComponent(tf) + '&after=' + encodeURIComponent(lastTs);
    const d = await fetchLiveJson(url);
    if (!d || typeof d !== 'object') { updateLiveBadge(false); return false; }
    const newK = Array.isArray(d.klines) ? d.klines.slice(0, MAX_LIVE_MERGE_ITEMS) : [];
    const newV = Array.isArray(d.volumes) ? d.volumes : [];
    if (!newK.length) { liveLastSyncMs = Number.isFinite(Number(d.ts_ms)) ? Number(d.ts_ms) : Date.now(); updateLiveBadge(true); return true; }

    const varr = (KCACHE[key].volumes && KCACHE[key].volumes[tf]) ? KCACHE[key].volumes[tf] : null;
    const idxByTs = new Map();
    for (let i = Math.max(0, karr.length - 32); i < karr.length; i++) idxByTs.set(karr[i][0], i);
    let added = 0, updated = false;
    for (let i = 0; i < newK.length; i++) {
      const rawRow = newK[i];
      if (!Array.isArray(rawRow) || rawRow.length < 5) continue;
      const row = [Number(rawRow[0]), Number(rawRow[1]), Number(rawRow[2]), Number(rawRow[3]), Number(rawRow[4])];
      if (!row.every((n) => Number.isFinite(n) && n >= 0) || row[0] <= 0) continue;
      const ts = row[0];
      const volNum = Number(newV[i]);
      const vol = Number.isFinite(volNum) && volNum >= 0 ? volNum : 0;
      if (idxByTs.has(ts)) {
        const j = idxByTs.get(ts);
        if (karr[j][4] !== row[4] || karr[j][2] !== row[2] || karr[j][3] !== row[3]) updated = true;
        karr[j] = row;
        if (varr && j < varr.length) varr[j] = vol;
      } else if (ts > karr[karr.length - 1][0]) {
        karr.push(row);
        if (varr) varr.push(vol);
        idxByTs.set(ts, karr.length - 1);
        added++;
      }
    }
    liveLastSyncMs = Number.isFinite(Number(d.ts_ms)) ? Number(d.ts_ms) : Date.now();
    liveBarsAdded += added;
    if (added > 0 || updated) {
      prepSymbolLWC(key);
      const wasAtEnd = timeline.length > 0 && idx >= timeline.length - 2;
      const anchorKey = (L && L.timeline_anchor && KCACHE[L.timeline_anchor]) ? L.timeline_anchor : slotKey.a;
      if (tf === bar && (key === anchorKey || key === slotKey.a)) {
        if (key === anchorKey) {
          timeline = KCACHE[anchorKey].klines[bar].map((r) => r[0]);
          buildEquitySeries();
        }
        if (wasAtEnd && view === 'all' && !focusT) {
          idx = timeline.length - 1;
          anchorMs = timeline[idx];
        }
        dataKey = '';
        render();
        if (added > 0 && view === 'all' && !focusT) applyView();
      }
    }
    updateLiveBadge(true);
    return true;
  } catch (e) {
    updateLiveBadge(false);
    return false;
  }
}

async function syncLivePortfolio() {
  if (!liveApi || !livePortfolioId) return false;
  try {
    const d = await fetchLiveJson(liveApi + '/api/portfolio?id=' + encodeURIComponent(livePortfolioId));
    if (!d || typeof d !== 'object') return false;
    const det = d.detail || {}, perf = d.performance || {};
    let changed = false;
    if (Number.isFinite(Number(det.marginBalance))) { T.meta.account_margin = Number(det.marginBalance); T.meta.official_equity = Number(det.marginBalance); changed = true; }
    if (Number.isFinite(Number(det.copyAum))) { T.meta.aum = Number(det.copyAum); changed = true; }
    if (Number.isFinite(Number(det.copierPnl))) { T.meta.copier_pnl = Number(det.copierPnl); changed = true; }
    if (Number.isFinite(Number(perf.cum_pnl))) { T.meta.official_cum_pnl = Number(perf.cum_pnl); changed = true; }

    // Merge any newly closed or updated positions keyed by pid OR (key|side|open_ts)
    const byPid = new Map(), bySig = new Map();
    for (const t of T.trades) {
      if (t.pid) byPid.set(String(t.pid), t);
      bySig.set(tradeKey(t) + '|' + t.side + '|' + Number(t.open_ts), t);
    }
    let tradesChanged = false;
    const rawPositions = Array.isArray(d.positions) ? d.positions.slice(0, MAX_LIVE_MERGE_ITEMS) : [];
    for (const p of rawPositions) {
      if (!p || typeof p !== 'object') continue;
      const pid = String(p.id || p.positionId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      const symClean = String(p.symbol || '').toUpperCase();
      const openedNum = Number(p.opened), avgCostNum = Number(p.avgCost);
      if (!/^[A-Z0-9]{2,24}$/.test(symClean) || !Number.isFinite(openedNum) || openedNum <= 0 || !Number.isFinite(avgCostNum) || avgCostNum <= 0) continue;
      const symKey = symClean;
      const side = String(p.side || '').toLowerCase() === 'short' ? 'short' : 'long';
      const sig = symKey + '|' + side + '|' + openedNum;
      const ex = (pid && byPid.get(pid)) || bySig.get(sig);
      const closingPnlNum = p.closingPnl != null ? Number(p.closingPnl) : null;
      const closedNum = p.closed != null ? Number(p.closed) : null;
      const avgCloseNum = p.avgClosePrice != null ? Number(p.avgClosePrice) : null;
      const closedVolNum = p.closedVolume != null ? Number(p.closedVolume) : null;
      if (ex) {
        if (closingPnlNum != null && Number.isFinite(closingPnlNum) && Math.abs((ex.pnl || 0) - closingPnlNum) > 0.01) { ex.pnl = closingPnlNum; tradesChanged = true; }
        if (closedNum && Number.isFinite(closedNum) && ex.close_ts == null) {
          ex.close_ts = closedNum; ex.close_px = Number.isFinite(avgCloseNum) ? avgCloseNum : ex.close_px; ex.close_conf = 'exact';
          ex.hold_h = Math.round((closedNum - ex.open_ts) / 36000) / 100;
          tradesChanged = true;
        }
        if (closedVolNum != null && Number.isFinite(closedVolNum)) ex.closed_vol = closedVolNum;
      } else {
        const nextId = T.trades.reduce((mx, x) => Math.max(mx, Number(x.id) || 0), 0) + 1;
        const symShort = symKey.replace(/USDT$/, '');
        const qtyRaw = Number(p.maxOpenInterest || p.closedVolume || 0);
        const qty = Number.isFinite(qtyRaw) && qtyRaw >= 0 ? qtyRaw : 0;
        const nt = {
          id: nextId, pid, sym: symShort, key: symKey, inst: symKey + ' 永续',
          side, lev: p.isolated ? '逐仓' : '全仓',
          qty, closed_vol: Number.isFinite(closedVolNum) && closedVolNum >= 0 ? closedVolNum : 0,
          open_px: avgCostNum, close_px: Number.isFinite(avgCloseNum) ? avgCloseNum : null,
          open_ts: openedNum, close_ts: Number.isFinite(closedNum) ? closedNum : null,
          hold_h: (Number.isFinite(closedNum) && closedNum > 0) ? Math.round((closedNum - openedNum) / 36000) / 100 : null,
          notional: qty * avgCostNum, pnl: Number.isFinite(closingPnlNum) ? closingPnlNum : 0,
          close_conf: (Number.isFinite(closedNum) && closedNum > 0) ? 'exact' : 'reported', legs_status: 'none', legs: [], quotes: [], shots: [],
        };
        T.trades.push(nt);
        if (pid) byPid.set(pid, nt);
        bySig.set(sig, nt);
        tradesChanged = true;
      }
    }
    livePortfolioSynced = true;
    liveLastSyncMs = Number.isFinite(Number(d.ts_ms)) ? Number(d.ts_ms) : Date.now();
    if (changed || tradesChanged) {
      hydrateMetaAndKpis();
      if (tradesChanged) { buildSymbar(); buildTrades(); buildSeekMarks(); buildEquitySeries(); }
      render();
    }
    updateLiveBadge(true);
    return true;
  } catch (e) {
    return false;
  }
}

function startLiveSync() {
  resolveLiveConfig();
  if (!liveApi) return;
  const anchorKey = (L && L.timeline_anchor && KCACHE[L.timeline_anchor]) ? L.timeline_anchor : slotKey.a;
  syncLiveKlines(slotKey.a, bar);
  if (anchorKey && anchorKey !== slotKey.a) syncLiveKlines(anchorKey, bar);
  if (livePortfolioId) syncLivePortfolio();
  if (liveKlineTimer) clearInterval(liveKlineTimer);
  liveKlineTimer = setInterval(() => {
    if (document.hidden || view !== 'all' || focusT) return;
    syncLiveKlines(slotKey.a, bar);
  }, 10000);
  if (livePortTimer) clearInterval(livePortTimer);
  if (livePortfolioId) {
    livePortTimer = setInterval(() => {
      if (document.hidden) return;
      syncLivePortfolio();
    }, 60000);
  }
}

async function boot() {
  const trResp = await fetch('data/trades.json');
  if (!trResp.ok) throw new Error('trades.json HTTP ' + trResp.status);
  T = await trResp.json();
  if (T.meta && T.meta.has_ai_reviews !== false) {
    const aiResp = await fetch('data/ai_pa_reviews.json').catch(() => null);
    AI = (aiResp && aiResp.ok) ? await aiResp.json() : null;
  } else {
    AI = null;
  }
  L = T.layout || {
    mode: (T.symbols || []).length === 2 ? 'dual_split' : ((T.symbols || []).length >= 3 ? 'multi_director' : 'single_focus'),
    default_bar: '1H', default_view_window: 'fit_all', equity_mode: T.meta?.init_capital ? 'account_balance' : 'cumulative_pnl',
    solo_pre: { '4H': 8, '1H': 16, '30m': 20, '15m': 24 }, solo_post: { '4H': 6, '1H': 10, '30m': 12, '15m': 16 },
    solo_win: { '4H': 48, '1H': 72, '30m': 84, '15m': 96 }, lead_bars: { '4H': 3, '1H': 6, '30m': 10, '15m': 14 },
    cluster_bucket: 'day',
    features: { symbar_mode: (T.symbols || []).length >= 3 ? 'pills' : 'hidden', enable_autosym_director: (T.symbols || []).length >= 3, enable_cluster_markers: false, list_page_size: 0, enable_quotes: !!(T.posts && T.posts.length), enable_shots: !!(T.shots && T.shots.length), enable_legs: T.trades.some((t) => (t.legs || []).length > 0) },
  };
  mode = L.mode;
  pageSize = L.features.list_page_size || 0;
  slots = mode === 'dual_split' ? ['a', 'b'] : ['a'];
  $('chartbox-b').hidden = mode !== 'dual_split';

  // Ensure T.symbols exists cleanly
  if (!T.symbols || !T.symbols.length) {
    const m = new Map();
    for (const t of T.trades) { const k = tradeKey(t); if (!m.has(k)) m.set(k, { key: k, sym: tradeSym(t), inst: t.inst || k, count: 0, pnl: 0 }); const s = m.get(k); s.count++; s.pnl += tradePnl(t); }
    T.symbols = Array.from(m.values()).sort((a, b) => b.count - a.count);
  }
  const anchor = (L.timeline_anchor && T.symbols.some((s) => s.key === L.timeline_anchor)) ? L.timeline_anchor : T.symbols[0].key;
  slotKey.a = mode === 'dual_split' ? T.symbols[0].key : anchor;
  if (mode === 'dual_split') slotKey.b = (T.symbols[1] || T.symbols[0]).key;

  bar = BARS[L.default_bar] ? L.default_bar : '1H';
  document.querySelectorAll('.barbtn').forEach((x) => x.classList.toggle('on', x.dataset.bar === bar));

  hydrateMetaAndKpis();
  initCharts();
  bindTips();
  bindControls();

  // Load initial slot(s) before timeline setup
  const initLoads = slots.map((sl) => loadSymbolData(slotKey[sl]));
  if (anchor && !slots.some((sl) => slotKey[sl] === anchor)) initLoads.push(loadSymbolData(anchor));
  await Promise.all(initLoads);
  for (const sl of slots) setSlotHeader(sl, slotKey[sl]);

  setBar(bar);
  idx = timeline.length - 1;
  anchorMs = timeline[idx];
  buildSymbar(); buildTrades(); buildSeekMarks(); buildPostMarks();
  render(); applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
  setTimeout(() => { fitCharts(); renderAllOverlays(); }, 180);
  if ((T.symbols || []).length > slots.length) setTimeout(preloadAllSymbols, 250);
  startLiveSync();

  window.__kolTradeK = {
    get mode() { return mode; }, get bar() { return bar; }, get view() { return view; }, get focus() { return focus; },
    get timeline() { return timeline; }, get layout() { return L; }, toSec, fromSec, tickLabel,
    get liveState() { return { liveApi, livePortfolioId, liveLastSyncMs, liveBarsAdded, livePortfolioSynced }; },
    syncNow: async () => { await syncLiveKlines(slotKey.a, bar); if (livePortfolioId) await syncLivePortfolio(); },
    seekToIdx: (i) => { idx = Math.max(0, Math.min(timeline.length - 1, i)); anchorMs = timeline[idx]; render(); if (view === 'play') applyView(); },
    stop, play, jumpToTrade: (id) => { const t = T.trades.find((x) => String(x.id) === String(id)); if (t) jumpToTrade(t); },
  };
}

boot().catch((err) => {
  const d = document.createElement('div'); d.className = 'booterr';
  d.textContent = '加载失败：' + (err && err.message ? err.message : err) + '（请通过本地 HTTP 服务或 GitHub Pages 打开）';
  document.body.appendChild(d);
});
})();
