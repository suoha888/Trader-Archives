/* 熬鹰资本「P2 黄仁勋事件链」26 笔实盘 K 线复盘
 * 数据：data/trades.json + data/klines/<SYMBOL>.json（按品种懒加载四周期+成交量+历史预热）+ data/ai_pa_reviews.json
 * 时间：存储真实 UTC 毫秒；图轴统一平移 +8h 后按纯 getUTC* 渲染北京时间
 */
(function () {
'use strict';

const TZ = 8 * 3600 * 1000;
const TZ_SHIFT = TZ / 1000;
const $ = (id) => document.getElementById(id);
const BARS = { '15m': 900000, '30m': 1800000, '1H': 3600000, '4H': 14400000 };
const WINDOW = { '15m': 300, '30m': 220, '1H': 150, '4H': 90 };
const SOLO_PRE  = { '4H': 8, '1H': 16, '30m': 20, '15m': 24 };
const SOLO_POST = { '4H': 6, '1H': 10, '30m': 12, '15m': 16 };
const SOLO_WIN  = { '4H': 48, '1H': 72, '30m': 84, '15m': 96 };
// 全局播放自动切品种：提前多少根 K 线预切到下一笔即将开仓的品种
const LEAD_BARS = { '4H': 3, '1H': 6, '30m': 10, '15m': 14 };
const CH = 15, CW = 26;
const MIN_BAR_PX = 0.5;
const NEAR_PX = 18;

const LOGO = {
  BTCUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#F7931A"/><path fill="#fff" d="M46.103 27.444c.637-4.258-2.605-6.547-7.038-8.074l1.438-5.768-3.511-.875-1.4 5.616c-.923-.23-1.871-.447-2.813-.662l1.41-5.653-3.509-.875-1.439 5.766c-.764-.174-1.514-.346-2.242-.527l.004-.018-4.572-1.143-.882 3.547s2.463.565 2.441.607c1.361.34 1.608 1.241 1.568 1.956l-1.568 6.289c.094.023.216.05.35.082-.113-.028-.234-.06-.35-.082l-2.2 8.821c-.166.412-.588 1.031-1.536.635.034.02-2.441-.609-2.441-.609l-1.668 3.853 4.317 1.076c.803.2 1.591.412 2.369.612l-1.453 5.831 3.507.875 1.439-5.765c.962.26 1.898.5 2.814.726l-1.432 5.735 3.511.875 1.452-5.822c5.987 1.132 10.489.675 12.385-4.739 1.528-4.358-.077-6.875-3.226-8.515 2.294-.527 4.022-2.028 4.483-5.14zM38.079 38.69c-1.085 4.354-8.406 2.002-10.785 1.398l1.928-7.729c2.379.594 9.977 1.762 8.857 6.331zm1.158-10.909c-.988 3.96-7.086 1.951-9.065 1.457l1.748-7.01c1.979.494 8.327 1.415 7.317 5.553z"/></svg>',
  ETHUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#627EEA"/><polygon fill="#fff" fill-opacity=".65" points="32,10 32,26.4 45.8,32.6"/><polygon fill="#fff" points="32,10 18.2,32.6 32,26.4"/><polygon fill="#fff" fill-opacity=".65" points="32,42.5 32,54 45.8,35.3"/><polygon fill="#fff" points="32,54 32,42.5 18.2,35.3"/><polygon fill="#fff" fill-opacity=".25" points="32,40 45.8,32.6 32,26.4"/><polygon fill="#fff" fill-opacity=".6" points="18.2,32.6 32,40 32,26.4"/></svg>',
  ZECUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#F4B728"/><circle cx="32" cy="32" r="24" fill="none" stroke="#fff" stroke-width="3.2"/><path fill="#fff" d="M29.4 13.5h5.2v5.3h9.2v4.6L28.6 40.6h15.2v5h-9.2v5.2h-5.2v-5.2h-9.2v-4.6l15.2-17.2H20.2v-5h9.2v-5.3z"/></svg>',
  NVDAUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#76B900"/><path fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round" d="M12 32c5-11 16-16 26-14 8 1.5 14 7.5 14 14s-6 12.5-15 13c-8 .4-14.5-4.5-15.5-11-.8-5.2 3.2-10 9.2-10.3 4.8-.2 8.8 2.8 9 7 .2 3.5-2.6 6.2-6.2 6.2-2.6 0-4.6-1.7-4.6-3.9"/></svg>',
  SKHYNIXUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#EA002C"/><path fill="#F47725" d="M36 10c10 0 18 6.5 18 14.5 0 6.2-4.8 11.2-12 12.8 4.2-4 5-9.5 1.8-13.2-2.8-3.2-8.2-3.8-13.8-1.4C31 15 32.5 10 36 10z"/><text x="30" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="25" fill="#fff">SK</text></svg>',
  MUUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#005CB9"/><ellipse cx="32" cy="32" rx="23" ry="11" transform="rotate(-24 32 32)" fill="none" stroke="#7CC4FA" stroke-width="3"/><path fill="#fff" d="M17 44V20h6.6l8.4 13.6L40.4 20H47v24h-6.2V30.4L33.4 42h-2.8l-7.4-11.6V44H17z"/></svg>',
  SNDKUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#E31837"/><path fill="#fff" d="M44 17H24.5c-4.7 0-8.5 3.6-8.5 8.1 0 4.2 3.1 7.3 7.8 8.2l11.4 2.1c1.8.3 2.8 1.2 2.8 2.5 0 1.6-1.5 2.7-3.8 2.7H17v6.4h18.2c6.2 0 10.8-3.8 10.8-9.2 0-4.7-3.4-7.9-8.8-8.9l-11-2c-1.8-.3-2.7-1.1-2.7-2.2 0-1.3 1.2-2.2 3.1-2.2H44V17z"/></svg>',
  SPCXUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0F172A"/><path fill="none" stroke="#fff" stroke-width="5.2" stroke-linecap="round" d="M17 46L34 29M17 18l27 28"/><path fill="none" stroke="#38BDF8" stroke-width="4.4" stroke-linecap="round" d="M27 36c6-9 15-16 25-20"/></svg>',
  NIULAIUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#D97706"/><path fill="#FFFBEB" d="M14 19c2 9 7 14 13 15l-2 12h14l-2-12c6-1 11-6 13-15-4 5-8 7-13 7h-10c-5 0-9-2-13-7z"/><circle cx="27" cy="35" r="2.2" fill="#92400E"/><circle cx="37" cy="35" r="2.2" fill="#92400E"/></svg>',
  CLUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#1C1917"/><path fill="#F59E0B" d="M32 10c0 0-16 19-16 30a16 16 0 0 0 32 0c0-11-16-30-16-30z"/><path fill="#FEF3C7" fill-opacity=".65" d="M25 38a7 7 0 0 0 7 7c-2-1-4-4-4-8 0-3 1-7 3-11-3 4-6 8-6 12z"/></svg>',
  CRCLUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#0EA5E9"/><circle cx="32" cy="32" r="20" fill="none" stroke="#fff" stroke-width="6.5"/><circle cx="32" cy="32" r="8.5" fill="#fff"/></svg>',
  HYPEUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#052E2B"/><path fill="#5EEAD4" d="M16 34c0-11 7-18 13-18 4 0 6 4 6 9 0 5-2 8-2 11 0 3 2 5 5 5 5 0 9-5 10-12 0 11-6 19-14 19-5 0-8-4-8-9 0-4 2-7 2-10 0-3-1.5-5-4-5-4 0-7 5-8 10z"/></svg>',
  ANTUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#D97757"/><path fill="#fff" d="M26 16h6.5l13 32h-7l-2.6-7H23.2l-2.7 7h-6.8l12.3-32zm-.6 19.5h8.2L29.5 24l-4.1 11.5z"/></svg>',
  XAUUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#CA8A04"/><polygon fill="#FEF08A" points="16,44 22,22 42,22 48,44"/><polygon fill="#EAB308" points="22,22 42,22 39,38 25,38"/><text x="32" y="36" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="14" fill="#713F12">Au</text></svg>',
  '1000PEPEUSDT': '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#16A34A"/><circle cx="23" cy="24" r="7" fill="#fff"/><circle cx="41" cy="24" r="7" fill="#fff"/><circle cx="24.5" cy="24" r="3.2" fill="#111827"/><circle cx="42.5" cy="24" r="3.2" fill="#111827"/><path fill="#B91C1C" d="M18 39c6 4 22 4 28 0-4 7-24 7-28 0z"/></svg>',
  KAVAUSDT: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#FF564F"/><rect x="17" y="15" width="7.5" height="34" rx="1.5" fill="#fff"/><polygon fill="#fff" points="27,32 42,15 50,15 35.5,32 50,49 42,49"/></svg>',
};
function logoHtml(key) {
  if (LOGO[key]) return LOGO[key];
  return '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#5C5234"/><text x="32" y="40" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="24" fill="#fff">' + esc(key.slice(0, 2)) + '</text></svg>';
}

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtUSD = (v, d = 0) => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return (v < 0 ? '-' : '') + '$' + s;
};
const fmtSig = (v, d = 0) => (v > 0 ? '+' : '') + fmtUSD(v, d);
const fmtShortUSD = (v) => {
  const a = Math.abs(v);
  const sg = v > 0 ? '+' : v < 0 ? '-' : '';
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
  if (a >= 1)   return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return v.toFixed(5);
};
const fmtPct = (v) => (v == null || isNaN(v)) ? '—' : (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
const pad2 = (n) => String(n).padStart(2, '0');
const fmtT = (ms) => {
  const d = new Date(ms + TZ);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) +
         ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
};
const fmtMD = (ms) => {
  const d = new Date(ms + TZ);
  return pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' +
         pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
};

const SEASONS = {
  s1: { id: 's1', base: 'data/seasons/s1/', label: '战局 1' },
  p2: { id: 'p2', base: 'data/', label: '战局 2' },
  s3: { id: 's3', base: 'data/seasons/s3/', label: '战局 3' },
};
let curSeason = 'p2';
let seasonSeq = 0;
function seasonBase() { return (SEASONS[curSeason] || SEASONS.p2).base; }

let T = null, AI = null;
const KCACHE = {};          // key -> raw json (cleared on season switch)
const LWC_CACHE = {};       // key -> { klines:{bar:[]}, vol:{bar:[]}, ind:{bar:{e20,e60,e200,rsi}} }
let curKey = 'ETHUSDT';
let bar = '1H';
let timeline = [];
let idx = 0;
let playing = false, timer = null, speed = 4;
let view = 'all';
let range = null;
let focusT = null, focus = null;
let soundOn = true, actx = null;
let autoSwitchSym = true;   // 全局播放时自动提前切换到即将下单的品种
let lastCueTradeId = null;  // 防止同一笔开仓前重复弹预告
let lastAutoSwitchIdx = -999; // 切镜冷却，防止并发持仓频繁抖动
let showLegs = false;
let showAiOverlay = true;
let soloUnlock = false;     // 单笔无剧透演练：用户是否手动提前解锁
let soloLastPhase = '';     // 记录单笔演练阶段变化（pre -> hold -> done）以自动刷新右侧复盘
let soloTab = 'ai';         // 'ai' | 'quotes' | 'legs'
let trFilter = 'all';       // 'all' | 'sym' | 'quoted'
let indOn = { vol: true, ema: false, rsi: false, quotes: true };

let chart = null, candleSeries = null, volSeries = null;
let emaSeries = {}, rsiChart = null, rsiSeries = null;
let priceLines = [];
let hoverMs = null;
let syncingRsi = false;
let curActives = [];
let curMarkers = [];
let curQuotesOnChart = [];
let dataKey = '';
let eqSeries = null, eqRange = { max: 1, min: 0 };
let anchorMs = null;
const fired = new Set();
const seenMk = new Set();

/* ---------- 音效 ---------- */
function beep(freq, dur, type, gain, delay) {
  if (!soundOn) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime + (delay || 0);
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t0); o.stop(t0 + dur);
  } catch (e) {}
}
const SFX = {
  buy:  () => { beep(660, 0.09, 'sine', 0.13); beep(880, 0.14, 'sine', 0.13, 0.07); },
  sell: () => { beep(660, 0.09, 'sine', 0.13); beep(440, 0.14, 'sine', 0.13, 0.07); },
  win:  () => { beep(523, 0.08, 'triangle', 0.14); beep(659, 0.08, 'triangle', 0.14, 0.08);
                beep(784, 0.18, 'triangle', 0.14, 0.16); },
  lose: () => { beep(392, 0.12, 'sawtooth', 0.07); beep(294, 0.24, 'sawtooth', 0.07, 0.12); },
};

function orderSide(t, isClose) {
  const buy = isClose ? t.side === 'short' : t.side === 'long';
  return buy ? 'B' : 'S';
}
const snap = (ms) => Math.floor(ms / BARS[bar]) * BARS[bar];
const toSec = (ms) => Math.floor(ms / 1000) + TZ_SHIFT;
const fromSec = (s) => (s - TZ_SHIFT) * 1000;
const TICK = { 0: 'Year', 1: 'Month', 2: 'DayOfMonth', 3: 'Time', 4: 'TimeWithSeconds',
  Year: 'Year', Month: 'Month', DayOfMonth: 'DayOfMonth', Time: 'Time', TimeWithSeconds: 'TimeWithSeconds' };
const tickLabel = (t, type) => {
  const d = new Date(t * 1000);
  const k = TICK[type];
  if (k === 'Year') return String(d.getUTCFullYear());
  if (k === 'Month') return (d.getUTCMonth() + 1) + '月';
  if (k === 'DayOfMonth') return String(d.getUTCDate());
  const hm = pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  return k === 'TimeWithSeconds' ? hm + ':' + pad2(d.getUTCSeconds()) : hm;
};

/* ---------- EMA / Wilder RSI ---------- */
function calcEMA(pre, closes, n) {
  const all = pre.concat(closes);
  const offset = pre.length;
  const out = new Array(closes.length);
  const k = 2 / (n + 1);
  if (all.length >= n) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += all[i];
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
  const all = pre.concat(closes);
  const offset = pre.length;
  const out = new Array(closes.length);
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
  const raw = KCACHE[key];
  if (!raw || LWC_CACHE[key]) return;
  const entry = { klines: {}, vol: {}, ind: {} };
  for (const b in BARS) {
    const karr = raw.klines[b] || [];
    const varr = (raw.volumes && raw.volumes[b]) ? raw.volumes[b] : [];
    const vmap = new Map();
    for (const v of varr) vmap.set(v[0], v[1]);
    entry.klines[b] = karr.map((k) => ({ time: toSec(k[0]), open: k[1], high: k[2], low: k[3], close: k[4] }));

    const vols = [], vVals = [];
    for (let i = 0; i < karr.length; i++) {
      const k = karr[i];
      const vm = vmap.get(k[0]) || 0;
      vVals.push(vm);
      const start = Math.max(0, i - 19);
      let s = 0, cnt = 0;
      for (let j = start; j <= i; j++) { if (vVals[j] > 0) { s += vVals[j]; cnt++; } }
      const avg = cnt ? s / cnt : 0;
      const surge = avg > 0 && vm >= avg * 1.5;
      const up = k[4] >= k[1];
      vols.push({
        time: toSec(k[0]),
        value: vm,
        color: up ? (surge ? 'rgba(10,143,91,.76)' : 'rgba(10,143,91,.30)')
                  : (surge ? 'rgba(217,56,58,.76)' : 'rgba(217,56,58,.30)'),
        ratio: avg > 0 ? vm / avg : 1,
      });
    }
    entry.vol[b] = vols;

    const pre = (raw.warmup && raw.warmup[b]) ? raw.warmup[b] : [];
    const closes = karr.map((k) => k[4]);
    const e20 = calcEMA(pre, closes, 20);
    const e60 = calcEMA(pre, closes, 60);
    const e200 = calcEMA(pre, closes, 200);
    const rsi = calcRSI(pre, closes, 14);
    const toPts = (arr) => {
      const pts = [];
      for (let i = 0; i < karr.length; i++) {
        if (arr[i] != null && isFinite(arr[i])) pts.push({ time: toSec(karr[i][0]), value: arr[i] });
      }
      return pts;
    };
    entry.ind[b] = {
      e20: toPts(e20), e60: toPts(e60), e200: toPts(e200), rsi: toPts(rsi),
      raw: { e20, e60, e200, rsi },
    };
  }
  LWC_CACHE[key] = entry;
}

async function loadSymbolData(key) {
  if (KCACHE[key]) return KCACHE[key];
  const mySeq = seasonSeq;
  const mask = $('chart-loading');
  if (mask) mask.hidden = false;
  try {
    const r = await fetch(seasonBase() + 'klines/' + key + '.json');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    if (mySeq !== seasonSeq) return null;
    KCACHE[key] = data;
    prepSymbolLWC(key);
  } finally {
    if (mask && mySeq === seasonSeq) mask.hidden = true;
  }
  return KCACHE[key];
}

/* ---------- 图表初始化 ---------- */
function initCharts() {
  const el = $('chart-main');
  chart = LightweightCharts.createChart(el, {
    width: el.clientWidth || 900,
    height: el.clientHeight || 360,
    layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#5C5234', fontSize: 11 },
    grid: { vertLines: { color: '#F8F1D2' }, horzLines: { color: '#F8F1D2' } },
    rightPriceScale: { borderColor: '#EFE2B4', minimumWidth: 74, scaleMargins: { top: 0.08, bottom: 0.24 } },
    timeScale: { borderColor: '#EFE2B4', timeVisible: true, secondsVisible: false, rightOffset: 0, tickMarkFormatter: tickLabel },
    localization: { timeFormatter: (t) => fmtT(fromSec(t)), priceFormatter: (p) => fmtPx(p) },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
  });
  candleSeries = chart.addCandlestickSeries({
    upColor: '#0A8F5B', downColor: '#D9383A', borderVisible: false,
    wickUpColor: '#0A8F5B', wickDownColor: '#D9383A',
  });
  volSeries = chart.addHistogramSeries({
    priceFormat: { type: 'volume' }, priceScaleId: '', lastValueVisible: false, priceLineVisible: false,
  });
  volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.79, bottom: 0 } });

  for (const [id, color, lineWidth] of [['e20', '#2563EB', 1.4], ['e60', '#D97706', 1.4], ['e200', '#7C3AED', 1.6]]) {
    emaSeries[id] = chart.addLineSeries({
      color, lineWidth, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: true,
    });
  }

  const rel = $('rsi-main');
  rsiChart = LightweightCharts.createChart(rel, {
    width: rel.clientWidth || 900, height: rel.clientHeight || 68,
    layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#5C5234', fontSize: 10 },
    grid: { vertLines: { color: '#F8F1D2' }, horzLines: { color: '#FBF6E2' } },
    rightPriceScale: { borderColor: '#EFE2B4', minimumWidth: 74, scaleMargins: { top: 0.1, bottom: 0.1 } },
    timeScale: { visible: false, borderColor: '#EFE2B4', rightOffset: 0 },
    localization: { timeFormatter: (t) => fmtT(fromSec(t)), priceFormatter: (p) => p.toFixed(1) },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
  });
  rsiSeries = rsiChart.addLineSeries({
    color: '#7C3AED', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: true,
    autoscaleInfoProvider: () => ({ priceRange: { minValue: 5, maxValue: 95 } }),
  });
  rsiSeries.createPriceLine({ price: 70, color: 'rgba(217,56,58,.52)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' });
  rsiSeries.createPriceLine({ price: 30, color: 'rgba(10,143,91,.52)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' });

  chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
    if (r && indOn.rsi && !syncingRsi) {
      syncingRsi = true;
      try { rsiChart.timeScale().setVisibleLogicalRange(r); } catch (e) {}
      syncingRsi = false;
    }
    renderAllOverlays();
  });
  rsiChart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
    if (r && indOn.rsi && !syncingRsi) {
      syncingRsi = true;
      try { chart.timeScale().setVisibleLogicalRange(r); } catch (e) {}
      syncingRsi = false;
    }
  });
}

function syncOverlay() {
  const box = $('ov-main');
  if (!chart || !box) return;
  let pw = 66, th = 24;
  try { pw = chart.priceScale('right').width() || 66; } catch (e) {}
  try { th = chart.timeScale().height() || 24; } catch (e) {}
  box.style.right = pw + 'px';
  box.style.bottom = th + 'px';
}

function fitCharts() {
  const el = $('chart-main');
  if (el && chart) {
    const w = el.clientWidth, h = el.clientHeight;
    if (w > 0 && h > 0) { try { chart.resize(w, h); } catch (e) {} }
  }
  const rel = $('rsi-main');
  if (rel && rsiChart && indOn.rsi) {
    const rw = rel.clientWidth, rh = rel.clientHeight;
    if (rw > 0 && rh > 0) { try { rsiChart.resize(rw, rh); } catch (e) {} }
  }
  syncOverlay();
}

function syncRsiRanges() {
  if (!indOn.rsi || !chart || !rsiChart) return;
  try {
    const r = chart.timeScale().getVisibleLogicalRange();
    if (r) rsiChart.timeScale().setVisibleLogicalRange(r);
  } catch (e) {}
}

function fmtVolUSDT(vM) {
  if (!vM || vM <= 0) return '';
  if (vM >= 100) return '$' + (vM / 100).toFixed(2) + '亿';
  if (vM >= 1) return '$' + vM.toFixed(1) + 'M';
  return '$' + Math.round(vM * 1000) + 'K';
}

function curKArr() { return (KCACHE[curKey] && KCACHE[curKey].klines[bar]) ? KCACHE[curKey].klines[bar] : []; }
function barIdxAt(key, ms) {
  const arr = (KCACHE[key] && KCACHE[key].klines[bar]) ? KCACHE[key].klines[bar] : [];
  let lo = 0, hi = arr.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid][0] <= ms) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
function candleAt(key, ms) {
  const arr = (KCACHE[key] && KCACHE[key].klines[bar]) ? KCACHE[key].klines[bar] : [];
  const i = barIdxAt(key, ms);
  return i >= 0 ? arr[i] : null;
}
function countUpTo(key, ms) {
  const arr = (KCACHE[key] && KCACHE[key].klines[bar]) ? KCACHE[key].klines[bar] : [];
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid][0] <= ms) lo = mid + 1; else hi = mid;
  }
  return lo;
}
function idxOfMs(ms) {
  let lo = 0, hi = timeline.length - 1, ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid] <= ms) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

function setBar(b) {
  bar = b;
  // 始终优先使用当前战局内标准连续网格品种（ETHUSDT/BTCUSDT）作为全局统一时间轴，
  // 避免自动切到非均匀归档品种时主时间轴长度跳变！
  let refKey = curKey;
  for (const cand of ['ETHUSDT', 'BTCUSDT']) {
    if (KCACHE[cand] && KCACHE[cand].has_volume && KCACHE[cand].klines[b] && KCACHE[cand].klines[b].length) {
      refKey = cand;
      break;
    }
  }
  const arr = (KCACHE[refKey] && KCACHE[refKey].klines[b]) ? KCACHE[refKey].klines[b] : curKArr();
  timeline = arr.map((k) => k[0]);
  dataKey = '';
  seenMk.clear();
  buildEquitySeries();
}

function buildEquitySeries() {
  const n = timeline.length;
  const lock = new Array(n), up = new Array(n), eq = new Array(n);
  const closes = [];
  const sorted = T.trades.slice().sort((a, b) => a.close_ts - b.close_ts);

  // Realized curve across all 26 trades + live unrealized for current symbol when cached
  for (let i = 0; i < n; i++) {
    const ms = timeline[i];
    let real = 0, upnl = 0;
    for (const t of sorted) {
      const oc = snap(t.open_ts), cc = snap(t.close_ts);
      if (cc <= ms) {
        real += t.pnl;
      } else if (oc <= ms && KCACHE[t.key]) {
        const c = candleAt(t.key, ms);
        if (c && t.open_px > 0) {
          const qtyEst = t.notional / t.open_px;
          upnl += (t.side === 'short' ? (t.open_px - c[4]) : (c[4] - t.open_px)) * qtyEst;
        }
      }
    }
    lock[i] = real;
    up[i] = upnl;
    eq[i] = real + upnl;
  }
  let prev = 0;
  for (const t of sorted) {
    const ci = idxOfMs(snap(t.close_ts));
    prev += t.pnl;
    closes.push({ i: ci, v: prev, id: t.id });
  }
  eqSeries = { n, lock, up, eq, closes };
  let mx = 0, mn = 0;
  for (let i = 0; i < n; i++) {
    if (eq[i] > mx) mx = eq[i];
    if (lock[i] > mx) mx = lock[i];
    if (eq[i] < mn) mn = eq[i];
    if (lock[i] < mn) mn = lock[i];
  }
  const span = Math.max(50000, mx - mn);
  eqRange = {
    max: mx > 0 ? mx + span * 0.08 : span * 0.12,
    min: mn < 0 ? mn - span * 0.10 : 0,
  };
}

function eqStats(m) {
  if (!eqSeries || m <= 0 || !timeline.length) return { peak: 0, peakAt: 0, mdd: 0, ddAt: 0, ddFrom: 0, ddPeak: 0 };
  const curMs = timeline[Math.min(m - 1, timeline.length - 1)];
  let peak = 0, peakAt = 0, runPeak = 0, runPeakAt = 0;
  let maxDdVal = 0, ddAt = 0, ddFrom = 0, ddPeak = 0;
  // Strictly compute peak & max drawdown from exact trade-by-trade cum_events so 15m/30m/1H/4H NEVER diverge!
  for (const ev of (T.cum_events || [])) {
    if (snap(ev.ts) > curMs) break;
    const ei = idxOfMs(snap(ev.ts));
    const v = ev.cum_realized;
    if (v > peak) { peak = v; peakAt = ei; }
    if (v > runPeak) { runPeak = v; runPeakAt = ei; }
    const dd = v - runPeak;
    if (dd < maxDdVal) { maxDdVal = dd; ddAt = ei; ddFrom = runPeakAt; ddPeak = runPeak; }
  }
  return { peak, peakAt, mdd: maxDdVal, ddAt, ddFrom, ddPeak };
}

/* ---------- 图表数据灌入 ---------- */
function clearPriceLines() {
  for (const l of priceLines) { try { candleSeries.removePriceLine(l); } catch (e) {} }
  priceLines = [];
}

function setChartData(curMs) {
  const lwc = LWC_CACHE[curKey];
  if (!lwc || !candleSeries) return;
  const full = view === 'all';
  const k = curKey + '|' + bar + '|' + (full ? 'ALL' : curMs) + '|' +
            (indOn.vol ? 'V' : '') + (indOn.ema ? 'E' : '') + (indOn.rsi ? 'R' : '');
  if (k === dataKey) return;
  dataKey = k;

  const hasVol = !!(KCACHE[curKey] && KCACHE[curKey].has_volume);
  const showVol = indOn.vol && hasVol;
  candleSeries.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: showVol ? 0.24 : 0.06 } });

  const allK = lwc.klines[bar] || [];
  const allV = lwc.vol[bar] || [];
  const ind = lwc.ind[bar];
  const n = full ? allK.length : countUpTo(curKey, curMs);
  const cutoff = n > 0 ? allK[n - 1].time : -Infinity;

  candleSeries.setData(full ? allK : allK.slice(0, n));
  volSeries.setData(showVol ? (full ? allV : allV.slice(0, n)) : []);
  for (const id of ['e20', 'e60', 'e200']) {
    if (indOn.ema && ind && ind[id]) {
      emaSeries[id].setData(full ? ind[id] : ind[id].filter((p) => p.time <= cutoff));
    } else {
      emaSeries[id].setData([]);
    }
  }
  if (indOn.rsi && ind && ind.rsi) {
    rsiSeries.setData(full ? ind.rsi : ind.rsi.filter((p) => p.time <= cutoff));
  } else {
    rsiSeries.setData([]);
  }
}

function updateHeaderReadout(ms, isHover) {
  const c = candleAt(curKey, ms);
  $('main-px-lbl').textContent = isHover ? fmtMD(ms) : '最新';
  $('main-px').textContent = c ? fmtPx(c[4]) : '—';

  const vEl = $('main-vol');
  const lwc = LWC_CACHE[curKey];
  const hasVol = !!(KCACHE[curKey] && KCACHE[curKey].has_volume);
  const bi = barIdxAt(curKey, ms);
  if (vEl) {
    if (indOn.vol && hasVol && lwc && bi >= 0 && lwc.vol[bar][bi]) {
      const vo = lwc.vol[bar][bi];
      vEl.textContent = '量 ' + fmtVolUSDT(vo.value) + (vo.ratio >= 1.4 ? ' (' + vo.ratio.toFixed(1) + '×)' : '');
      vEl.className = 'vol-hd' + (vo.ratio >= 1.5 ? ' surge' : '');
    } else if (!hasVol) {
      vEl.textContent = (bar === '15m' || bar === '30m') ? '币安归档(无量·非#26段1H)' : '币安归档(无量)';
      vEl.className = 'vol-hd';
    } else {
      vEl.textContent = '';
      vEl.className = 'vol-hd';
    }
  }

  const indEl = $('main-ind');
  const rsiLbl = $('rsi-lbl-main');
  if (indEl && lwc && lwc.ind[bar] && bi >= 0) {
    const raw = lwc.ind[bar].raw;
    const parts = [];
    if (indOn.ema) {
      if (raw.e20[bi] != null) parts.push('<span class="e20">E20 ' + fmtPx(raw.e20[bi]) + '</span>');
      if (raw.e60[bi] != null) parts.push('<span class="e60">E60 ' + fmtPx(raw.e60[bi]) + '</span>');
      if (raw.e200[bi] != null) parts.push('<span class="e200">E200 ' + fmtPx(raw.e200[bi]) + '</span>');
    }
    const rv = raw.rsi[bi];
    if (indOn.rsi && rv != null) {
      const rcls = rv >= 70 ? ' hi' : (rv <= 30 ? ' lo' : '');
      parts.push('<span class="rsi' + rcls + '">RSI ' + rv.toFixed(1) + '</span>');
      if (rsiLbl) {
        rsiLbl.textContent = 'RSI(14) ' + rv.toFixed(1) + (rv >= 70 ? ' 超买' : (rv <= 30 ? ' 超卖' : ''));
        rsiLbl.className = 'rsi-lbl' + rcls;
      }
    }
    indEl.innerHTML = parts.join('');
  } else if (indEl) {
    indEl.innerHTML = '';
  }
}

/* ---------- B/S 买卖标记 + 逐腿标记 + 喊单气泡 ---------- */
function mkMarker(t, isClose, ms) {
  const b = orderSide(t, isClose) === 'B';
  const c = candleAt(t.key, ms);
  const p = isClose ? t.close_px : t.open_px;
  const solo = !!focusT;
  return {
    time: toSec(ms),
    hi: c ? c[2] : p,
    lo: c ? c[3] : p,
    above: !b,
    cls: (b ? 'b' : 's') + (isClose ? ' hollow' : '') + (solo ? ' wide' : ''),
    text: solo ? (b ? '买 @' : '卖 @') + fmtPx(p) : (b ? 'B' : 'S') + t.id,
    w: solo ? 106 : CW,
    h: solo ? 20 : CH,
    t, isClose,
    key: t.key + (isClose ? '|c' : '|o') + t.id + '|' + ms,
  };
}

function mkLeg(t, lg, ms) {
  const isOpen = (lg.event === 'open' || lg.event === 'add');
  const b = t.side === 'short' ? !isOpen : isOpen;
  const c = candleAt(t.key, ms);
  return {
    time: toSec(ms),
    hi: c ? c[2] : lg.px,
    lo: c ? c[3] : lg.px,
    above: !b,
    cls: 'leg ' + (b ? 'b' : 's') + (isOpen ? '' : ' hollow'),
    text: lg.action,
    w: 36, h: 15, leg: true, t, isClose: !isOpen, lg,
    key: t.key + '|leg' + t.id + '|' + lg.ts + '|' + lg.event,
  };
}

function buildMarkers(curMs) {
  curMarkers = [];
  const rev = view === 'play';
  const list = focusT ? [focusT] : T.trades.filter((t) => t.key === curKey);
  for (const t of list) {
    if (t.key !== curKey) continue;
    const oc = snap(t.open_ts), cc = snap(t.close_ts);
    if (!rev || oc <= curMs) curMarkers.push(mkMarker(t, false, oc));
    if (!rev || cc <= curMs) curMarkers.push(mkMarker(t, true, cc));
    if ((focusT || showLegs) && (t.legs || []).length >= 2) {
      for (const lg of t.legs) {
        if (lg.event === 'open' || lg.event === 'close') continue; // 主开/平仓已用主标签标出
        const ls = snap(lg.ts);
        if (!rev || ls <= curMs) curMarkers.push(mkLeg(t, lg, ls));
      }
    }
  }
}

function renderMarkers() {
  const box = $('mk-main');
  if (!box || !chart || !candleSeries) return;
  const W = box.clientWidth, H = box.clientHeight;
  if (W <= 0 || H <= 0) return;

  const items = [];
  for (const m of curMarkers) {
    let x = null, y = null;
    try { x = chart.timeScale().timeToCoordinate(m.time); } catch (e) {}
    if (x == null || !isFinite(x) || x < -2 || x > W + 2) continue;
    try { y = candleSeries.priceToCoordinate(m.above ? m.hi : m.lo); } catch (e) {}
    if (y == null || !isFinite(y)) continue;
    const mw = m.w || CW, mh = m.h || CH;
    const half = Math.min(mw / 2, Math.max(8, W / 2 - 4));
    const cx = Math.max(half + 4, Math.min(W - half - 4, x));
    const ax = Math.max(-half + 8, Math.min(half - 8, x - cx));
    const cy = Math.max(4, Math.min(H - 4, y));
    items.push({ x: cx, ax, y: cy, above: m.above, cls: m.cls, text: m.text, key: m.key, time: m.time, w: mw, h: mh });
  }
  const placed = [];
  const order = items.slice().sort((a, b) => (a.above === b.above ? a.x - b.x : (a.above ? -1 : 1)));
  for (const it of order) {
    const mh = it.h, maxTop = Math.max(2, H - mh - 2);
    const cands = [];
    for (let k = 0; k < 7; k++) {
      const off = k * (mh + 3);
      cands.push(it.above ? it.y - 6 - off - mh : it.y + 6 + off);
    }
    if (it.above) { for (let t = 2; t <= maxTop; t += mh + 3) cands.push(t); }
    else { for (let t = maxTop; t >= 2; t -= mh + 3) cands.push(t); }
    let best = null;
    for (const top of cands) {
      if (top < 2 || top > maxTop) continue;
      const l = it.x - it.w / 2, r = it.x + it.w / 2;
      if (!placed.some((p) => !(r <= p.l || l >= p.r || top + mh <= p.t || top >= p.b))) { best = top; break; }
    }
    if (best === null) best = Math.max(2, Math.min(maxTop, it.above ? it.y - 6 - mh : it.y + 6));
    it.top = best;
    placed.push({ l: it.x - it.w / 2, r: it.x + it.w / 2, t: best, b: best + mh });
  }
  let h = '';
  for (const it of items) {
    const isNew = !seenMk.has(it.key);
    seenMk.add(it.key);
    h += '<div class="mk ' + it.cls + (it.above ? ' above' : ' below') + (isNew ? ' pop' : '') +
         '" data-t="' + it.time + '" style="left:' + it.x.toFixed(1) + 'px;top:' + it.top.toFixed(1) +
         'px;--ax:' + it.ax.toFixed(1) + 'px">' + it.text + '</div>';
  }
  box.innerHTML = h;
}

/* ---------- 图上喊单气泡图层（熬鹰专属增强） ---------- */
function renderQuoteDots() {
  const box = $('qt-main');
  if (!box || !chart || !candleSeries) return;
  if (!indOn.quotes) { box.innerHTML = ''; curQuotesOnChart = []; return; }
  const W = box.clientWidth, H = box.clientHeight;
  if (W <= 0 || H <= 0) return;

  const rev = view === 'play';
  const curMs = timeline[idx];
  const symName = curKey.replace('USDT', '');

  // Collect relevant quotes: if solo mode, show quotes linked to focusT; else show symbol-matched posts + quotes on this symbol's trades
  const qMap = new Map();
  if (focusT && focusT.key === curKey) {
    for (const q of (focusT.quotes || [])) qMap.set(q.url, q);
  } else {
    for (const t of T.trades) {
      if (t.key !== curKey) continue;
      for (const q of (t.quotes || [])) qMap.set(q.url, q);
    }
    for (const p of (T.posts || [])) {
      const hit = p.symbols.includes(curKey) || p.symbols.includes(symName) ||
                  (curKey === 'ETHUSDT' && p.symbols.includes('ETH')) ||
                  (curKey === 'BTCUSDT' && p.symbols.includes('BTC'));
      if (hit && !qMap.has(p.url)) {
        qMap.set(p.url, { ts: p.ts, sgt: p.sgt, dir: p.dir, url: p.url, text: p.text, tier: 'direct', rel: 'post' });
      }
    }
  }

  const maxY = (indOn.vol && KCACHE[curKey] && KCACHE[curKey].has_volume) ? H * 0.77 : H * 0.92;
  const placed = [];
  const mkBox = $('mk-main');
  if (mkBox) {
    mkBox.querySelectorAll('.mk').forEach((m) => {
      const mx = parseFloat(m.style.left), my = parseFloat(m.style.top);
      if (isFinite(mx) && isFinite(my)) placed.push({ x: mx, y: my + 8 });
    });
  }

  const list = [];
  let h = '';
  for (const q of Array.from(qMap.values()).sort((a, b) => a.ts - b.ts)) {
    const qs = snap(q.ts);
    if (rev && q.ts > curMs + BARS[bar] - 1) continue;
    const c = candleAt(curKey, qs);
    if (!c) continue;
    let x = null, y = null;
    try { x = chart.timeScale().timeToCoordinate(toSec(qs)); } catch (e) {}
    if (x == null || !isFinite(x) || x < 10 || x > W - 10) continue;
    const isBull = q.dir > 0, isBear = q.dir < 0;
    try { y = candleSeries.priceToCoordinate(isBull ? c[3] : c[2]); } catch (e) {}
    if (y == null || !isFinite(y)) continue;
    let py = isBull ? Math.min(maxY - 12, y + 22) : Math.max(14, y - 22);
    for (let k = 0; k < 5; k++) {
      if (!placed.some((p) => Math.abs(p.x - x) < 22 && Math.abs(p.y - py) < 22)) break;
      py = isBull ? Math.min(maxY - 12, py + 22) : Math.max(14, py - 22);
    }
    placed.push({ x, y: py });
    const dCls = isBull ? 'bull' : (isBear ? 'bear' : 'neu');
    const symIcon = isBull ? '多' : (isBear ? '空' : '言');
    list.push({ x, y: py, q, time: toSec(qs) });
    h += '<a class="qdot ' + dCls + '" href="' + esc(q.url) + '" target="_blank" rel="noopener noreferrer" ' +
         'data-qidx="' + (list.length - 1) + '" style="left:' + x.toFixed(1) + 'px;top:' + py.toFixed(1) + 'px" ' +
         'title="' + esc(q.sgt + '：' + q.text.slice(0, 120)) + '">' + symIcon + '</a>';
  }
  curQuotesOnChart = list;
  box.innerHTML = h;
  box.querySelectorAll('.qdot').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      const item = curQuotesOnChart[+el.dataset.qidx];
      if (!item) return;
      const tip = $('tip-main');
      const dTxt = item.q.dir > 0 ? '<span class="pos">看多观点</span>' : (item.q.dir < 0 ? '<span class="neg">看空观点</span>' : '<span>盘中观点</span>');
      tip.innerHTML = '<b>💬 熬鹰 X 原话 · ' + esc(item.q.sgt) + '</b> ' + dTxt +
        '<div class="tip-qt">' + esc(item.q.text.slice(0, 220)) + (item.q.text.length > 220 ? '…' : '') + '</div>' +
        '<i>点击气泡直接打开 X 原帖 ↗</i>';
      tip.style.display = 'block';
      const tw = tip.offsetWidth || 280, th = tip.offsetHeight || 100;
      let tx = item.x + 14, ty = item.y - th / 2;
      if (tx + tw > W - 6) tx = Math.max(6, item.x - tw - 14);
      ty = Math.max(6, Math.min(H - th - 6, ty));
      tip.style.left = tx + 'px';
      tip.style.top = ty + 'px';
    });
    el.addEventListener('mouseleave', () => { $('tip-main').style.display = 'none'; });
  });
}

/* ---------- 图上裸K关键位标注层 ---------- */
function renderAiLayer() {
  const box = $('ai-main');
  if (!box || !chart || !candleSeries) return;
  const hasVol = !!(KCACHE[curKey] && KCACHE[curKey].has_volume);
  const volChrome = (indOn.vol && hasVol) ? '<div class="ai-vol-sep"></div>' : '';
  const rev = (focusT && focusT.key === curKey && AI && AI.reviews) ? AI.reviews[String(focusT.id)] : null;
  if (!rev || !showAiOverlay) {
    box.innerHTML = volChrome;
    return;
  }
  const W = box.clientWidth, H = box.clientHeight;
  if (W <= 0 || H <= 0) { box.innerHTML = ''; return; }

  let h = volChrome;
  const maxY = (indOn.vol && hasVol) ? H * 0.77 : H * 0.94;
  const placedC = [];
  const leftTagYs = [];
  const mkBox = $('mk-main');
  if (mkBox) {
    mkBox.querySelectorAll('.mk').forEach((m) => {
      const mx = parseFloat(m.style.left), my = parseFloat(m.style.top);
      if (isFinite(mx) && isFinite(my)) {
        placedC.push({ x: mx, y: my, w: m.classList.contains('wide') ? 104 : 34, h: 24 });
      }
    });
  }

  const qtBox = $('qt-main');
  if (qtBox) {
    qtBox.querySelectorAll('.qdot').forEach((q) => {
      const qx = parseFloat(q.style.left), qy = parseFloat(q.style.top);
      if (isFinite(qx) && isFinite(qy)) placedC.push({ x: qx, y: qy, w: 26, h: 26 });
    });
  }

  for (const z of (rev.zones || [])) {
    let y1 = null, y2 = null;
    try { y1 = candleSeries.priceToCoordinate(z.hi); y2 = candleSeries.priceToCoordinate(z.lo); } catch (e) {}
    if (y1 == null || y2 == null || !isFinite(y1) || !isFinite(y2)) continue;
    let top = Math.min(y1, y2), bot = Math.max(y1, y2);
    if (bot < 0 || top > maxY) continue;
    if (bot - top < 16) { const mid = (top + bot) / 2; top = mid - 8; bot = mid + 8; }
    top = Math.max(2, top); bot = Math.min(maxY, bot);
    const zH = Math.max(14, bot - top), zMid = top + zH / 2;
    leftTagYs.push(zMid);
    const zw = Math.min(285, z.label.length * 9.2 + 26);
    placedC.push({ x: 8 + zw / 2, y: zMid, w: zw, h: 24 });
    h += '<div class="ai-zone ' + z.type + '" style="top:' + top.toFixed(1) + 'px;height:' +
         zH.toFixed(1) + 'px"><span class="ai-ztag">' + esc(z.label) + '</span></div>';
  }
  const soloPlay = !!(focusT && view === 'play');
  const curMs = timeline[idx];
  // Hide SL defense line before entry during no-spoiler solo replay!
  const hideSlPre = soloPlay && !soloUnlock && curMs < snap(focusT.open_ts);
  if (!hideSlPre) {
    for (const ln of (rev.lines || [])) {
      let y = null;
      try { y = candleSeries.priceToCoordinate(ln.px); } catch (e) {}
      if (y == null || !isFinite(y) || y < 8 || y > maxY) continue;
      let tagCenter = y - 2;
      let hitLeft = false;
      for (const zy of leftTagYs) {
        if (Math.abs(tagCenter - zy) < 22) {
          const tryY = y <= zy ? zy - 23 : zy + 23;
          if (tryY >= 12 && tryY <= maxY - 12 && !leftTagYs.some((o) => Math.abs(tryY - o) < 18)) {
            tagCenter = tryY;
          } else {
            hitLeft = true;
          }
        }
      }
      const tagTopRel = (tagCenter - 9) - y;
      const slw = Math.min(250, ln.label.length * 9.2 + 24);
      const slStyle = hitLeft
        ? 'top:' + tagTopRel.toFixed(1) + 'px;left:auto;right:8px'
        : 'top:' + tagTopRel.toFixed(1) + 'px';
      placedC.push({ x: hitLeft ? (W - 8 - slw / 2) : (8 + slw / 2), y: tagCenter, w: slw, h: 24 });
      h += '<div class="ai-slline" style="top:' + y.toFixed(1) + 'px"><span class="ai-sltag" style="' +
           slStyle + '">' + esc(ln.label) + '</span></div>';
    }
  }

  let svgLines = '';
  for (const co of (rev.callouts || [])) {
    // Strictly hide future callouts during no-spoiler replay (exact close_ts check for exit callout!)
    if (soloPlay && !soloUnlock && (co.is_exit ? curMs < snap(focusT.close_ts) : snap(co.ts) > curMs)) continue;
    let ax = null, ay = null;
    try { ax = chart.timeScale().timeToCoordinate(toSec(snap(co.ts))); } catch (e) {}
    try { ay = candleSeries.priceToCoordinate(co.px); } catch (e) {}
    if (ax == null || ay == null || !isFinite(ax) || !isFinite(ay)) continue;
    if (ax < 10 || ax > W - 10 || ay < 6 || ay > maxY) continue;
    const bw = Math.min(250, co.txt.length * 9 + 24), bh = 24;
    let lx = Math.max(bw / 2 + 8, Math.min(W - bw / 2 - 8, ax + (co.dx || 0)));
    let ly = Math.max(16, Math.min(maxY - bh / 2 - 4, ay + (co.dy || (co.pos === 'above' ? -36 : 36))));
    const collides = (tx, ty) => placedC.some((p) =>
      Math.abs(p.x - tx) < (p.w + bw) * 0.48 && Math.abs(p.y - ty) < ((p.h || bh) + bh) * 0.5 + 3
    );
    if (collides(lx, ly)) {
      const dirY = co.pos === 'above' ? -1 : 1;
      for (const [cx, cy] of [[lx, ly + dirY * 26], [lx, ly - dirY * 26], [lx + 80, ly], [lx - 80, ly],
                              [lx + 90, ly + dirY * 26], [lx - 90, ly + dirY * 26], [lx, ly + dirY * 52], [lx, ly - dirY * 52]]) {
        const nx = Math.max(bw / 2 + 8, Math.min(W - bw / 2 - 8, cx));
        const ny = Math.max(16, Math.min(maxY - bh / 2 - 4, cy));
        if (!collides(nx, ny)) { lx = nx; ly = ny; break; }
      }
    }
    placedC.push({ x: lx, y: ly, w: bw, h: bh });
    const stroke = co.tone === 'down' ? '#D9383A' : (co.tone === 'up' ? '#0A8F5B' : (co.tone === 'info' ? '#2563EB' : '#D97706'));
    svgLines += '<line x1="' + ax.toFixed(1) + '" y1="' + ay.toFixed(1) + '" x2="' + lx.toFixed(1) +
                '" y2="' + ly.toFixed(1) + '" stroke="' + stroke + '" stroke-width="1.3" stroke-dasharray="3 2" opacity="0.85"/>' +
                '<circle cx="' + ax.toFixed(1) + '" cy="' + ay.toFixed(1) + '" r="3.8" fill="' + stroke + '" stroke="#fff" stroke-width="1.5"/>';
    h += '<div class="ai-callout ' + (co.tone || 'warn') + '" style="left:' + lx.toFixed(1) +
         'px;top:' + ly.toFixed(1) + 'px">' + esc(co.txt) + '</div>';
  }
  if (svgLines) h = '<svg class="ai-svg" viewBox="0 0 ' + W + ' ' + H + '">' + svgLines + '</svg>' + h;
  box.innerHTML = h;
}

function renderPosLabels() {
  const box = $('pl-main');
  if (!box || !candleSeries) return;
  if (focusT) { box.innerHTML = ''; return; }
  let h = '';
  for (const t of curActives) {
    if (t.key !== curKey) continue;
    let y = null;
    try { y = candleSeries.priceToCoordinate(t.open_px); } catch (e) {}
    if (y == null || !isFinite(y)) continue;
    const cls = t._pnl > 0 ? 'up' : t._pnl < 0 ? 'down' : 'flat';
    const word = t._pnl < 0 ? '浮亏' : '浮盈';
    h += '<div class="plabel ' + cls + '" style="top:' + y.toFixed(1) + 'px">' +
      '#' + t.id + ' ' + (t.side === 'short' ? '空' : '多') + ' ' + t.lev +
      ' <span class="k">成本</span> ' + fmtPx(t.open_px) +
      ' <span class="k">' + word + '</span> <span class="pnl ' + cls + '">' + fmtSig(t._pnl) +
      ' (' + fmtPct(t._roi) + ')</span></div>';
  }
  box.innerHTML = h;
}

function renderNowLine() {
  const box = $('nw-main');
  if (!box || !chart) return;
  let el = box.querySelector('.nowline');
  if (view !== 'all' || (focusT && !playing)) { if (el) el.remove(); return; }
  let x = null;
  try { x = chart.timeScale().timeToCoordinate(toSec(timeline[idx])); } catch (e) {}
  if (x == null || !isFinite(x)) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.className = 'nowline'; box.appendChild(el); }
  el.style.left = x.toFixed(1) + 'px';
}

function renderAllOverlays() {
  renderPosLabels();
  renderNowLine();
  renderMarkers();
  renderQuoteDots();
  renderAiLayer();
  updateModeHint();
}

/* ---------- SVG 阶段权益曲线 ---------- */
function drawEquity() {
  const box = $('chart-eq');
  const W = box.clientWidth, H = box.clientHeight;
  if (!W || !H || !eqSeries) return;
  const n = eqSeries.n;
  const m = Math.min(idx + 1, n);
  const pad = { l: 8, r: 78, t: 24, b: 18 };
  const x0 = pad.l, x1 = W - pad.r, y0 = pad.t, y1 = H - pad.b;
  if (m < 2) {
    box.innerHTML = '<div class="eq-empty">播放或拖动时间轴查看阶段累计收益曲线</div>';
    return;
  }
  const vmax = eqRange.max, vmin = eqRange.min;
  const X = (i) => x0 + (n <= 1 ? 0 : i / (n - 1)) * (x1 - x0);
  const Y = (v) => y1 - (v - vmin) / ((vmax - vmin) || 1) * (y1 - y0);
  const zeroY = Y(0);
  const f1 = (v) => v.toFixed(1);

  const stepI = Math.max(1, Math.ceil(m / 240));
  const ids = [];
  for (let i = 0; i < m; i += stepI) ids.push(i);
  if (ids[ids.length - 1] !== m - 1) ids.push(m - 1);

  let upD = '', dnD = '';
  for (let k = 0; k < ids.length - 1; k++) {
    const a = ids[k], b = ids[k + 1];
    const quad = 'M' + f1(X(a)) + ' ' + f1(Y(eqSeries.lock[a])) +
                 'L' + f1(X(b)) + ' ' + f1(Y(eqSeries.lock[b])) +
                 'L' + f1(X(b)) + ' ' + f1(Y(eqSeries.eq[b])) +
                 'L' + f1(X(a)) + ' ' + f1(Y(eqSeries.eq[a])) + 'Z';
    if (eqSeries.up[a] >= 0) upD += quad; else dnD += quad;
  }

  let lockD = 'M' + f1(X(0)) + ' ' + f1(Y(eqSeries.lock[0]));
  let prev = eqSeries.lock[0];
  for (const c of eqSeries.closes) {
    if (c.i > idx) break;
    lockD += 'L' + f1(X(c.i)) + ' ' + f1(Y(prev)) + 'L' + f1(X(c.i)) + ' ' + f1(Y(c.v));
    prev = c.v;
  }
  lockD += 'L' + f1(X(m - 1)) + ' ' + f1(Y(prev));
  const lockArea = 'M' + f1(X(0)) + ' ' + f1(zeroY) + 'L' + lockD.slice(1) + 'L' + f1(X(m - 1)) + ' ' + f1(zeroY) + 'Z';

  let eqD = '';
  for (let k = 0; k < ids.length; k++) eqD += (k ? 'L' : 'M') + f1(X(ids[k])) + ' ' + f1(Y(eqSeries.eq[ids[k]]));

  const st = eqStats(m);
  let svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
  const ly = 11;
  svg += '<line x1="' + x0 + '" y1="' + ly + '" x2="' + (x0 + 14) + '" y2="' + ly + '" stroke="#1F1B10" stroke-width="2"/>' +
         '<text x="' + (x0 + 18) + '" y="' + (ly + 3.5) + '" font-size="10" fill="#5C5234">动态盈亏</text>' +
         '<line x1="' + (x0 + 70) + '" y1="' + ly + '" x2="' + (x0 + 84) + '" y2="' + ly + '" stroke="#E8A200" stroke-width="1.6" stroke-dasharray="4 3"/>' +
         '<text x="' + (x0 + 88) + '" y="' + (ly + 3.5) + '" font-size="10" fill="#5C5234">累计已实现</text>' +
         '<rect x="' + (x0 + 148) + '" y="' + (ly - 4) + '" width="8" height="8" fill="rgba(10,143,91,.5)"/>' +
         '<rect x="' + (x0 + 158) + '" y="' + (ly - 4) + '" width="8" height="8" fill="rgba(217,56,58,.5)"/>' +
         '<text x="' + (x0 + 170) + '" y="' + (ly + 3.5) + '" font-size="10" fill="#5C5234">浮动盈亏</text>';

  const ticks = vmin < -5000 ? [vmax, 0, vmin] : [vmax, vmax / 2, 0];
  for (const tv of ticks) {
    const isZero = tv === 0 && vmin < -5000;
    svg += '<line x1="' + x0 + '" y1="' + f1(Y(tv)) + '" x2="' + x1 + '" y2="' + f1(Y(tv)) +
           '" stroke="' + (isZero ? '#D6C68C' : '#F3EBC8') + '" stroke-width="' + (isZero ? '1.2' : '1') +
           '"' + (isZero ? ' stroke-dasharray="3 3"' : '') + '/>' +
           '<text x="' + (x1 + 6) + '" y="' + f1(Y(tv) + 3.5) + '" font-size="10" fill="#5C5234">' + fmtShortUSD(tv) + '</text>';
  }
  svg += '<path d="' + lockArea + '" fill="rgba(255,216,77,.34)"/>';
  if (upD) svg += '<path d="' + upD + '" fill="rgba(10,143,91,.30)"/>';
  if (dnD) svg += '<path d="' + dnD + '" fill="rgba(217,56,58,.30)"/>';
  svg += '<path d="' + lockD + '" fill="none" stroke="#E8A200" stroke-width="1.6" stroke-dasharray="4 3"/>';
  svg += '<path d="' + eqD + '" fill="none" stroke="#1F1B10" stroke-width="2"/>';

  if (st.peak > 0 && st.peakAt < m) {
    const px = X(st.peakAt), py = Y(st.peak);
    const pkLx = px > x1 - 110 ? Math.max(x0 + 4, px - 98) : Math.min(px + 6, x1 - 92);
    const pkLy = Math.max(py - 9, y0 + 10);
    svg += '<circle cx="' + f1(px) + '" cy="' + f1(py) + '" r="3.5" fill="#E8A200" stroke="#fff" stroke-width="1.5"/>' +
           '<text x="' + f1(pkLx) + '" y="' + f1(pkLy) +
           '" font-size="10" font-weight="700" fill="#8A6A00">峰值 ' + fmtShortUSD(st.peak) + '</text>';
  }
  if (st.mdd < -5000 && st.ddAt < m) {
    const dx = X(st.ddAt), dy = Y(eqSeries.lock[st.ddAt]);
    svg += '<circle cx="' + f1(dx) + '" cy="' + f1(dy) + '" r="3" fill="#D9383A" stroke="#fff" stroke-width="1.2"/>' +
           '<text x="' + f1(Math.min(dx + 6, x1 - 90)) + '" y="' + f1(Math.min(dy + 13, y1 - 2)) +
           '" font-size="10" font-weight="700" fill="#B62B2D">回撤 ' + fmtShortUSD(st.mdd) + '</text>';
  }
  const cx = X(idx), cy = Y(eqSeries.eq[idx]);
  svg += '<line x1="' + f1(cx) + '" y1="' + y0 + '" x2="' + f1(cx) + '" y2="' + y1 + '" stroke="#1F1B10" stroke-width="1" stroke-dasharray="3 3"/>' +
         '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="4.2" fill="#1F1B10" stroke="#fff" stroke-width="1.5"/>' +
         '<text x="' + x0 + '" y="' + (H - 4) + '" font-size="9.5" fill="#9A8F6E">' + fmtMD(timeline[0]) + '</text>' +
         '<text x="' + (x1 - 70) + '" y="' + (H - 4) + '" font-size="9.5" fill="#9A8F6E">' + fmtMD(timeline[n - 1]) + '</text></svg>';
  box.innerHTML = svg;
}

/* ---------- 主渲染 ---------- */
function render() {
  if (!timeline.length) return;
  const curMs = timeline[idx];
  setChartData(curMs);
  clearPriceLines();
  buildMarkers(curMs);

  let realized = 0, closedCount = 0, winCount = 0;
  const actives = [];
  for (const t of T.trades) {
    const oc = snap(t.open_ts), cc = snap(t.close_ts);
    const opened = oc <= curMs, closed = cc <= curMs;
    if (closed) {
      realized += t.pnl;
      closedCount++;
      if (t.pnl > 0) winCount++;
    } else if (opened) {
      actives.push(t);
    }
  }

  let upnl = 0;
  for (const t of actives) {
    const c = KCACHE[t.key] ? candleAt(t.key, curMs) : null;
    const mark = c ? c[4] : t.open_px;
    const qtyEst = t.open_px > 0 ? t.notional / t.open_px : 0;
    const pnl = c ? (t.side === 'short' ? (t.open_px - mark) : (mark - t.open_px)) * qtyEst : 0;
    const roi = t.margin > 0 ? (pnl / t.margin * 100) : 0;
    t._mark = mark; t._pnl = pnl; t._roi = roi;
    if (c) upnl += pnl;
    if (!focusT && t.key === curKey) {
      priceLines.push(candleSeries.createPriceLine({
        price: t.open_px, color: t.side === 'short' ? '#D9383A' : '#0A8F5B',
        lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '',
      }));
    }
  }
  if (focusT && focusT.key === curKey) {
    const rev = view === 'play';
    const oc = snap(focusT.open_ts), cc = snap(focusT.close_ts);
    if (!rev || oc <= curMs) {
      priceLines.push(candleSeries.createPriceLine({
        price: focusT.open_px, color: focusT.side === 'short' ? '#D9383A' : '#0A8F5B',
        lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '开仓',
      }));
    }
    if (!rev || cc <= curMs) {
      priceLines.push(candleSeries.createPriceLine({
        price: focusT.close_px, color: focusT.pnl >= 0 ? '#0A8F5B' : '#D9383A',
        lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '平仓',
      }));
    }
  }

  curActives = actives;
  renderAllOverlays();
  updateSoloBarState(curMs);
  drawEquity();

  const dynEq = realized + upnl;
  const eqEl = $('p-equity');
  eqEl.textContent = fmtSig(dynEq);
  eqEl.className = dynEq >= 0 ? 'up' : 'down';

  const st = eqStats(Math.min(idx + 1, eqSeries ? eqSeries.n : 0));
  $('acct-sub').innerHTML = st.peak > 0
    ? '已实现峰值 ' + fmtUSD(st.peak) + ' · 最大回撤 <span class="dn">' + fmtUSD(st.mdd) + '</span>'
    : '已实现峰值 — · 最大回撤 —';

  const rEl = $('p-realized');
  rEl.textContent = fmtSig(realized);
  rEl.className = realized >= 0 ? 'up' : 'down';
  const uEl = $('p-upnl');
  uEl.textContent = fmtSig(upnl);
  uEl.className = upnl > 0 ? 'up' : upnl < 0 ? 'down' : '';
  $('p-count').textContent = closedCount + ' / ' + T.trades.length;
  $('p-wr').textContent = closedCount ? (winCount / closedCount * 100).toFixed(1) + '%' : '—';
  const postsNow = (T.posts || []).filter((p) => p.ts <= curMs + BARS[bar]).length;
  $('p-posts').textContent = postsNow + ' / ' + (T.posts || []).length;
  $('p-time').textContent = fmtT(curMs);
  $('clock').textContent = fmtT(curMs);
  $('p-prog').style.width = (timeline.length > 1 ? (idx / (timeline.length - 1) * 100) : 0).toFixed(1) + '%';

  // Active positions panel (click card switches to that symbol!)
  if (actives.length) {
    $('pos-empty').style.display = 'none';
    $('pos-body').style.display = 'block';
    $('pos-count').textContent = actives.length > 1 ? actives.length + ' 个同时在场' : '1 个在场';
    $('pos-list').innerHTML = actives.map((t) => {
      const cls = t._pnl > 0 ? 'up' : t._pnl < 0 ? 'down' : '';
      return '<div class="poscard" data-tid="' + t.id + '">' +
        '<div class="pos-head">' +
          '<span class="coin">' + logoHtml(t.key) + '</span>' +
          '<span class="pos-sym">' + esc(t.sym) + ' 永续</span>' +
          '<span class="side ' + t.side + '">' + (t.side === 'short' ? '做空' : '做多') + '</span>' +
          '<span class="lev">' + esc(t.lev) + '</span>' +
          '<span class="pid">#' + t.id + '</span>' +
        '</div>' +
        '<div class="pos-grid">' +
          '<div><label>名义本金</label><b>' + fmtMagUSD(t.notional) + '</b></div>' +
          '<div><label>保证金(估)</label><b>' + fmtMagUSD(t.margin) + '</b></div>' +
          '<div><label>开仓均价</label><b class="cost">' + fmtPx(t.open_px) + '</b></div>' +
          '<div><label>' + (KCACHE[t.key] ? '标记价格' : '切换看实时') + '</label><b>' + (KCACHE[t.key] ? fmtPx(t._mark) : '点击切图') + '</b></div>' +
        '</div>' +
        '<div class="pos-pnl">' +
          '<div><label>当前估算浮盈</label><b class="big ' + cls + '">' + (KCACHE[t.key] ? fmtSig(t._pnl) : '切该品种计算') + '</b></div>' +
          '<div><label>最终已实现</label><b class="big ' + (t.pnl >= 0 ? 'up' : 'down') + '">' + fmtSig(t.pnl) + '</b></div>' +
        '</div></div>';
    }).join('');
    $('pos-list').querySelectorAll('.poscard').forEach((card) => {
      card.onclick = () => {
        const t = T.trades.find((x) => x.id === +card.dataset.tid);
        if (t) jumpToTrade(t);
      };
    });
  } else {
    $('pos-empty').style.display = 'block';
    $('pos-body').style.display = 'none';
    $('pos-list').innerHTML = '';
    $('pos-count').textContent = '0 个在场';
  }

  updateHeaderReadout(hoverMs != null ? hoverMs : curMs, hoverMs != null);
  const curA = actives.filter((t) => t.key === curKey);
  const bEl = $('main-badge');
  bEl.textContent = curA.length ? curA.map((t) => (t.side === 'short' ? '空' : '多') + '#' + t.id).join(' ') : '空仓';
  bEl.className = 'pos-badge' + (curA.length ? ' ' + curA[0].side : '');

  // 顶部 9 品种条同步亮起当前所有在场持仓品种的绿/红呼吸灯（方案 A）
  const actBySym = new Map();
  for (const t of actives) {
    if (!actBySym.has(t.key)) actBySym.set(t.key, []);
    actBySym.get(t.key).push(t);
  }
  document.querySelectorAll('#symbar .symbtn').forEach((btn) => {
    const k = btn.dataset.key;
    const list = actBySym.get(k);
    const hasLong = !!(list && list.some((x) => x.side === 'long'));
    const hasShort = !!(list && list.some((x) => x.side === 'short'));
    btn.classList.toggle('live-long', hasLong);
    btn.classList.toggle('live-short', !hasLong && hasShort);
    const symInfo = T.symbols.find((s) => s.key === k);
    const baseTip = symInfo ? (symInfo.inst + ' · ' + symInfo.count + '笔 · ' + fmtSig(symInfo.pnl)) : k;
    if (list && list.length) {
      const liveTxt = list.map((x) =>
        '#' + x.id + ' ' + (x.side === 'short' ? '空' : '多') + ' ' + x.lev +
        (KCACHE[k] ? '（浮盈 ' + fmtSig(x._pnl) + '）' : '')
      ).join(' / ');
      btn.title = baseTip + ' ｜ 当前在场：' + liveTxt + ' · 点击切图';
    } else {
      btn.title = baseTip;
    }
  });

  document.querySelectorAll('.tr').forEach((el) => {
    const id = +el.dataset.id;
    const t = T.trades.find((x) => x.id === id);
    el.classList.toggle('active', !!focusT && focusT.id === id);
    el.classList.toggle('done', t && t.close_ts <= curMs);
  });

  $('seek').value = timeline.length > 1 ? Math.round(idx / (timeline.length - 1) * 100) : 0;
  updateModeHint();
}

/* ---------- 视野与密度 ---------- */
function applyView() {
  if (!chart) return;
  const w = $('chart-main').clientWidth || 900;
  try {
    if (view === 'all') {
      if (focus) {
        chart.timeScale().applyOptions({ rightOffset: 4 });
        const extraR = focus.zoomTo >= timeline.length - 1 ? 6 : 2;
        chart.timeScale().setVisibleLogicalRange({ from: focus.zoomFrom, to: focus.zoomTo + extraR });
      } else {
        chart.timeScale().applyOptions({ rightOffset: 0 });
        chart.timeScale().fitContent();
      }
    } else {
      const winBars = focusT ? (SOLO_WIN[bar] || 72) : WINDOW[bar];
      const ro = focusT ? 10 : 8;
      chart.timeScale().applyOptions({ barSpacing: Math.max(focusT ? 4 : 2.5, w / winBars), rightOffset: ro });
      chart.timeScale().scrollToRealTime();
    }
  } catch (e) {}
  syncRsiRanges();
  syncOverlay();
  updateDensityNote();
}

function updateDensityNote() {
  const el = $('dense'), box = $('ov-main');
  if (!el || !box) return;
  const maxBars = Math.floor(box.clientWidth / MIN_BAR_PX);
  if (view !== 'all' || focusT || timeline.length <= maxBars) { el.hidden = true; return; }
  const days = (maxBars * BARS[bar] / 86400000).toFixed(1);
  const NAME = { '15m': '15分', '30m': '30分', '1H': '1小时', '4H': '4小时' };
  const ok = ['15m', '30m', '1H', '4H'].filter((b) => BARS[b] > BARS[bar]);
  el.hidden = false;
  el.textContent = '⚠ ' + bar + ' 周期较密，全景约展最近 ' + days + ' 天' +
    (ok.length ? '；看全 25 天请切 ' + ok.map((b) => NAME[b]).join(' / ') : '') + '，或点单笔聚焦。';
}

function updateModeHint() {
  if (focusT) {
    const pre = SOLO_PRE[bar] || 16;
    $('modehint').textContent = view === 'play'
      ? '单笔演练 #' + focusT.id + '：从开仓前 ' + pre + ' 根(' + bar + ')逐根看盘'
      : '单笔复盘 #' + focusT.id + ' ' + focusT.sym + '：点「▶ 演练本单」可藏住答案重新看一遍';
    return;
  }
  const symCnt = T.trades.filter((t) => t.key === curKey).length;
  $('modehint').textContent = view === 'all'
    ? curKey.replace('USDT', '') + ' 全景（' + symCnt + ' 笔 · ' + curQuotesOnChart.length + ' 条图上喊单），悬停气泡看原话'
    : '实时播放：' + (autoSwitchSym ? '🎬 自动切品种已开（开仓前 ' + (LEAD_BARS[bar] || 6) + ' 根切图，同时在场品种亮绿/红点）' : '固定看当前品种（同时在场品种亮绿/红点）');
}

/* 后台静默预热其余品种 JSON，确保自动切品种 0ms 无缝零卡顿 & 全品种实时浮盈立即可算 */
function preloadAllSymbols() {
  if (!T || !T.symbols) return;
  const mySeq = seasonSeq;
  const base = seasonBase();
  const rest = T.symbols.map((s) => s.key).filter((k) => !KCACHE[k]);
  (async () => {
    for (const k of rest) {
      if (mySeq !== seasonSeq) return;
      try {
        const r = await fetch(base + 'klines/' + k + '.json');
        if (mySeq !== seasonSeq) return;
        if (r.ok) {
          KCACHE[k] = await r.json();
          prepSymbolLWC(k);
        }
      } catch (e) {}
    }
    if (mySeq === seasonSeq && eqSeries) {
      buildEquitySeries();
      render();
    }
  })();
}

/* 播放中同步无缝切品种（不中断播放、不改当前时间游标 curMs） */
function switchSymbolDuringPlay(targetKey, cueText) {
  if (!targetKey || targetKey === curKey) return;
  if (!KCACHE[targetKey]) {
    // 若极早期尚未预热完，异步拉取后切入，不报错
    loadSymbolData(targetKey).then(() => {
      if (!focusT && autoSwitchSym) switchSymbolDuringPlay(targetKey, cueText);
    }).catch(() => {});
    return;
  }
  curKey = targetKey;
  const symInfo = T.symbols.find((s) => s.key === targetKey);
  $('coin-main').innerHTML = logoHtml(targetKey);
  $('sym-main').textContent = symInfo ? symInfo.inst : targetKey;
  $('tf-sym-btn').textContent = '仅 ' + (symInfo ? symInfo.sym : targetKey.replace('USDT', ''));
  document.querySelectorAll('.symbtn').forEach((b) => {
    const on = b.dataset.key === targetKey;
    b.classList.toggle('on', on);
    b.classList.remove('cuing');
    if (on) {
      void b.offsetWidth;
      b.classList.add('cuing');
      try { b.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) {}
    }
  });
  dataKey = '';
  seenMk.clear();
  if (trFilter === 'sym') buildTrades();
  if (cueText) {
    pushFlash('cue', cueText, 3200);
  }
}

function pushFlash(cls, text, dur) {
  const box = $('flash');
  if (!box) return;
  while (box.children.length >= 3) box.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'flash-item ' + cls;
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => el.remove(), dur || 2600);
}

/* 导播调度器：在下一笔新单开仓前 LEAD 根 K 线自动提前切换品种；当前空仓时跟进在场持仓 */
function maybeAutoSwitchSymbol(curMs) {
  if (!autoSwitchSym || focusT || !T || !T.trades) return;
  const leadMs = (LEAD_BARS[bar] || 6) * BARS[bar];
  const stepMs = BARS[bar];

  // 1. 最高优先级：寻找即将开仓（或刚刚开仓）的下一笔交易（按 open_ts 排序）
  const upcoming = T.trades
    .filter((t) => {
      const oc = snap(t.open_ts);
      return curMs >= oc - leadMs && curMs <= oc + stepMs;
    })
    .sort((a, b) => a.open_ts - b.open_ts);

  if (upcoming.length) {
    // 优先还没开仓但最临近的那一笔；若已到开仓点且刚开仓，锁定它
    const pick = upcoming.find((t) => snap(t.open_ts) >= curMs) || upcoming[0];
    const oc = snap(pick.open_ts);
    const leftBars = Math.max(0, Math.round((oc - curMs) / stepMs));
    if (pick.key !== curKey) {
      lastAutoSwitchIdx = idx;
      lastCueTradeId = pick.id;
      const cue = leftBars > 0
        ? '🎬 切至 ' + pick.sym + ' · 距 #' + pick.id + ' ' + (pick.side === 'short' ? '开空' : '开多') + ' ' + pick.lev + ' 还有 ' + leftBars + ' 根'
        : '🎬 切至 ' + pick.sym + ' · #' + pick.id + ' ' + (pick.side === 'short' ? '开空' : '开多') + ' ' + pick.lev + ' 入场';
      switchSymbolDuringPlay(pick.key, cue);
    } else if (lastCueTradeId !== pick.id && leftBars > 0) {
      lastCueTradeId = pick.id;
      pushFlash('cue', '🎬 快开仓了：' + pick.sym + ' #' + pick.id + ' ' + (pick.side === 'short' ? '开空' : '开多') + ' ' + pick.lev + '（' + leftBars + ' 根后）', 2800);
    }
    return;
  }

  // 2. 次优先级：如果当前品种此刻没有任何在场持仓，而其他品种有在场持仓，且过了 3 根冷却期，平滑切到最先平仓/最新开仓的持仓品种
  if (idx - lastAutoSwitchIdx < 3) return;
  const curHasActive = T.trades.some((t) => t.key === curKey && snap(t.open_ts) <= curMs && snap(t.close_ts) >= curMs);
  if (curHasActive) return;
  const otherActives = T.trades
    .filter((t) => t.key !== curKey && snap(t.open_ts) <= curMs && snap(t.close_ts) >= curMs)
    .sort((a, b) => a.close_ts - b.close_ts);
  if (otherActives.length) {
    const pick = otherActives[0];
    lastAutoSwitchIdx = idx;
    switchSymbolDuringPlay(pick.key, '🎬 切回在场仓位：' + pick.sym + ' #' + pick.id + '（' + (pick.side === 'short' ? '空' : '多') + ' ' + pick.lev + '）');
  }
}

/* ---------- 品种切换与单笔聚焦 ---------- */
async function selectSymbol(key, keepFocus) {
  if (!keepFocus && focusT && focusT.key !== key) clearFocus();
  curKey = key;
  const symInfo = T.symbols.find((s) => s.key === key);
  $('coin-main').innerHTML = logoHtml(key);
  $('sym-main').textContent = symInfo ? symInfo.inst : key;
  $('tf-sym-btn').textContent = '仅 ' + (symInfo ? symInfo.sym : key.replace('USDT', ''));
  document.querySelectorAll('.symbtn').forEach((b) => b.classList.toggle('on', b.dataset.key === key));

  await loadSymbolData(key);
  const prevMs = anchorMs != null ? anchorMs : (timeline[idx] || T.meta.t0_ms);
  setBar(bar);
  idx = idxOfMs(prevMs);
  anchorMs = timeline[idx];
  if (focusT) recomputeFocus();
  buildSeekMarks();
  buildPostMarks();
  if (trFilter === 'sym') buildTrades();
  render();
  applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
  if (window.innerWidth <= 1180) {
    const sb = $('solobar');
    if (sb) sb.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function recomputeFocus() {
  if (!focusT) { focus = null; range = null; return; }
  const t = focusT;
  const a = idxOfMs(snap(t.open_ts));
  const b = idxOfMs(snap(t.close_ts));
  const pad = Math.max(22, Math.round((b - a) * 0.42));
  const pre = SOLO_PRE[bar] || 16;
  const post = SOLO_POST[bar] || 10;
  focus = {
    id: t.id, openIdx: a, closeIdx: b, preBars: pre, postBars: post,
    zoomFrom: Math.max(0, a - pad), zoomTo: Math.min(timeline.length - 1, b + pad),
    playFrom: Math.max(0, a - pre), playTo: Math.min(timeline.length - 1, b + post),
  };
  range = { from: focus.playFrom, to: focus.playTo };
}

/* ---------- 单笔右侧 3-Tab 详情（裸K复盘 + 喊单/实盘截图 + 交割单） ---------- */
function renderSoloDetail(t) {
  const el = $('solodetail');
  if (!el) return;
  if (!t) { el.hidden = true; el.innerHTML = ''; return; }
  const rev = (AI && AI.reviews) ? AI.reviews[String(t.id)] : null;
  const curMs = timeline[idx] || 0;
  const oc = snap(t.open_ts), cc = snap(t.close_ts);
  const spoilerGuard = !!(focusT && view === 'play' && !soloUnlock && curMs < cc);
  const visQuotes = spoilerGuard ? (t.quotes || []).filter((q) => q.ts <= curMs + BARS[bar] - 1) : (t.quotes || []);
  const visLegs = spoilerGuard ? (t.legs || []).filter((lg) => lg.ts <= curMs + BARS[bar] - 1) : (t.legs || []);
  const visShots = spoilerGuard ? [] : (t.shots || []);
  const qCnt = visQuotes.length, sCnt = visShots.length, lCnt = visLegs.length;

  const tabsHtml = '<div class="sd-tabs">' +
    '<button class="sd-tab' + (soloTab === 'ai' ? ' on' : '') + '" data-sdtab="ai">📝 裸K复盘</button>' +
    '<button class="sd-tab' + (soloTab === 'quotes' ? ' on' : '') + '" data-sdtab="quotes">💬 喊单(' + qCnt + (sCnt ? '+' + sCnt + '图' : '') + ')</button>' +
    '<button class="sd-tab' + (soloTab === 'legs' ? ' on' : '') + '" data-sdtab="legs">📋 交割(' + lCnt + ')</button>' +
    '<button class="solo-ai-btn' + (showAiOverlay ? ' on' : '') + '" id="solo-ai-toggle" title="开关图上支撑阻力带与关键K线标注">图上线</button>' +
    '</div>';

  let bodyHtml = '';
  if (soloTab === 'ai' && spoilerGuard) {
    const phaseTxt = curMs < oc
      ? '还没走到开仓点：先藏住买卖价、结果和后面的喊单，跟着实时 K 线自己判断。'
      : '持仓演练中：先藏住平仓价和最终盈亏，走到平仓那一根自动揭晓完整复盘和截图。';
    bodyHtml = '<div class="ai-card"><div class="replay-lock">' +
      '<h4>🔒 演练中 · 答案已隐藏</h4>' +
      '<p>' + phaseTxt + '</p>' +
      '<button class="solo-x" id="btn-unlock-solo">🔓 提前看完整复盘</button>' +
      '</div></div>';
  } else if (soloTab === 'ai' && rev) {
    const barHint = (rev.best_bar && rev.best_bar !== bar)
      ? '<button class="ai-barbtn" id="ai-switch-bar" data-bar="' + rev.best_bar + '">🔎 切 ' + rev.best_bar + ' 看形态</button>'
      : '';
    const pnlCls = t.pnl >= 0 ? 'up' : 'down';
    bodyHtml = '<div class="ai-card">' +
      '<div class="ai-toprow"><span class="ai-setup">' + esc(rev.setup_tag) + '</span>' + barHint + '</div>' +
      '<div class="ai-recap">' +
        '<div class="ai-rc"><label>仓位规模</label><b>' + esc(t.sym) + ' ' + (t.side === 'short' ? '做空' : '做多') + ' ' + esc(t.lev) + ' · ' + fmtMagUSD(t.notional) + '</b></div>' +
        '<div class="ai-rc"><label>净盈亏 / 保证金回报</label><b class="' + pnlCls + '">' + fmtSig(t.pnl) + ' (' + fmtPct(t.roi_pct) + ')</b></div>' +
        '<div class="ai-rc"><label>入场均价</label><b>' + fmtMD(t.open_ts) + ' @ ' + fmtPx(t.open_px) + '</b></div>' +
        '<div class="ai-rc"><label>出场均价（持仓 ' + t.hold_h + 'h）</label><b>' + fmtMD(t.close_ts) + ' @ ' + fmtPx(t.close_px) + '</b></div>' +
      '</div>' +
      '<div class="ai-sec"><div class="ai-sec-t">开仓盘面与原话</div><ul class="ai-ul">' +
        rev.entry_points.map((x) => '<li>' + x + '</li>').join('') + '</ul></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">平仓结果与止损参考</div><ul class="ai-ul">' +
        rev.exit_sl.map((x) => '<li>' + x + '</li>').join('') + '</ul></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">当时发生了什么</div><div class="ai-macro">' + esc(rev.macro) + '</div></div>' +
      '<div class="ai-rules">' +
        rev.rules.map((r) => '<span class="ai-pill ' + (r.ok ? 'ok' : 'warn') + '">' + (r.ok ? '✅ ' : '⚠️ ') + esc(r.txt) + '</span>').join('') +
      '</div>' +
      '<div class="ai-foot">核验：' + esc(rev.confidence_note) + ' · ' + esc(AI.disclaimer || '') + '</div></div>';
  } else if (soloTab === 'quotes') {
    let qh = '<div class="ai-card">';
    if (qCnt) {
      qh += '<div class="ai-sec-t" style="margin-bottom:5px">关联 X 逐字原话（' + qCnt + ' 条 · 绝不改写）</div>';
      for (const q of visQuotes) {
        const dCls = q.dir > 0 ? 'bull' : (q.dir < 0 ? 'bear' : 'neu');
        const dTxt = q.dir > 0 ? '看多' : (q.dir < 0 ? '看空' : '观点');
        const tierTxt = q.tier === 'direct' ? '点名该品种' : (q.rel === 'in_hold' ? '持仓期发声' : '同期发声');
        const diffH = ((q.ts - t.open_ts) / 3600000).toFixed(1);
        qh += '<div class="qt-item">' +
          '<div class="qt-h"><span class="qt-time">' + esc(q.sgt) + '</span>' +
          '<span class="qt-dir ' + dCls + '">' + dTxt + '</span>' +
          '<span class="qt-rel">' + tierTxt + ' (' + (diffH >= 0 ? '+' : '') + diffH + 'h)</span>' +
          '<a class="qt-link" href="' + esc(q.url) + '" target="_blank" rel="noopener noreferrer">看原帖 ↗</a></div>' +
          '<div class="qt-txt">' + esc(q.text) + '</div></div>';
      }
    } else {
      qh += '<div class="sd-empty">' + (spoilerGuard ? '截至当前时刻暂无已发布的关联喊单（继续推进以解锁）' : '该笔持仓窗口前后无匹配 X 喊单原话') + '</div>';
    }
    if (sCnt) {
      qh += '<div class="ai-sec-t" style="margin-top:8px">同期熬鹰实盘截图证据（点击放大）</div><div class="shot-thumbs">';
      for (const sh of visShots) {
        qh += '<div class="shot-th" data-shot="' + esc(sh.file) + '" data-stitle="' + esc(sh.title) + '">' +
              '<img src="assets/shots/' + encodeURIComponent(sh.file) + '" alt="' + esc(sh.title) + '">' +
              '<span>' + esc(sh.title) + '</span></div>';
      }
      qh += '</div>';
    }
    qh += '</div>';
    bodyHtml = qh;
  } else {
    const gridHtml = spoilerGuard
      ? '<div class="sd-grid"><div class="sd-kv"><label>演练状态</label><b>演练中</b></div>' +
        '<div class="sd-kv"><label>杠杆</label><b>' + esc(t.lev) + '</b></div>' +
        '<div class="sd-kv"><label>已揭示逐腿</label><b>' + lCnt + ' 条</b></div></div>'
      : '<div class="sd-grid">' +
        '<div class="sd-kv"><label>名义本金</label><b>' + fmtUSD(t.notional) + '</b></div>' +
        '<div class="sd-kv"><label>保证金(估)</label><b>' + fmtUSD(t.margin) + '</b></div>' +
        '<div class="sd-kv"><label>持仓时长</label><b>' + t.hold_h + 'h</b></div>' +
        '<div class="sd-kv"><label>MFE 最大浮盈</label><b class="up">+' + t.mfe_pct.toFixed(2) + '%</b></div>' +
        '<div class="sd-kv"><label>MAE 最大浮亏</label><b class="down">' + t.mae_pct.toFixed(2) + '%</b></div>' +
        '<div class="sd-kv"><label>价格变动</label><b class="' + (t.move_pct >= 0 ? 'up' : 'down') + '">' + fmtPct(t.move_pct) + '</b></div>' +
        '</div>';
    let legsHtml = '<div class="sd-legs-wrap"><div class="sd-legs-h"><span>币安带单号逐腿（TG @shipan_jiankong）</span><span>时间 / 动作 / 变动量 / 标记价</span></div>';
    if (lCnt) {
      for (const lg of visLegs) {
        const isOpen = (lg.event === 'open' || lg.event === 'add');
        const b = t.side === 'short' ? !isOpen : isOpen;
        legsHtml += '<div class="sd-leg">' +
          '<span class="tm">' + esc(lg.sgt.slice(5, 16)) + '</span>' +
          '<span class="ac ' + (b ? 'b' : 's') + (isOpen ? '' : ' hollow') + '">' + esc(lg.action) + '</span>' +
          '<span class="sz">' + lg.qty.toLocaleString('en-US') + '</span>' +
          '<span class="px">@' + fmtPx(lg.px) + '</span></div>';
      }
    } else {
      legsHtml += '<div class="sd-empty">' + (spoilerGuard ? '截至当前时刻尚未触发逐腿订单' : '该笔仅留存仓位级开/平仓均价') + '</div>';
    }
    legsHtml += '</div>';
    bodyHtml = gridHtml + legsHtml;
  }

  el.hidden = false;
  el.innerHTML = tabsHtml + bodyHtml;
  el.querySelectorAll('.sd-tab').forEach((btn) => {
    btn.onclick = () => { soloTab = btn.dataset.sdtab; renderSoloDetail(t); };
  });
  const unl = $('btn-unlock-solo');
  if (unl) unl.onclick = () => { soloUnlock = true; renderSoloDetail(t); updateSoloBarState(timeline[idx]); renderAiLayer(); };
  const aiBtn = $('solo-ai-toggle');
  if (aiBtn) aiBtn.onclick = () => {
    showAiOverlay = !showAiOverlay;
    aiBtn.classList.toggle('on', showAiOverlay);
    renderAiLayer();
  };
  const sw = $('ai-switch-bar');
  if (sw) sw.onclick = () => switchBar(sw.dataset.bar);
  el.querySelectorAll('.shot-th').forEach((th) => {
    th.onclick = () => openShotModal(th.dataset.shot, th.dataset.stitle);
  });
}

function applySolo() {
  const L = document.querySelector('.left');
  const R = document.querySelector('.right');
  const barEl = $('solobar');
  const t = focusT;
  L.classList.toggle('solomode', !!t);
  R.classList.toggle('solomode', !!t);
  if (!t) {
    barEl.hidden = true;
    barEl.innerHTML = '';
  } else {
    barEl.hidden = false;
    barEl.innerHTML =
      '<div class="solo-id">' +
        '<span class="coin">' + logoHtml(t.key) + '</span>' +
        '<b>#' + t.id + '</b>' +
        '<span>' + esc(t.sym) + '</span>' +
        '<span class="side ' + t.side + '">' + (t.side === 'short' ? '空' : '多') + '</span>' +
        '<span class="lev">' + esc(t.lev) + '</span>' +
        '<span class="qty">' + fmtMagUSD(t.notional) + '</span>' +
      '</div>' +
      '<div class="solo-pts" id="solo-pts">' +
        '<span class="solo-pt"><span class="k">开</span><span class="v">' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</span></span>' +
        '<span class="solo-pt"><span class="k">平</span><span class="v">' + fmtMD(t.close_ts) + ' @' + fmtPx(t.close_px) + '</span></span>' +
      '</div>' +
      '<div class="solo-pnl ' + (t.pnl >= 0 ? 'up' : 'down') + '" id="solo-pnl">' +
        '<span class="k">净盈亏</span><b>' + fmtSig(t.pnl) + '</b><span class="p">' + fmtPct(t.roi_pct) + '</span>' +
      '</div>' +
      '<div class="solo-acts">' +
        '<button class="solo-play" id="solo-play" title="从开仓前几根 K 线开始，藏住答案重演这一单">▶ 演练本单</button>' +
        '<button class="solo-x" id="solo-full" hidden title="退出实时演练，查看本单完整 K 线">▦ 全段</button>' +
        '<button class="solo-x" id="solo-close" title="返回全景视图">✕ 全景</button>' +
      '</div>';
    $('solo-play').onclick = () => {
      if (view === 'play' && playing) { stop(); updateSoloBarState(timeline[idx]); }
      else startSoloReplay();
    };
    $('solo-full').onclick = () => exitSoloReplay();
    $('solo-close').onclick = () => { stop(); clearFocus(); buildSeekMarks(); render(); applyView(); };
    updateSoloBarState(timeline[idx]);
  }
  renderSoloDetail(t);
  fitCharts();
}

function updateSoloBarState(curMs) {
  if (!focusT || !focus) return;
  const pnlEl = $('solo-pnl'), playBtn = $('solo-play'), fullBtn = $('solo-full');
  const soloPlay = view === 'play';
  if (fullBtn) fullBtn.hidden = !soloPlay;
  if (playBtn) {
    playBtn.classList.toggle('playing', soloPlay && playing);
    if (!soloPlay) playBtn.textContent = '▶ 演练本单';
    else if (playing) playBtn.textContent = '⏸ 暂停';
    else if (idx >= focus.playTo) playBtn.textContent = '↺ 重播本单';
    else playBtn.textContent = '▶ 继续';
  }
  if (!pnlEl) return;
  const t = focusT;
  const ptsEl = $('solo-pts');
  const oc = snap(t.open_ts), cc = snap(t.close_ts);
  const guard = soloPlay && !soloUnlock;
  if (ptsEl) {
    if (!guard || curMs >= cc) {
      ptsEl.innerHTML =
        '<span class="solo-pt"><span class="k">开</span><span class="v">' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</span></span>' +
        '<span class="solo-pt"><span class="k">平</span><span class="v">' + fmtMD(t.close_ts) + ' @' + fmtPx(t.close_px) + '</span></span>';
    } else if (curMs < oc) {
      ptsEl.innerHTML =
        '<span class="solo-pt"><span class="k">开</span><span class="v">待触发</span></span>' +
        '<span class="solo-pt"><span class="k">平</span><span class="v">待触发</span></span>';
    } else {
      ptsEl.innerHTML =
        '<span class="solo-pt"><span class="k">开</span><span class="v">' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</span></span>' +
        '<span class="solo-pt"><span class="k">平</span><span class="v">持仓中…</span></span>';
    }
  }
  const phase = !soloPlay ? 'all' : (curMs < oc ? 'pre' : (curMs < cc ? 'hold' : 'done'));
  if (phase !== soloLastPhase) {
    soloLastPhase = phase;
    renderSoloDetail(t);
  }
  if (!soloPlay) {
    pnlEl.className = 'solo-pnl ' + (t.pnl >= 0 ? 'up' : 'down');
    pnlEl.innerHTML = '<span class="k">净盈亏</span><b>' + fmtSig(t.pnl) + '</b><span class="p">' + fmtPct(t.roi_pct) + '</span>';
    return;
  }
  if (curMs < oc) {
    const left = Math.max(1, focus.openIdx - idx);
    pnlEl.className = 'solo-pnl pre';
    pnlEl.innerHTML = '<span class="k">开仓铺垫</span><b class="pre">距开仓 ' + left + ' 根</b>';
  } else if (curMs < cc) {
    const c = candleAt(t.key, curMs);
    const mark = c ? c[4] : t.open_px;
    const qtyEst = t.open_px > 0 ? t.notional / t.open_px : 0;
    const upnl = (t.side === 'short' ? (t.open_px - mark) : (mark - t.open_px)) * qtyEst;
    const pct = t.margin > 0 ? (upnl / t.margin * 100) : 0;
    const cls = upnl >= 0 ? 'up' : 'down';
    pnlEl.className = 'solo-pnl ' + cls;
    pnlEl.innerHTML = '<span class="k">实时浮盈</span><b>' + fmtSig(upnl) + '</b><span class="p">' + fmtPct(pct) + '</span>';
  } else {
    pnlEl.className = 'solo-pnl ' + (t.pnl >= 0 ? 'up' : 'down');
    pnlEl.innerHTML = '<span class="k">已落袋</span><b>' + fmtSig(t.pnl) + '</b><span class="p">' + fmtPct(t.roi_pct) + '</span>';
  }
}

function startSoloReplay() {
  if (!focusT || !focus) return;
  const fresh = view !== 'play' || idx < focus.playFrom || idx >= focus.playTo;
  if (view !== 'play') {
    view = 'play';
    document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'play'));
  }
  if (fresh) {
    soloUnlock = false;
    soloLastPhase = '';
    idx = focus.playFrom;
    anchorMs = timeline[idx];
    dataKey = '';
    seenMk.clear();
    fired.clear();
  }
  renderSoloDetail(focusT);
  render(); applyView(); play(); updateSoloBarState(timeline[idx]);
}

function exitSoloReplay() {
  if (!focusT || !focus) return;
  stop();
  soloUnlock = false;
  soloLastPhase = '';
  view = 'all';
  document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all'));
  idx = focus.openIdx;
  anchorMs = timeline[idx];
  dataKey = ''; seenMk.clear(); fired.clear();
  renderSoloDetail(focusT);
  render(); applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
}

function updateFocusChip() {
  const el = $('focus');
  $('btn-fit').classList.toggle('on', !!focusT);
  if (!focusT) { el.hidden = true; applySolo(); return; }
  el.hidden = false;
  $('focus-txt').textContent = '回溯 #' + focusT.id + ' ' + focusT.sym + ' ' + (focusT.side === 'short' ? '空' : '多') + ' ' + focusT.lev;
  applySolo();
}

function clearFocus() {
  focusT = null;
  recomputeFocus();
  updateFocusChip();
}

async function jumpToTrade(t) {
  stop();
  if ($('flash')) $('flash').innerHTML = '';
  if (view !== 'all') {
    view = 'all';
    document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all'));
    dataKey = ''; seenMk.clear();
  }
  focusT = t;
  if (t.key !== curKey) {
    await selectSymbol(t.key, true);
  }
  // Auto-switch to recommended best_bar only if user was on coarse 4H for a short trade
  const rev = (AI && AI.reviews) ? AI.reviews[String(t.id)] : null;
  if (rev && rev.best_bar && t.hold_h <= 4 && bar === '4H') {
    switchBar(rev.best_bar);
    return;
  }
  recomputeFocus();
  idx = focus.openIdx;
  anchorMs = timeline[idx];
  updateFocusChip();
  buildSeekMarks();
  render();
  applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
  if (window.innerWidth <= 1180) {
    const sb = $('solobar');
    if (sb) sb.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function switchBar(targetBar) {
  if (!BARS[targetBar] || bar === targetBar) return;
  const curMs = timeline[idx];
  stop();
  document.querySelectorAll('.barbtn').forEach((x) => x.classList.toggle('on', x.dataset.bar === targetBar));
  setBar(targetBar);
  idx = idxOfMs(anchorMs != null ? anchorMs : curMs);
  anchorMs = anchorMs != null ? anchorMs : curMs;
  recomputeFocus();
  if (focusT && focus && view === 'play') {
    idx = Math.max(focus.playFrom, Math.min(focus.playTo, idx));
    anchorMs = timeline[idx];
  }
  buildSeekMarks();
  $('bar-label').textContent = targetBar;
  render();
  applyView();
  if (focusT) renderSoloDetail(focusT);
  requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
}

function toggleInd(name) {
  indOn[name] = !indOn[name];
  document.querySelectorAll('.indbtn').forEach((b) => {
    if (b.dataset.ind === name) b.classList.toggle('on', indOn[name]);
  });
  if (name === 'rsi') {
    $('rsi-wrap-main').hidden = !indOn.rsi;
    fitCharts();
  }
  dataKey = '';
  render();
  applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); syncRsiRanges(); renderAllOverlays(); });
}

/* ---------- 播放引擎 ---------- */
function fireSoundsAt(ms) {
  for (const t of T.trades) {
    if (focusT && t.id !== focusT.id) continue;
    const ok = 'o' + t.id, ck = 'c' + t.id;
    if (snap(t.open_ts) === ms && !fired.has(ok)) {
      fired.add(ok);
      const b = orderSide(t, false) === 'B';
      b ? SFX.buy() : SFX.sell();
      flashBadge(t, false);
    }
    if (snap(t.close_ts) === ms && !fired.has(ck)) {
      fired.add(ck);
      t.pnl >= 0 ? SFX.win() : SFX.lose();
      flashBadge(t, true);
    }
  }
}

function flashBadge(t, isClose) {
  const b = orderSide(t, isClose) === 'B';
  if (isClose) {
    pushFlash(t.pnl >= 0 ? 'w' : 'l', '#' + t.id + ' ' + t.sym + ' 平仓 ' + fmtSig(t.pnl), 2200);
  } else {
    pushFlash(b ? 'b' : 's', '#' + t.id + ' ' + t.sym + ' ' + (t.side === 'short' ? '开空' : '开多') + ' ' + t.lev + ' @' + fmtPx(t.open_px), 2200);
  }
}

function step() {
  const lim = range ? range.to : timeline.length - 1;
  if (idx >= lim) { stop(); if (focusT) updateSoloBarState(timeline[idx]); return; }
  idx++;
  anchorMs = timeline[idx];
  maybeAutoSwitchSymbol(timeline[idx]);
  fireSoundsAt(timeline[idx]);
  render();
  if (view === 'play') applyView();
}

function smartGlobalStartIdx() {
  if (!T || !T.trades || !T.trades.length || !timeline.length) return 0;
  const firstOpen = Math.min(...T.trades.map((t) => t.open_ts));
  const lead = (LEAD_BARS[bar] || 6) + 2;
  return Math.max(0, idxOfMs(snap(firstOpen)) - lead);
}

function play() {
  if (playing) return;
  const lim = range ? range.to : timeline.length - 1;
  const startAt = range ? range.from : smartGlobalStartIdx();
  if (idx >= lim) {
    idx = startAt;
    anchorMs = timeline[idx];
    fired.clear();
    seenMk.clear();
    lastCueTradeId = null;
    lastAutoSwitchIdx = -999;
    dataKey = '';
    maybeAutoSwitchSymbol(timeline[idx]);
    render();
    if (view === 'play') applyView();
  }
  playing = true;
  $('btn-play').textContent = '⏸ 暂停';
  $('live-dot').classList.add('on');
  const ms = Math.max(45, Math.round(920 / speed));
  timer = setInterval(step, ms);
}

function stop() {
  playing = false;
  if (timer) { clearInterval(timer); timer = null; }
  $('btn-play').textContent = '▶ 播放';
  $('live-dot').classList.remove('on');
  if (focusT) updateSoloBarState(timeline[idx]);
}

/* ---------- 列表、品种条、刻度、喊单情绪轴、悬停详情 ---------- */
function buildSymbar() {
  $('symbar').innerHTML = T.symbols.map((s) => {
    const pcls = s.pnl >= 0 ? 'up' : 'down';
    return '<button class="symbtn' + (s.key === curKey ? ' on' : '') + '" data-key="' + esc(s.key) + '" title="' + esc(s.inst) + ' · ' + s.count + '笔 · ' + fmtSig(s.pnl) + '">' +
      '<span class="coin sym-coin">' + logoHtml(s.key) + '</span>' +
      '<span class="sname">' + esc(s.sym) + '</span>' +
      '<span class="spnl ' + pcls + '">' + fmtShortUSD(s.pnl) + '</span></button>';
  }).join('');
  $('symbar').querySelectorAll('.symbtn').forEach((b) => {
    b.onclick = () => selectSymbol(b.dataset.key, false);
  });
}

function buildTrades() {
  const list = T.trades.filter((t) => {
    if (trFilter === 'sym') return t.key === curKey;
    if (trFilter === 'quoted') return (t.quotes || []).length > 0;
    return true;
  });
  $('trades').innerHTML = list.map((t) => {
    const w = t.pnl >= 0;
    const qCnt = (t.quotes || []).length;
    const lCnt = (t.legs || []).length;
    const tBadge = qCnt
      ? '<span class="tbadge ' + (t.tier === 'direct' ? 'direct' : (t.tier === 'hold' ? 'hold' : 'near')) + '">💬' + qCnt + '</span>'
      : '';
    const lBadge = lCnt >= 2 ? '<span class="tbadge leg">腿' + lCnt + '</span>' : '';
    return '<div class="tr ' + (w ? 'win' : 'lose') + (focusT && focusT.id === t.id ? ' active' : '') + '" data-id="' + t.id + '">' +
      '<div class="n">' + t.id + '</div>' +
      '<div class="m"><div class="l1">' +
        '<span>' + esc(t.sym) + ' ' + (t.side === 'short' ? '空' : '多') + ' ' + esc(t.lev) + '</span>' +
        tBadge + lBadge +
      '</div><span class="l2">' + fmtMD(t.open_ts) + ' → ' + fmtMD(t.close_ts) + ' · ' + t.hold_h + 'h</span></div>' +
      '<div class="v"><b>' + fmtSig(t.pnl) + '</b><small>' + fmtPct(t.roi_pct) + '</small></div></div>';
  }).join('');
  $('trades').querySelectorAll('.tr').forEach((el) => {
    el.onclick = () => {
      const t = T.trades.find((x) => x.id === +el.dataset.id);
      if (t) jumpToTrade(t);
    };
  });
}

function buildSeekMarks() {
  const box = $('seek-marks');
  if (!box || timeline.length < 2) return;
  const n = timeline.length - 1;
  box.innerHTML = T.trades.map((t) => {
    const p = (idxOfMs(snap(t.close_ts)) / n * 100).toFixed(2);
    const on = focusT && focusT.id === t.id ? ' on' : '';
    return '<i class="' + (t.pnl >= 0 ? 'win' : 'lose') + on + '" style="left:' + p + '%" ' +
           'data-id="' + t.id + '" title="#' + t.id + ' ' + esc(t.sym) + ' ' + fmtSig(t.pnl) + '"></i>';
  }).join('');
  box.querySelectorAll('i').forEach((el) => {
    el.onclick = () => {
      const t = T.trades.find((x) => x.id === +el.dataset.id);
      if (t) jumpToTrade(t);
    };
  });
}

function buildPostMarks() {
  const box = $('post-marks');
  if (!box || timeline.length < 2) return;
  const t0 = timeline[0], span = Math.max(1, timeline[timeline.length - 1] - t0);
  box.innerHTML = (T.posts || []).map((p, i) => {
    const pct = Math.max(0, Math.min(100, (p.ts - t0) / span * 100)).toFixed(2);
    const dCls = p.dir > 0 ? 'bull' : (p.dir < 0 ? 'bear' : 'neu');
    return '<span class="ps-dot ' + dCls + '" data-pidx="' + i + '" style="left:' + pct + '%" ' +
           'title="' + esc(p.sgt + ' [' + p.stance + '] ' + p.text.slice(0, 100)) + '"></span>';
  }).join('');
  box.querySelectorAll('.ps-dot').forEach((dot) => {
    dot.onclick = async () => {
      const p = T.posts[+dot.dataset.pidx];
      if (!p) return;
      stop();
      // If post links to a specific trade or symbol in P2, jump there!
      const lt = p.linked_pid ? T.trades.find((x) => x.pid === p.linked_pid) : null;
      if (lt) {
        soloTab = 'quotes';
        await jumpToTrade(lt);
        return;
      }
      const hitSym = T.symbols.find((s) => p.symbols.includes(s.key) || p.symbols.includes(s.sym));
      if (hitSym && hitSym.key !== curKey) await selectSymbol(hitSym.key, false);
      idx = idxOfMs(snap(p.ts));
      anchorMs = timeline[idx];
      render();
      flashQuote(p);
    };
  });
}

function flashQuote(p) {
  const box = $('flash');
  const el = document.createElement('div');
  el.className = 'flash-item w';
  el.textContent = '💬 ' + p.sgt.slice(5) + '：' + p.text.replace(/\n/g, ' ').slice(0, 48) + '…';
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

/* ---------- K 线悬停浮窗（买卖点 + 逐腿 + 喊单详情） ---------- */
function bindTips() {
  const tip = $('tip-main');
  chart.subscribeCrosshairMove((param) => {
    if (!param || !param.point || param.time === undefined) {
      hoverMs = null;
      tip.style.display = 'none';
      updateHeaderReadout(timeline[idx], false);
      return;
    }
    const ms = fromSec(param.time);
    hoverMs = ms;
    updateHeaderReadout(ms, true);

    const hits = curMarkers.filter((m) => {
      let mx = null;
      try { mx = chart.timeScale().timeToCoordinate(m.time); } catch (e) {}
      return mx != null && Math.abs(mx - param.point.x) <= NEAR_PX;
    });
    if (!hits.length) { tip.style.display = 'none'; return; }

    const blocks = hits.slice(0, 4).map((m) => {
      const t = m.t;
      if (m.leg && m.lg) {
        return '<b>#' + t.id + ' 逐腿·' + esc(m.lg.action) + '</b> ' + esc(t.sym) + '<br>' +
               '时间：' + esc(m.lg.sgt) + '<br>仓位量：' + m.lg.qty.toLocaleString() + ' @ ' + fmtPx(m.lg.px);
      }
      const pCls = t.pnl >= 0 ? 'pos' : 'neg';
      const q0 = (t.quotes && t.quotes[0]) ? '<div class="tip-qt">💬 ' + esc(q0Short(t.quotes[0])) + '</div>' : '';
      return '<b>#' + t.id + ' ' + esc(t.sym) + ' ' + (t.side === 'short' ? '做空' : '做多') + ' ' + esc(t.lev) +
             '（' + (m.isClose ? '平仓' : '开仓') + '）</b><br>' +
             '开：' + fmtMD(t.open_ts) + ' @ ' + fmtPx(t.open_px) + '<br>' +
             '平：' + fmtMD(t.close_ts) + ' @ ' + fmtPx(t.close_px) + '<br>' +
             '盈亏：<span class="' + pCls + '">' + fmtSig(t.pnl) + ' (' + fmtPct(t.roi_pct) + ')</span> · MFE +' + t.mfe_pct + '%' + q0;
    });
    tip.innerHTML = blocks.join('<hr>');
    tip.style.display = 'block';
    const W = $('chart-main').clientWidth, H = $('chart-main').clientHeight;
    const tw = tip.offsetWidth || 260, th = tip.offsetHeight || 110;
    let tx = param.point.x + 14, ty = param.point.y - th / 2;
    if (tx + tw > W - 8) tx = Math.max(8, param.point.x - tw - 14);
    ty = Math.max(8, Math.min(H - th - 8, ty));
    tip.style.left = tx + 'px';
    tip.style.top = ty + 'px';
  });
}
function q0Short(q) {
  const s = q.text.replace(/\n/g, ' ').trim();
  return q.sgt.slice(5) + '：' + (s.length > 90 ? s.slice(0, 90) + '…' : s);
}

/* ---------- 实盘截图证据灯箱 ---------- */
function openShotModal(singleFile, singleTitle) {
  const modal = $('shot-modal'), body = $('modal-body'), title = $('modal-title');
  modal.hidden = false;
  if (singleFile) {
    title.textContent = '📷 ' + (singleTitle || singleFile);
    body.className = 'modal-body single';
    body.innerHTML = '<img src="assets/shots/' + encodeURIComponent(singleFile) + '" alt="' + esc(singleTitle) + '">' +
      '<div style="margin-top:8px"><button class="solo-x" id="shot-back-all">← 查看全部 10 张截图</button></div>';
    $('shot-back-all').onclick = () => openShotModal(null, null);
  } else {
    title.textContent = '📷 P2 窗口熬鹰本人实盘截图证据（' + (T.shots || []).length + ' 张）';
    body.className = 'modal-body';
    body.innerHTML = (T.shots || []).map((sh) =>
      '<div class="shot-card" data-f="' + esc(sh.file) + '" data-t="' + esc(sh.title) + '">' +
        '<img src="assets/shots/' + encodeURIComponent(sh.file) + '" alt="' + esc(sh.title) + '" loading="lazy">' +
        '<div class="sc-t">' + (sh.account_tag ? '<span class="sc-tag">' + esc(sh.account_tag) + '</span>' : '') + esc(sh.title) + '</div></div>'
    ).join('');
    body.querySelectorAll('.shot-card').forEach((c) => {
      c.onclick = () => openShotModal(c.dataset.f, c.dataset.t);
    });
  }
}

/* ---------- 绑定全部控件 ---------- */
function bindControls() {
  $('btn-play').onclick = () => (playing ? stop() : play());
  $('btn-reset').onclick = () => {
    stop(); clearFocus();
    if ($('flash')) $('flash').innerHTML = '';
    view = 'all';
    document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all'));
    idx = timeline.length - 1;
    anchorMs = timeline[idx];
    dataKey = ''; seenMk.clear(); fired.clear();
    buildSeekMarks(); render(); applyView();
  };
  document.querySelectorAll('.barbtn').forEach((b) => { b.onclick = () => switchBar(b.dataset.bar); });
  $('sel-speed').onchange = (e) => {
    speed = +e.target.value;
    if (playing) { stop(); play(); }
  };
  document.querySelectorAll('.viewbtn').forEach((b) => {
    b.onclick = () => {
      const nv = b.dataset.view;
      if (nv === view) {
        if (nv === 'play' && !playing) play();
        return;
      }
      stop();
      view = nv;
      document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === nv));
      if (nv === 'play') {
        idx = focus ? focus.playFrom : smartGlobalStartIdx();
        anchorMs = timeline[idx];
        lastCueTradeId = null;
        lastAutoSwitchIdx = -999;
        maybeAutoSwitchSymbol(timeline[idx]);
      }
      dataKey = ''; seenMk.clear(); fired.clear();
      render(); applyView();
      if (nv === 'play') play();
    };
  });
  $('chk-autosym').onchange = (e) => { autoSwitchSym = e.target.checked; updateModeHint(); };
  $('chk-legs').onchange = (e) => { showLegs = e.target.checked; render(); };
  $('chk-sound').onchange = (e) => { soundOn = e.target.checked; };
  document.querySelectorAll('.indbtn').forEach((b) => { b.onclick = () => toggleInd(b.dataset.ind); });
  $('focus-x').onclick = () => { stop(); clearFocus(); buildSeekMarks(); render(); applyView(); };
  $('btn-fit').onclick = () => {
    if (focusT) { stop(); clearFocus(); buildSeekMarks(); render(); applyView(); }
    else { applyView(); renderAllOverlays(); }
  };
  $('btn-shots').onclick = () => openShotModal(null, null);
  $('modal-close').onclick = () => { $('shot-modal').hidden = true; };
  $('shot-modal').onclick = (e) => { if (e.target === $('shot-modal')) $('shot-modal').hidden = true; };

  $('seek').oninput = (e) => {
    stop();
    const i = Math.round((+e.target.value / 100) * (timeline.length - 1));
    idx = Math.max(0, Math.min(timeline.length - 1, i));
    anchorMs = timeline[idx];
    render();
    if (view === 'play') applyView();
  };

  document.querySelectorAll('.tfbtn').forEach((b) => {
    b.onclick = () => {
      trFilter = b.dataset.f;
      document.querySelectorAll('.tfbtn').forEach((x) => x.classList.toggle('on', x === b));
      buildTrades();
    };
  });

  document.querySelectorAll('#seasonbar .sbbtn').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.season && b.dataset.season !== curSeason) loadSeason(b.dataset.season, true);
    };
  });

  window.addEventListener('resize', () => { fitCharts(); drawEquity(); renderAllOverlays(); });
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') {
      if (!$('shot-modal').hidden) { $('shot-modal').hidden = true; return; }
      if (focusT) { stop(); clearFocus(); buildSeekMarks(); render(); applyView(); }
    } else if (e.key === ' ') {
      e.preventDefault();
      playing ? stop() : play();
    } else if (e.key === 'ArrowRight') {
      stop(); step();
    } else if (e.key === 'ArrowLeft') {
      stop();
      const mn = range ? range.from : 0;
      if (idx > mn) { idx--; anchorMs = timeline[idx]; render(); if (view === 'play') applyView(); }
    }
  });
}

/* ---------- 启动与多战局切换 ---------- */
function applySeasonChrome() {
  const m = T.meta;
  document.title = m.title + ' — Trader-Archives';
  if ($('page-title')) $('page-title').textContent = m.title;
  if ($('page-sub')) $('page-sub').textContent = m.subtitle;

  const cumEl = $('t-cum');
  cumEl.textContent = fmtSig(m.total_realized);
  cumEl.className = m.total_realized >= 0 ? 'up' : 'down';

  const ex1El = $('t-ex1');
  if (m.total_realized >= 0) {
    if ($('lbl-ex1')) $('lbl-ex1').textContent = '剔最大 1 笔';
    ex1El.textContent = fmtSig(m.ex_top1_realized);
    ex1El.className = m.ex_top1_realized >= 0 ? 'up' : 'down';
  } else {
    // 回撤战局展示最大单笔盈利，比“剔除后亏更多”更直观
    const bestWin = Math.max(0, ...T.trades.map((t) => t.pnl));
    if ($('lbl-ex1')) $('lbl-ex1').textContent = '最大单笔盈';
    ex1El.textContent = fmtSig(bestWin);
    ex1El.className = 'up';
  }

  $('t-wr').textContent = m.win_rate.toFixed(2) + '%';
  $('t-mdd').textContent = fmtUSD(m.max_dd_realized);
  $('t-margin').textContent = fmtUSD(m.account_margin);

  if ($('acct-title')) $('acct-title').textContent = (SEASONS[curSeason] ? SEASONS[curSeason].label : '战局') + ' 盈亏曲线';
  if ($('p-note') && m.prog_note) $('p-note').textContent = m.prog_note;
  else if ($('p-note')) $('p-note').textContent = '带单号系降杠杆小号，365天盈利 $2.94M（跟单者 $11.05M 非本人）；P2 含 ETH 20x 单笔 +$94.2 万。';

  if ($('tr-panel-title')) $('tr-panel-title').textContent = m.n_trades + ' 笔交易';
  if ($('tf-all-btn')) $('tf-all-btn').textContent = '全部 ' + m.n_trades;

  const shotBtn = $('btn-shots');
  const shotCnt = (T.shots || []).length;
  if (shotBtn) {
    shotBtn.hidden = shotCnt === 0;
    shotBtn.textContent = '📷 截图(' + shotCnt + ')';
  }

  // Footer dynamic verification summary
  if ($('fn-src')) $('fn-src').textContent = '双源核验：' + m.n_trades + ' 笔币安带单号已平仓（' + m.wins + ' 胜 / ' + m.losses + ' 负 · 净额含手续费）';
  if ($('fn-kline')) {
    $('fn-kline').textContent = 'K 线：' + (m.footer_kline || '8 主力品种 OKX 四周期（与币安价差 ≤0.03%，含真实 USDT 成交量 + 320 根预热，SNDK 已 1:8 前复权）+ 牛来币安归档（10-17 上线无量）');
  }
  if ($('fn-bounds')) $('fn-bounds').innerHTML = '均价落点（全持仓区间）：<b>' + m.n_trades + ' / ' + m.n_trades + ' 全通过</b>（币安实盘逐腿 <b>' + m.total_legs + ' 条</b>）';
  if ($('fn-quotes')) {
    $('fn-quotes').innerHTML = '原话：<b>' + m.trades_with_quotes + ' / ' + m.n_trades + ' 笔</b>对齐 X 逐字原帖 + 窗口内 ' + m.total_window_posts + ' 条策略喊单' + (shotCnt ? ' + ' + shotCnt + ' 张实盘截图' : '');
  }
  if ($('fn-rev')) $('fn-rev').textContent = m.n_trades + ' 笔裸K量价复盘与关键位标注（非投资建议）';

  document.querySelectorAll('#seasonbar .sbbtn').forEach((b) => {
    b.classList.toggle('on', b.dataset.season === curSeason);
  });
}

async function loadSeason(sid, updateUrl) {
  if (!SEASONS[sid]) sid = 'p2';
  stop();
  seasonSeq++;
  const mySeq = seasonSeq;
  curSeason = sid;

  if (updateUrl && window.history && window.history.replaceState) {
    try {
      const u = new URL(window.location.href);
      if (sid === 'p2') u.searchParams.delete('s');
      else u.searchParams.set('s', sid);
      window.history.replaceState(null, '', u.toString());
    } catch (e) {}
  }

  // Clear per-season state & caches cleanly
  if (focusT) clearFocus();
  if ($('flash')) $('flash').innerHTML = '';
  view = 'all';
  document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x.dataset.view === 'all'));
  trFilter = 'all';
  document.querySelectorAll('.tfbtn').forEach((x) => x.classList.toggle('on', x.dataset.f === 'all'));
  for (const k of Object.keys(KCACHE)) delete KCACHE[k];
  for (const k of Object.keys(LWC_CACHE)) delete LWC_CACHE[k];
  fired.clear();
  seenMk.clear();
  dataKey = '';
  anchorMs = null;
  lastCueTradeId = null;
  lastAutoSwitchIdx = -999;

  const mask = $('chart-loading');
  if (mask) { mask.textContent = '切换战局数据中…'; mask.hidden = false; }
  try {
    const base = seasonBase();
    const [trResp, aiResp] = await Promise.all([
      fetch(base + 'trades.json'),
      fetch(base + 'ai_pa_reviews.json').catch(() => null),
    ]);
    if (mySeq !== seasonSeq) return;
    if (!trResp.ok) throw new Error('trades.json HTTP ' + trResp.status);
    T = await trResp.json();
    AI = (aiResp && aiResp.ok) ? await aiResp.json() : null;

    applySeasonChrome();
    buildSymbar();
    buildTrades();

    curKey = T.symbols[0].key;
    await loadSymbolData(curKey);
    if (mySeq !== seasonSeq) return;
    const symInfo = T.symbols[0];
    $('coin-main').innerHTML = logoHtml(curKey);
    $('sym-main').textContent = symInfo.inst;
    $('tf-sym-btn').textContent = '仅 ' + symInfo.sym;

    setBar(bar);
    idx = timeline.length - 1;
    anchorMs = timeline[idx];
    buildSeekMarks();
    buildPostMarks();
    render();
    applyView();
    requestAnimationFrame(() => { fitCharts(); applyView(); renderAllOverlays(); });
    setTimeout(() => { if (mySeq === seasonSeq) { fitCharts(); renderAllOverlays(); } }, 180);
    setTimeout(() => { if (mySeq === seasonSeq) preloadAllSymbols(); }, 220);
  } finally {
    if (mask && mySeq === seasonSeq) { mask.textContent = '加载品种 K 线中…'; mask.hidden = true; }
  }
}

async function boot() {
  try {
    initCharts();
    bindTips();
    bindControls();
    let initS = 'p2';
    try {
      const qs = new URLSearchParams(window.location.search).get('s');
      if (qs && SEASONS[qs]) initS = qs;
    } catch (e) {}
    await loadSeason(initS, false);
  } catch (err) {
    const div = document.createElement('div');
    div.className = 'booterr';
    div.textContent = '数据加载失败：' + (err && err.message ? err.message : err) + '（请通过本地 HTTP 服务或 GitHub Pages 打开，避免浏览器 file:// 跨域拦截）';
    document.body.appendChild(div);
  }
}

boot();
})();
