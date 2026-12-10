/* 老恶魔「第七次出发」15 笔交易 K 线复盘
 * 数据：data/klines.json（OKX 15m/30m/1H/4H 公开 K 线）、data/trades.json
 * 时间：存储 UTC 毫秒；界面统一按 UTC+8 展示
 *
 * 两种视野（工具栏「视野」切换，二者互斥）：
 *   all  = 全景      全部 K 线一次给全，15 笔的 B/S 买卖点全部标出，
 *                    当前时刻用竖线标出；可拖动/滚轮缩放、切换周期。
 *   play = 实时播放  只给已回放的 K 线，K 线一根根冒出来，
 *                    买卖点随时间出现，视图自动跟随最新一根。
 */
(function () {
'use strict';

const TZ = 8 * 3600 * 1000;
const $ = (id) => document.getElementById(id);
const BARS = { '15m': 900000, '30m': 1800000, '1H': 3600000, '4H': 14400000 };
const WINDOW = { '15m': 320, '30m': 240, '1H': 150, '4H': 90 };
// 单笔实盘演练：按周期自适应的开仓前酝酿根数、平仓后验证根数与特写同屏柱数
const SOLO_PRE  = { '4H': 8, '1H': 16, '30m': 20, '15m': 24 };
const SOLO_POST = { '4H': 6, '1H': 10, '30m': 12, '15m': 16 };
const SOLO_WIN  = { '4H': 48, '1H': 72, '30m': 84, '15m': 96 };
const CONF = { exact: '精确', reported: '有据', inferred: '推断', inferred_same_hour: '同小时' };
const CH = 15, CW = 26;            // 图上 B/S 标记的尺寸（碰撞避让用）
const MIN_BAR_PX = 0.5;            // lightweight-charts 的 K 线最小间距，无法突破
const NEAR_PX = 18;               // 悬停时就近吸附标记的最大像素距离

/* 币种 LOGO：内联 SVG，不依赖网络/图片文件 */
const LOGO = {
  'BTC-USDT-SWAP': '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#F7931A"/><path fill="#fff" d="M46.103 27.444c.637-4.258-2.605-6.547-7.038-8.074l1.438-5.768-3.511-.875-1.4 5.616c-.923-.23-1.871-.447-2.813-.662l1.41-5.653-3.509-.875-1.439 5.766c-.764-.174-1.514-.346-2.242-.527l.004-.018-4.572-1.143-.882 3.547s2.463.565 2.441.607c1.361.34 1.608 1.241 1.568 1.956l-1.568 6.289c.094.023.216.05.35.082-.113-.028-.234-.06-.35-.082l-2.2 8.821c-.166.412-.588 1.031-1.536.635.034.02-2.441-.609-2.441-.609l-1.668 3.853 4.317 1.076c.803.2 1.591.412 2.369.612l-1.453 5.831 3.507.875 1.439-5.765c.962.26 1.898.5 2.814.726l-1.432 5.735 3.511.875 1.452-5.822c5.987 1.132 10.489.675 12.385-4.739 1.528-4.358-.077-6.875-3.226-8.515 2.294-.527 4.022-2.028 4.483-5.14zM38.079 38.69c-1.085 4.354-8.406 2.002-10.785 1.398l1.928-7.729c2.379.594 9.977 1.762 8.857 6.331zm1.158-10.909c-.988 3.96-7.086 1.951-9.065 1.457l1.748-7.01c1.979.494 8.327 1.415 7.317 5.553z"/></svg>',
  'ETH-USDT-SWAP': '<svg viewBox="0 0 256 417" aria-hidden="true"><polygon fill="#627EEA" points="127.9611 0 125.1661 9.5 125.1661 285.168 127.9611 287.958 255.9231 212.32"/><polygon fill="#627EEA" opacity=".6" points="127.962 0 0 212.32 127.962 287.959 127.962 154.158"/><polygon fill="#627EEA" points="127.9611 312.1866 126.3861 314.1066 126.3861 412.3056 127.9611 416.9066 255.9991 236.5866"/><polygon fill="#627EEA" opacity=".6" points="127.962 416.9052 0 236.5852 127.962 312.1862 127.962 416.9052"/><polygon fill="#454A75" points="127.9611 287.958 255.9211 212.32 127.9611 154.158"/><polygon fill="#8A92B2" points="0 212.32 127.9611 287.958 127.9611 154.158"/><polygon fill="#454A75" points="127.9611 312.1866 255.9991 236.5866 127.9611 287.958"/><polygon fill="#8A92B2" points="0 236.5866 127.9611 312.1866 127.9611 287.958"/></svg>',
};
const logoHtml = (inst) => LOGO[inst] || '';

const fmtUSD = (v, d = 0) => {
  if (v === null || v === undefined || isNaN(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return (v < 0 ? '-' : '') + '$' + s;
};
const fmtPx = (v) => v == null ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

let K = null, T = null, V = null, AI = null, W = null;
let LWC = {}, LWC_VOL = {}, LWC_IND = {}; // 预转好的 K 线、OKX 成交量与 EMA/RSI 指标数据
let charts = {}, series = {}, volSeries = {}, priceLines = [];
let emaSeries = { btc: {}, eth: {} }, rsiCharts = {}, rsiSeries = {};
let indOn = { vol: true, ema: false, rsi: false }; // 指标开关：精简裸 K 三件套
const hoverMs = { btc: null, eth: null };          // 鼠标悬停所在 K 线时间戳
const syncingRsi = { btc: false, eth: false };     // 主图与 RSI 副图双向同步防递归锁
let showAiOverlay = true;           // 单笔回溯时是否在图上画 AI 支撑阻力带与关键形态标注
let soloTab = 'ai';                 // 右侧单笔面板当前页签：'ai' | 'legs'
let bar = '1H';
let timeline = [];                  // 当前周期的全部 K 线时间戳
let idx = 0;
let playing = false, timer = null, speed = 4;
let view = 'all';                   // all = 全景 | play = 实时播放
let range = null;                   // 聚焦某一笔时的回放区间
let focusT = null, focus = null;    // 被聚焦的那一笔 + 换算到当前周期的下标
let soundOn = true, actx = null;
let showLegs = false;               // 全景是否画逐腿标记（默认关，单笔回溯始终显示）
let curActives = [];
let markers = { 'BTC-USDT-SWAP': [], 'ETH-USDT-SWAP': [] };
let dataKey = '';
let eqSeries = null;                // { n, lock[], up[], eq[], closes[] } 逐根 K 线的权益
let eqRange = { max: 1, min: 0 };    // 全序列范围，Y 轴固定不随回放跳动
let anchorMs = null;                // 用户真正停在的时刻（换周期时不被粗周期截断）
const fired = new Set();            // 已响过的音效事件
const seenMk = new Set();           // 已出场过的图上标记（只对新出现的做弹出动画）

/* ---------- 音效（Web Audio 合成，无外部文件）---------- */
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
  } catch (e) { /* 浏览器不支持或未授权时静默 */ }
}
const SFX = {
  buy:  () => { beep(660, 0.09, 'sine', 0.13); beep(880, 0.14, 'sine', 0.13, 0.07); },
  sell: () => { beep(660, 0.09, 'sine', 0.13); beep(440, 0.14, 'sine', 0.13, 0.07); },
  win:  () => { beep(523, 0.08, 'triangle', 0.14); beep(659, 0.08, 'triangle', 0.14, 0.08);
                beep(784, 0.18, 'triangle', 0.14, 0.16); },
  lose: () => { beep(392, 0.12, 'sawtooth', 0.07); beep(294, 0.24, 'sawtooth', 0.07, 0.12); },
};

/* 开仓/平仓对应的交易所式 B(买)/S(卖)：开多=买 开空=卖 平多=卖 平空=买 */
function orderSide(t, isClose) {
  const buy = isClose ? t.side === 'short' : t.side === 'long';
  return buy ? 'B' : 'S';
}

const snap = (ms) => Math.floor(ms / BARS[bar]) * BARS[bar];

/* 图表时间轴强制按 UTC+8。
 * 库的刻度边界按 UTC 算（与浏览器时区无关），所以把时间戳整体 +8h，
 * 让「UTC 墙钟」= 北京时间；formatter 直接按 UTC 读就是北京时间，不能再 +TZ。
 * （早先版本不平移，导致日期标签落在北京时间 08:00、00:00 从不是刻度。） */
const TZ_SHIFT = TZ / 1000;
const toSec = (ms) => Math.floor(ms / 1000) + TZ_SHIFT;
const fromSec = (s) => (s - TZ_SHIFT) * 1000;
// TickMarkType 是数字枚举：0=年 1=月 2=日 3=时 4=时秒（同时兼容字符串写法）
const TICK = {
  0: 'Year', 1: 'Month', 2: 'DayOfMonth', 3: 'Time', 4: 'TimeWithSeconds',
  Year: 'Year', Month: 'Month', DayOfMonth: 'DayOfMonth', Time: 'Time', TimeWithSeconds: 'TimeWithSeconds',
};
const tickLabel = (t, type) => {
  const d = new Date(t * 1000);          // t 已平移，按 UTC 读即北京时间
  const k = TICK[type];
  if (k === 'Year') return String(d.getUTCFullYear());
  if (k === 'Month') return (d.getUTCMonth() + 1) + '月';
  if (k === 'DayOfMonth') return String(d.getUTCDate());
  const hm = pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  return k === 'TimeWithSeconds' ? hm + ':' + pad2(d.getUTCSeconds()) : hm;
};

/* ---------- 图表 ---------- */
function mkChart(el) {
  return LightweightCharts.createChart(el, {
    width: el.clientWidth || 900,
    height: el.clientHeight || 260,
    layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#5C5234', fontSize: 11 },
    grid: { vertLines: { color: '#F8F1D2' }, horzLines: { color: '#F8F1D2' } },
    rightPriceScale: { borderColor: '#EFE2B4', minimumWidth: 70, scaleMargins: { top: 0.08, bottom: 0.24 } },
    timeScale: {
      borderColor: '#EFE2B4', timeVisible: true, secondsVisible: false, rightOffset: 0,
      tickMarkFormatter: tickLabel,
    },
    localization: {
      timeFormatter: (t) => fmtT(fromSec(t)),
      priceFormatter: (p) => fmtPx(p),
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
  });
}

/* 叠加层只覆盖绘图区：扣掉右侧价格轴与底部时间轴 */
function syncOverlay() {
  for (const key of ['btc', 'eth']) {
    const c = charts[key], box = $('ov-' + key);
    if (!c || !box) continue;
    let pw = 58, th = 24;
    try { pw = c.priceScale('right').width() || 58; } catch (e) {}
    try { th = c.timeScale().height() || 24; } catch (e) {}
    box.style.right = pw + 'px';
    box.style.bottom = th + 'px';
  }
}

function fitCharts() {
  for (const key of ['btc', 'eth']) {
    const el = $('chart-' + key);
    if (el && charts[key]) {
      const w = el.clientWidth, h = el.clientHeight;
      if (w > 0 && h > 0) { try { charts[key].resize(w, h); } catch (e) {} }
    }
    const rel = $('rsi-' + key);
    if (rel && rsiCharts[key] && indOn.rsi) {
      const rw = rel.clientWidth, rh = rel.clientHeight;
      if (rw > 0 && rh > 0) { try { rsiCharts[key].resize(rw, rh); } catch (e) {} }
    }
  }
  syncOverlay();
}

function mkRsiChart(el) {
  return LightweightCharts.createChart(el, {
    width: el.clientWidth || 900,
    height: el.clientHeight || 64,
    layout: { background: { type: 'solid', color: '#FFFFFF' }, textColor: '#5C5234', fontSize: 10 },
    grid: { vertLines: { color: '#F8F1D2' }, horzLines: { color: '#FBF6E2' } },
    rightPriceScale: { borderColor: '#EFE2B4', minimumWidth: 70, scaleMargins: { top: 0.1, bottom: 0.1 } },
    timeScale: { visible: false, borderColor: '#EFE2B4', rightOffset: 0 },
    localization: {
      timeFormatter: (t) => fmtT(fromSec(t)),
      priceFormatter: (p) => p.toFixed(1),
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
  });
}

function initCharts() {
  charts.btc = mkChart($('chart-btc'));
  charts.eth = mkChart($('chart-eth'));
  const cs = {
    upColor: '#0A8F5B', downColor: '#D9383A', borderVisible: false,
    wickUpColor: '#0A8F5B', wickDownColor: '#D9383A',
  };
  series.btc = charts.btc.addCandlestickSeries(cs);
  series.eth = charts.eth.addCandlestickSeries(cs);
  const vsOpts = {
    priceFormat: { type: 'volume' },
    priceScaleId: '',
    lastValueVisible: false,
    priceLineVisible: false,
  };
  volSeries.btc = charts.btc.addHistogramSeries(vsOpts);
  volSeries.eth = charts.eth.addHistogramSeries(vsOpts);
  volSeries.btc.priceScale().applyOptions({ scaleMargins: { top: 0.79, bottom: 0 } });
  volSeries.eth.priceScale().applyOptions({ scaleMargins: { top: 0.79, bottom: 0 } });

  const emaCfg = [
    ['e20', '#2563EB', 1.4],
    ['e60', '#D97706', 1.4],
    ['e200', '#7C3AED', 1.6],
  ];
  for (const key of ['btc', 'eth']) {
    emaSeries[key] = {};
    for (const [id, color, lineWidth] of emaCfg) {
      emaSeries[key][id] = charts[key].addLineSeries({
        color, lineWidth, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: true,
      });
    }
    rsiCharts[key] = mkRsiChart($('rsi-' + key));
    rsiSeries[key] = rsiCharts[key].addLineSeries({
      color: '#7C3AED', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: true,
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 5, maxValue: 95 } }),
    });
    rsiSeries[key].createPriceLine({ price: 70, color: 'rgba(217,56,58,.58)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' });
    rsiSeries[key].createPriceLine({ price: 30, color: 'rgba(10,143,91,.58)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '' });
    // 主图与 RSI 副图时间轴双向同步
    charts[key].timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r || !indOn.rsi || syncingRsi[key]) return;
      syncingRsi[key] = true;
      try { rsiCharts[key].timeScale().setVisibleLogicalRange(r); } catch (e) {}
      syncingRsi[key] = false;
    });
    rsiCharts[key].timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r || !indOn.rsi || syncingRsi[key]) return;
      syncingRsi[key] = true;
      try { charts[key].timeScale().setVisibleLogicalRange(r); } catch (e) {}
      syncingRsi[key] = false;
    });
  }
}

/* 标准 EMA（含 OKX 前置历史收盘价预热，确保从第 0 根起零冷启动） */
function calcEMA(pre, closes, n) {
  const all = pre.concat(closes);
  const offset = pre.length;
  const out = new Array(closes.length);
  const k = 2 / (n + 1);
  let ema = null;
  if (all.length >= n) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += all[i];
    ema = sum / n;
    for (let i = n; i < all.length; i++) {
      ema = all[i] * k + ema * (1 - k);
      if (i >= offset) out[i - offset] = ema;
    }
    if (n - 1 >= offset) out[n - 1 - offset] = sum / n;
  }
  return out;
}

/* 标准 Wilder RSI(14)（与 OKX / TradingView RMA 口径一致，含历史预热） */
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
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    ag = (ag * (n - 1) + g) / n;
    al = (al * (n - 1) + l) / n;
    if (i >= offset) out[i - offset] = toRsi(ag, al);
  }
  return out;
}

/* 预转换每个周期/标的的数据（含 OKX 真实 USDT 成交量与历史预热 EMA/RSI），避免回放时逐帧构造对象 */
function prepLWC() {
  LWC = {};
  LWC_VOL = {};
  LWC_IND = {};
  for (const b in BARS) {
    LWC[b] = {};
    LWC_VOL[b] = {};
    LWC_IND[b] = {};
    for (const inst in K.klines[b]) {
      const karr = K.klines[b][inst];
      const varr = V && V.volumes && V.volumes[b] ? V.volumes[b][inst] : null;
      const pre = (W && W.closes && W.closes[b] && W.closes[b][inst]) ? W.closes[b][inst] : [];
      const closes = karr.map((k) => k[4]);
      const times = karr.map((k) => toSec(k[0]));
      LWC[b][inst] = karr.map((k, i) => ({
        time: times[i], open: k[1], high: k[2], low: k[3], close: k[4],
      }));
      if (varr) {
        LWC_VOL[b][inst] = karr.map((k, i) => {
          const val = varr[i] || 0;
          let sum = 0, cnt = 0;
          for (let j = Math.max(0, i - 19); j <= i; j++) { sum += (varr[j] || 0); cnt++; }
          const sma = cnt ? sum / cnt : 0;
          const surge = sma > 0 && val >= sma * 1.5;
          const up = k[4] >= k[1];
          const col = up
            ? (surge ? 'rgba(10,143,91,0.78)' : 'rgba(10,143,91,0.36)')
            : (surge ? 'rgba(217,56,58,0.78)' : 'rgba(217,56,58,0.36)');
          return { time: times[i], value: val, color: col };
        });
      }
      const r20 = calcEMA(pre, closes, 20);
      const r60 = calcEMA(pre, closes, 60);
      const r200 = calcEMA(pre, closes, 200);
      const rRsi = calcRSI(pre, closes, 14);
      const toPts = (arr) => {
        const pts = [];
        for (let i = 0; i < arr.length; i++) {
          if (arr[i] != null && isFinite(arr[i])) pts.push({ time: times[i], value: arr[i] });
        }
        return pts;
      };
      LWC_IND[b][inst] = {
        e20: toPts(r20), e60: toPts(r60), e200: toPts(r200), rsi: toPts(rRsi),
        raw: { e20: r20, e60: r60, e200: r200, rsi: rRsi },
      };
    }
  }
}

/* 格式化 OKX 真实 USDT 成交额（原始单位：$M 百万 USDT） */
function fmtVolUSDT(vM) {
  if (vM == null || !isFinite(vM)) return '—';
  if (vM >= 100) return (vM / 100).toFixed(2) + '亿 USDT';
  if (vM >= 1) return Math.round(vM * 100).toLocaleString('en-US') + '万 USDT';
  return Math.round(vM * 1e6).toLocaleString('en-US') + ' USDT';
}

function barIdxAt(inst, ms) {
  const arr = K.klines[bar][inst];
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

function volAt(inst, ms) {
  if (!V || !V.volumes || !V.volumes[bar] || !V.volumes[bar][inst]) return null;
  const m = barIdxAt(inst, ms);
  if (m < 0) return null;
  const varr = V.volumes[bar][inst];
  let sum = 0, cnt = 0;
  for (let j = Math.max(0, m - 19); j <= m; j++) { sum += (varr[j] || 0); cnt++; }
  const v = varr[m] || 0;
  const r = cnt && sum > 0 ? v / (sum / cnt) : 1;
  return { v: v, r: r };
}

function indAt(inst, ms) {
  const rec = LWC_IND[bar] && LWC_IND[bar][inst];
  if (!rec) return null;
  const m = barIdxAt(inst, ms);
  if (m < 0) return null;
  return { e20: rec.raw.e20[m], e60: rec.raw.e60[m], e200: rec.raw.e200[m], rsi: rec.raw.rsi[m] };
}

/* 更新顶部行情/成交额/指标实时读数（支持悬停指定 K 线或回退到当前回放时刻） */
function updateHeaderReadout(key, inst, ms, isHover) {
  const c = candleAt(inst, ms);
  const lbl = $(key + '-px-lbl');
  const pxEl = $(key + '-px');
  const vEl = $(key + '-vol');
  const iEl = $(key + '-ind');
  const rLbl = $('rsi-lbl-' + key);
  if (lbl) lbl.textContent = isHover ? fmtMD(ms) : '最新';
  if (pxEl) pxEl.textContent = c ? fmtPx(c[4]) : '—';
  const vb = volAt(inst, ms);
  if (vEl) {
    if (vb) {
      vEl.textContent = '成交额 ' + fmtVolUSDT(vb.v) + ' (' + vb.r.toFixed(2) + '×)';
      vEl.classList.toggle('surge', vb.r >= 1.5);
      vEl.title = 'OKX 实测 USDT 成交额 $' + (vb.v * 1e6).toLocaleString('en-US', { maximumFractionDigits: 0 }) +
                  ' USDT（相对20周期均量 ' + vb.r.toFixed(2) + '×）';
    } else {
      vEl.textContent = '';
      vEl.classList.remove('surge');
    }
  }
  const ind = indAt(inst, ms);
  if (iEl) {
    let ih = '';
    if (ind && indOn.ema) {
      if (ind.e20 != null) ih += '<span class="e20">E20 ' + fmtPx(ind.e20) + '</span>';
      if (ind.e60 != null) ih += '<span class="e60">E60 ' + fmtPx(ind.e60) + '</span>';
      if (ind.e200 != null) ih += '<span class="e200">E200 ' + fmtPx(ind.e200) + '</span>';
    }
    if (ind && indOn.rsi && ind.rsi != null) {
      const rCls = ind.rsi >= 70 ? ' hi' : (ind.rsi <= 30 ? ' lo' : '');
      ih += '<span class="rsi' + rCls + '">RSI14 ' + ind.rsi.toFixed(1) + '</span>';
    }
    iEl.innerHTML = ih;
  }
  if (rLbl) {
    if (ind && ind.rsi != null) {
      const rCls = ind.rsi >= 70 ? ' hi' : (ind.rsi <= 30 ? ' lo' : '');
      rLbl.textContent = 'RSI(14) ' + ind.rsi.toFixed(1) + (ind.rsi >= 70 ? ' · 超买' : (ind.rsi <= 30 ? ' · 超卖' : ''));
      rLbl.className = 'rsi-lbl' + rCls;
    } else {
      rLbl.textContent = 'RSI(14)';
      rLbl.className = 'rsi-lbl';
    }
  }
}

function setBar(b) {
  bar = b;
  const set = new Set();
  for (const k of K.klines[bar]['BTC-USDT-SWAP']) set.add(k[0]);
  timeline = Array.from(set).sort((x, y) => x - y);
  idx = Math.min(idx, timeline.length - 1);
  dataKey = '';
  seenMk.clear();
  fired.clear();
  buildEquitySeries();
}

/* 逐根 K 线推算账户权益（未扣提现）= 初始 + 累计已实现 + 浮动盈亏。
 * 刻意不扣提现：币coin 快照里的「累计提现」是时点累计值而非提现事件，
 * 提现发生在哪一刻无从得知，硬扣会让权益在 11-23 跌成负数。 */
function buildEquitySeries() {
  const n = timeline.length;
  const lock = new Array(n), up = new Array(n), eq = new Array(n);
  const info = T.trades.map((t) => ({
    t: t,
    o: idxOfMs(snap(t.open_ts)),
    c: t.close_ts != null ? idxOfMs(snap(t.close_ts)) : -1,
  }));
  const init = T.meta.init_capital;
  for (let i = 0; i < n; i++) {
    const ms = timeline[i];
    let r = 0, u = 0;
    for (const it of info) {
      if (it.o > i) continue;
      if (it.c >= 0 && it.c <= i) { r += it.t.realized; continue; }
      if (!it.t.qty) continue;
      const c = candleAt(it.t.inst, ms);
      const mark = c ? c[4] : it.t.open_px;
      u += (it.t.side === 'short' ? (it.t.open_px - mark) : (mark - it.t.open_px)) * it.t.qty;
    }
    lock[i] = init + r;
    up[i] = u;
    eq[i] = init + r + u;
  }
  // 已落袋阶梯：只在平仓处跳变（同一根 K 线上多笔平仓合并）
  const closes = [];
  let acc = init, lastI = -1;
  for (const it of info.filter((x) => x.c >= 0).sort((a, b) => a.c - b.c)) {
    acc += it.t.realized;
    if (it.c === lastI) closes[closes.length - 1].v = acc;
    else { closes.push({ i: it.c, v: acc }); lastI = it.c; }
  }
  let mx = -Infinity, mn = Infinity;
  for (let i = 0; i < n; i++) { if (eq[i] > mx) mx = eq[i]; if (eq[i] < mn) mn = eq[i]; }
  eqSeries = { n: n, lock: lock, up: up, eq: eq, closes: closes };
  eqRange = { max: mx, min: Math.min(mn, 0) };
}

/* 已揭示区间内的峰值与最大回撤（回撤只在正值段算，避免负值把百分比算爆） */
function eqStats(m) {
  let peak = -Infinity, peakAt = 0, mdd = 0, ddAt = 0, ddFrom = 0, ddPeak = 0;
  for (let i = 0; i < m; i++) {
    const v = eqSeries.eq[i];
    if (v > peak) { peak = v; peakAt = i; }
    if (v > 0 && peak > 0) {
      const dd = (v - peak) / peak;
      if (dd < mdd) { mdd = dd; ddAt = i; ddFrom = peakAt; ddPeak = peak; }
    }
  }
  return { peak: peak, peakAt: peakAt, mdd: mdd, ddAt: ddAt, ddFrom: ddFrom, ddPeak: ddPeak };
}

/* 已揭示区间内权益为负的根数（模型未计强平/追加保证金，负值属模型假象） */
function countNeg(m) {
  if (!eqSeries) return 0;
  let n = 0;
  for (let i = 0; i < m; i++) if (eqSeries.eq[i] < 0) n++;
  return n;
}

function eqMin(m) {
  let mn = Infinity;
  for (let i = 0; i < m; i++) if (eqSeries.eq[i] < mn) mn = eqSeries.eq[i];
  return mn;
}

/* 收益率按本页显示的已实现收益重算，保证屏幕上「收益 / 收益率」自洽 */
function roiOf(t) {
  if (!t.qty) return null;
  const lev = parseFloat(t.lev) || 1;
  const margin = t.open_px * t.qty / lev;
  return margin > 0 ? t.realized / margin * 100 : null;
}

function candleAt(inst, ms) {
  const arr = K.klines[bar][inst];
  const step = BARS[bar];
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (arr[m][0] + step <= ms) lo = m + 1;
    else if (arr[m][0] > ms) hi = m - 1;
    else return arr[m];
  }
  return null;
}

function countUpTo(inst, ms) {
  const arr = K.klines[bar][inst];
  let lo = 0, hi = arr.length - 1, ans = 0;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (arr[m][0] <= ms) { ans = m + 1; lo = m + 1; } else hi = m - 1;
  }
  return ans;
}

function clearPriceLines() {
  for (const pl of priceLines) { try { pl.series.removePriceLine(pl.line); } catch (e) {} }
  priceLines = [];
}

/* 只在数据或指标开关真的变了才 setData（全景模式下数据恒定，回放时按帧推进） */
function setChartData(curMs) {
  const indSig = (indOn.vol ? '1' : '0') + (indOn.ema ? '1' : '0') + (indOn.rsi ? '1' : '0');
  const key = view + '|' + bar + '|' + indSig + '|' + (view === 'all' ? 'full' : idx);
  if (key === dataKey) return;
  dataKey = key;
  const pairs = [['btc', 'BTC-USDT-SWAP'], ['eth', 'ETH-USDT-SWAP']];
  for (const [ck, inst] of pairs) {
    const f = LWC[bar][inst];
    const v = LWC_VOL[bar] && LWC_VOL[bar][inst];
    const ind = LWC_IND[bar] && LWC_IND[bar][inst];
    const n = view === 'all' ? f.length : countUpTo(inst, curMs);
    series[ck].setData(view === 'all' ? f : f.slice(0, n));
    if (volSeries[ck]) {
      volSeries[ck].setData((indOn.vol && v) ? (view === 'all' ? v : v.slice(0, n)) : []);
    }
    if (emaSeries[ck]) {
      for (const ek of ['e20', 'e60', 'e200']) {
        if (!emaSeries[ck][ek]) continue;
        if (!indOn.ema || !ind) { emaSeries[ck][ek].setData([]); continue; }
        const pts = ind[ek];
        emaSeries[ck][ek].setData(view === 'all' ? pts : (pts.length === f.length ? pts.slice(0, n) : pts.filter((p) => fromSec(p.time) <= curMs)));
      }
    }
    if (rsiSeries[ck]) {
      if (!indOn.rsi || !ind) { rsiSeries[ck].setData([]); }
      else {
        const pts = ind.rsi;
        rsiSeries[ck].setData(view === 'all' ? pts : (pts.length === f.length ? pts.slice(0, n) : pts.filter((p) => fromSec(p.time) <= curMs)));
      }
    }
  }
}

/* 切换裸 K 三件套指标开关（VOL / EMA / RSI），静态全景与动态回放实时联动 */
function toggleInd(name) {
  if (!(name in indOn)) return;
  indOn[name] = !indOn[name];
  document.querySelectorAll('.indbtn').forEach((b) => {
    b.classList.toggle('on', !!indOn[b.dataset.ind]);
  });
  for (const ck of ['btc', 'eth']) {
    if (name === 'vol' && charts[ck]) {
      charts[ck].priceScale('right').applyOptions({
        scaleMargins: indOn.vol ? { top: 0.08, bottom: 0.24 } : { top: 0.06, bottom: 0.05 },
      });
    }
    if (name === 'rsi') {
      const rw = $('rsi-wrap-' + ck);
      if (rw) rw.hidden = !indOn.rsi;
    }
  }
  dataKey = '';
  fitCharts();
  render();
  applyView();
  requestAnimationFrame(() => {
    fitCharts();
    syncRsiRanges();
    renderPosLabels(); renderNowLine(); renderMarkers(); renderAiLayer();
  });
}

function syncRsiRanges() {
  if (!indOn.rsi) return;
  for (const ck of ['btc', 'eth']) {
    if (!charts[ck] || !rsiCharts[ck]) continue;
    try {
      const ro = view === 'all' ? (focus ? 4 : 0) : (focusT ? 10 : 8);
      rsiCharts[ck].timeScale().applyOptions({ rightOffset: ro });
      const r = charts[ck].timeScale().getVisibleLogicalRange();
      if (r) {
        syncingRsi[ck] = true;
        rsiCharts[ck].timeScale().setVisibleLogicalRange(r);
        syncingRsi[ck] = false;
      }
    } catch (e) { syncingRsi[ck] = false; }
  }
}

/* 账户权益曲线（SVG 自绘，避开 lightweight-charts Area 序列的边界报错）
 * 三层：已落袋阶梯（初始+累计已实现） + 浮动盈亏色带 + 权益总线 */
function drawEquity() {
  const box = $('chart-eq');
  const W = box.clientWidth, H = box.clientHeight;
  if (!W || !H || !eqSeries) return;
  const n = eqSeries.n;
  const m = Math.min(idx + 1, n);
  const pad = { l: 8, r: 78, t: 26, b: 20 };
  const x0 = pad.l, x1 = W - pad.r, y0 = pad.t, y1 = H - pad.b;
  if (m < 2) {
    box.innerHTML = '<div class="eq-empty">回放到第一笔开仓后显示账户权益曲线</div>';
    return;
  }
  const vmax = eqRange.max, vmin = eqRange.min;
  const X = (i) => x0 + (n <= 1 ? 0 : i / (n - 1)) * (x1 - x0);
  const Y = (v) => y1 - (v - vmin) / ((vmax - vmin) || 1) * (y1 - y0);
  const zeroY = Y(Math.max(0, vmin));
  const f1 = (v) => v.toFixed(1);

  // 采样点最多 260 个，避免高倍速回放时每秒拼几十 KB 的 SVG
  const stepI = Math.max(1, Math.ceil(m / 260));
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
  const lockArea = 'M' + f1(X(0)) + ' ' + f1(zeroY) + 'L' + lockD.slice(1) +
                   'L' + f1(X(m - 1)) + ' ' + f1(zeroY) + 'Z';

  let eqD = '';
  for (let k = 0; k < ids.length; k++) {
    const i = ids[k];
    eqD += (k ? 'L' : 'M') + f1(X(i)) + ' ' + f1(Y(eqSeries.eq[i]));
  }

  const st = eqStats(m);
  let svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';

  const ly = 12;
  svg += '<line x1="' + x0 + '" y1="' + ly + '" x2="' + (x0 + 14) + '" y2="' + ly +
         '" stroke="#1F1B10" stroke-width="2"/>';
  svg += '<text x="' + (x0 + 18) + '" y="' + (ly + 3.5) + '" font-size="10" fill="#5C5234">账户权益</text>';
  svg += '<line x1="' + (x0 + 74) + '" y1="' + ly + '" x2="' + (x0 + 88) + '" y2="' + ly +
         '" stroke="#E8A200" stroke-width="1.6" stroke-dasharray="4 3"/>';
  svg += '<text x="' + (x0 + 92) + '" y="' + (ly + 3.5) + '" font-size="10" fill="#5C5234">已落袋</text>';
  svg += '<rect x="' + (x0 + 136) + '" y="' + (ly - 4) + '" width="9" height="8" fill="rgba(10,143,91,.5)"/>';
  svg += '<rect x="' + (x0 + 147) + '" y="' + (ly - 4) + '" width="9" height="8" fill="rgba(217,56,58,.5)"/>';
  svg += '<text x="' + (x0 + 160) + '" y="' + (ly + 3.5) + '" font-size="10" fill="#5C5234">浮动盈亏</text>';

  for (const tv of [vmax, (vmax + vmin) / 2, Math.max(0, vmin)]) {
    svg += '<line x1="' + x0 + '" y1="' + f1(Y(tv)) + '" x2="' + x1 + '" y2="' + f1(Y(tv)) +
           '" stroke="#F3EBC8" stroke-width="1"/>';
    svg += '<text x="' + (x1 + 6) + '" y="' + f1(Y(tv) + 3.5) + '" font-size="10.5" fill="#5C5234">' +
           fmtUSD(tv) + '</text>';
  }

  svg += '<path d="' + lockArea + '" fill="rgba(255,216,77,.34)"/>';
  if (upD) svg += '<path d="' + upD + '" fill="rgba(10,143,91,.32)"/>';
  if (dnD) svg += '<path d="' + dnD + '" fill="rgba(217,56,58,.32)"/>';
  svg += '<path d="' + lockD + '" fill="none" stroke="#E8A200" stroke-width="1.6" stroke-dasharray="4 3"/>';
  svg += '<path d="' + eqD + '" fill="none" stroke="#1F1B10" stroke-width="2"/>';

  let pkX = null, pkY = null;
  if (st.peakAt < m) {
    const px = X(st.peakAt), py = Y(st.peak);
    pkX = Math.min(px + 6, x1 - 96);
    pkY = Math.max(py - 6, y0 + 10);
    svg += '<circle cx="' + f1(px) + '" cy="' + f1(py) + '" r="3.5" fill="#E8A200" stroke="#fff" stroke-width="1.5"/>';
    svg += '<text x="' + f1(pkX) + '" y="' + f1(pkY) +
           '" font-size="10.5" font-weight="700" fill="#8A6A00">峰值 ' + fmtUSD(st.peak) + '</text>';
  }
  if (st.mdd < -0.02 && st.ddAt < m) {
    const dx = X(st.ddAt), dy = Y(eqSeries.eq[st.ddAt]);
    let lx = Math.min(dx + 6, x1 - 90);
    let ly = Math.min(dy + 13, y1 - 2);
    // 与峰值标签避让：横向太近且纵向太近时，把回撤标签往下挪
    if (pkX !== null && Math.abs(lx - pkX) < 120 && Math.abs(ly - pkY) < 16) {
      ly = Math.min(ly + 16, y1 - 2);
    }
    svg += '<circle cx="' + f1(dx) + '" cy="' + f1(dy) + '" r="3" fill="#D9383A" stroke="#fff" stroke-width="1.2"/>';
    svg += '<text x="' + f1(lx) + '" y="' + f1(ly) +
           '" font-size="10.5" font-weight="700" fill="#B62B2D">回撤 ' + fmtPct(st.mdd * 100) + '</text>';
  }

  const cx = X(idx), cy = Y(eqSeries.eq[idx]);
  svg += '<line x1="' + f1(cx) + '" y1="' + y0 + '" x2="' + f1(cx) + '" y2="' + y1 +
         '" stroke="#1F1B10" stroke-width="1" stroke-dasharray="3 3"/>';
  svg += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="4.5" fill="#1F1B10" stroke="#fff" stroke-width="1.6"/>';

  svg += '<text x="' + x0 + '" y="' + (H - 5) + '" font-size="10" fill="#9A8F6E">' +
         fmtMD(timeline[0]) + '</text>';
  svg += '<text x="' + (x1 - 74) + '" y="' + (H - 5) + '" font-size="10" fill="#9A8F6E">' +
         fmtMD(timeline[n - 1]) + '</text>';
  svg += '</svg>';
  box.innerHTML = svg;
}

/* ---------- 图上 B/S 标记 ---------- */
/* 逐腿：老恶魔 12-06「实盘详细交割单」给出的建仓分腿 / 加仓腿 / 分批减仓腿 */
function mkLeg(t, lg, ms) {
  const isOpen = lg.side === 'open';
  const b = t.side === 'short' ? !isOpen : isOpen;
  const c = candleAt(t.inst, ms);
  const sz = lg.size >= 1000 ? (lg.size / 1000).toFixed(lg.size % 1000 === 0 ? 0 : 1) + 'k'
                              : (Math.round(lg.size * 100) / 100);
  return {
    time: toSec(ms),
    hi: c ? c[2] : lg.px,
    lo: c ? c[3] : lg.px,
    above: !b,
    cls: 'leg ' + (b ? 'b' : 's') + (isOpen ? '' : ' hollow'),
    text: (b ? '买' : '卖') + sz,
    w: 44,
    h: 15,
    leg: true,
    t: t, isClose: !isOpen, lg: lg,
    key: t.inst + '|leg' + t.id + '|' + lg.ts + '|' + lg.size,
  };
}

function buildMarkers(curMs) {
  markers = { 'BTC-USDT-SWAP': [], 'ETH-USDT-SWAP': [] };
  // 单笔回溯：全景看全段；实时演练（view === 'play'）无剧透按时间逐一揭晓开仓/逐腿/平仓
  if (focusT) {
    const t = focusT;
    const rev = view === 'play';
    const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : null;
    if (!rev || oc <= curMs) markers[t.inst].push(mkMarker(t, false, oc));
    if (cc != null && (!rev || cc <= curMs)) markers[t.inst].push(mkMarker(t, true, cc));
    for (const lg of (t.legs || [])) {
      if (lg.ts == null) continue;
      const ls = snap(lg.ts);
      if (!rev || ls <= curMs) markers[t.inst].push(mkLeg(t, lg, ls));
    }
    return;
  }
  const reveal = view === 'play';       // 实时播放才按时间逐个揭示；全景一次全标
  for (const t of T.trades) {
    const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : null;
    if (!reveal || oc <= curMs) markers[t.inst].push(mkMarker(t, false, oc));
    if (cc != null && (!reveal || cc <= curMs)) markers[t.inst].push(mkMarker(t, true, cc));
    // 全景下默认不画逐腿（避免 38 个标签遮挡 K 线），点工具栏「逐腿」可打开
    if (showLegs && (t.legs || []).length >= 2) {
      for (const lg of t.legs) {
        if (lg.ts == null) continue;
        const ls = snap(lg.ts);
        if (!reveal || ls <= curMs) markers[t.inst].push(mkLeg(t, lg, ls));
      }
    }
  }
}

function mkMarker(t, isClose, ms) {
  const b = orderSide(t, isClose) === 'B';
  const c = candleAt(t.inst, ms);
  const p = isClose ? t.close_px : t.open_px;
  const solo = !!focusT;
  return {
    time: toSec(ms),
    hi: c ? c[2] : p,
    lo: c ? c[3] : p,
    above: !b,                                   // B 画在 K 线下方，S 画在上方
    cls: (b ? 'b' : 's') + (isClose ? ' hollow' : '') + (solo ? ' wide' : ''),
    // 单笔回溯时直接写「买 @价 / 卖 @价」，不用 B9 / S9 这种需要对照的简写
    text: solo ? (b ? '买 @' : '卖 @') + fmtPx(p) : (b ? 'B' : 'S') + t.id,
    w: solo ? 108 : CW,
    h: solo ? 20 : CH,
    t: t, isClose: isClose,
    key: t.inst + (isClose ? '|c' : '|o') + t.id + '|' + ms,
  };
}

/* 自绘标记：位置跟随 K 线，重叠时向外叠层；贴近左右边缘时把胶囊向内夹紧而非丢弃 */
function renderMarkers() {
  for (const [key, inst] of [['btc', 'BTC-USDT-SWAP'], ['eth', 'ETH-USDT-SWAP']]) {
    const box = $('mk-' + key);
    const c = charts[key], s = series[key];
    if (!box || !c || !s) continue;
    const W = box.clientWidth, H = box.clientHeight;
    if (W <= 0 || H <= 0) continue;
    const items = [];
    for (const m of markers[inst]) {
      let x = null, y = null;
      try { x = c.timeScale().timeToCoordinate(m.time); } catch (e) {}
      const mw = m.w || CW;
      const mh = m.h || CH;
      if (x == null || !isFinite(x) || x < -2 || x > W + 2) continue;
      try { y = s.priceToCoordinate(m.above ? m.hi : m.lo); } catch (e) {}
      if (y == null || !isFinite(y)) continue;
      const half = Math.min(mw / 2, Math.max(8, W / 2 - 4));
      const cx = Math.max(half + 4, Math.min(W - half - 4, x));
      const ax = Math.max(-half + 8, Math.min(half - 8, x - cx));
      const cy = Math.max(4, Math.min(H - 4, y));
      items.push({ x: cx, ax: ax, y: cy, above: m.above, cls: m.cls, text: m.text, key: m.key,
                   time: m.time, w: mw, h: mh });
    }
    // above 与 below 共用一个 placed 列表：K 线振幅小于 mh+10 时两侧会互相撞。
    // top 一律是芯片的「视觉顶边」：above 的底边贴 K 线上方 6px，below 的顶边贴下方 6px。
    const placed = [];
    const order = items.slice().sort((a, b) =>
      (a.above === b.above ? a.x - b.x : (a.above ? -1 : 1)));
    for (const it of order) {
      const mh = it.h;
      const maxTop = Math.max(2, H - mh - 2);
      const cands = [];
      for (let k = 0; k < 7; k++) {
        const off = k * (mh + 3);
        cands.push(it.above ? it.y - 6 - off - mh : it.y + 6 + off);
      }
      // 兜底：自然位置都放不下时，从容器边界往里排（保证完整可见且互不重叠）
      if (it.above) { for (let t = 2; t <= maxTop; t += mh + 3) cands.push(t); }
      else { for (let t = maxTop; t >= 2; t -= mh + 3) cands.push(t); }
      let best = null;
      for (const top of cands) {
        if (top < 2 || top > maxTop) continue;
        const l = it.x - it.w / 2, r = it.x + it.w / 2;
        const hit = placed.some((p) => !(r <= p.l || l >= p.r || top + mh <= p.t || top >= p.b));
        if (!hit) { best = top; break; }
      }
      if (best === null) {
        best = Math.max(2, Math.min(maxTop, it.above ? it.y - 6 - mh : it.y + 6));
      }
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
}

function hlMarkers(key, times) {
  const box = $('mk-' + key);
  if (!box) return;
  const want = times && times.length ? new Set(times) : null;
  box.querySelectorAll('.mk').forEach((el) => {
    el.classList.toggle('hl', !!want && want.has(+el.dataset.t));
  });
}

/* 图上浮盈标签：跟随成本均价线的 y 坐标，交易所风格 */
function renderPosLabels() {
  const map = { 'BTC-USDT-SWAP': ['btc', series.btc], 'ETH-USDT-SWAP': ['eth', series.eth] };
  for (const inst in map) {
    const [key, s] = map[inst];
    const box = $('pl-' + key);
    if (!box || !s) continue;
    // 单笔回溯只讲这一笔的买点/卖点/总盈利，不画光标那一刻的浮动盈亏
    if (focusT) { box.innerHTML = ''; continue; }
    let h = '';
    for (const t of curActives) {
      if (t.inst !== inst) continue;
      let y = null;
      try { y = s.priceToCoordinate(t.open_px); } catch (e) {}
      if (y == null || !isFinite(y)) continue;
      // 颜色与用词都跟盈亏正负走：正=浮盈（绿），负=浮亏（红），0=持平。
      // 早先按 t.side 定色（空=红 多=绿），导致「空头浮盈」显示成红色浮亏。
      const cls = t._pnl > 0 ? 'up' : t._pnl < 0 ? 'down' : 'flat';
      const word = t._pnl < 0 ? '浮亏' : '浮盈';
      h += '<div class="plabel ' + cls + '" style="top:' + y.toFixed(1) + 'px">' +
        '#' + t.id + ' ' + (t.side === 'short' ? '空' : '多') + (t.qty ? ' ' + t.qty : '') +
        ' <span class="k">成本</span> ' + fmtPx(t.open_px) +
        ' <span class="k">' + word + '</span> <span class="pnl ' + cls + '">' + fmtUSD(t._pnl) +
        ' (' + fmtPct(t._roi) + ')</span></div>';
    }
    box.innerHTML = h;
  }
}

/* 当前回放时刻竖线（仅全景模式；单笔静止查看时隐藏以免压在开仓柱上） */
function renderNowLine() {
  for (const key of ['btc', 'eth']) {
    const box = $('nw-' + key), c = charts[key];
    if (!box || !c) continue;
    let el = box.querySelector('.nowline');
    if (view !== 'all' || (focusT && !playing)) { if (el) el.remove(); continue; }
    let x = null;
    try { x = c.timeScale().timeToCoordinate(toSec(timeline[idx])); } catch (e) {}
    if (x == null || !isFinite(x)) { if (el) el.remove(); continue; }
    if (!el) {
      el = document.createElement('div');
      el.className = 'nowline';
      box.appendChild(el);
    }
    el.style.left = x.toFixed(1) + 'px';
  }
}

/* ---------- 渲染 ---------- */
function render() {
  const curMs = timeline[idx];

  setChartData(curMs);
  clearPriceLines();
  buildMarkers(curMs);

  let realized = 0, closedCount = 0;
  const actives = [];
  for (const t of T.trades) {
    const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : null;
    const opened = oc <= curMs, closed = cc != null && cc <= curMs;
    if (closed) { realized += t.realized; closedCount++; }
    if (opened && !closed) actives.push(t);
  }

  // 成本均价线（带实时浮盈，交易所风格）
  let upnl = 0;
  for (const t of actives) {
    const s = t.inst === 'BTC-USDT-SWAP' ? series.btc : series.eth;
    const col = t.side === 'short' ? '#D9383A' : '#0A8F5B';
    const c = candleAt(t.inst, curMs);
    const mark = c ? c[4] : null;
    const pnl = (mark != null && t.qty)
      ? (t.side === 'short' ? (t.open_px - mark) : (mark - t.open_px)) * t.qty : 0;
    const lev = parseFloat(t.lev) || 1;
    const margin = t.qty ? t.open_px * t.qty / lev : null;
    const roi = (margin && margin > 0) ? pnl / margin * 100 : null;
    t._mark = mark; t._pnl = pnl; t._margin = margin; t._roi = roi;
    upnl += pnl;
    if (!focusT) {
      priceLines.push({ series: s, line: s.createPriceLine({
        price: t.open_px, color: col, lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '',
      }) });
    }
  }
  // 单笔回溯：全景同时画开/平仓线；实盘演练按时间无剧透依次出现
  if (focusT) {
    const s = focusT.inst === 'BTC-USDT-SWAP' ? series.btc : series.eth;
    const rev = view === 'play';
    const oc = snap(focusT.open_ts), cc = focusT.close_ts != null ? snap(focusT.close_ts) : null;
    if (!rev || oc <= curMs) {
      priceLines.push({ series: s, line: s.createPriceLine({
        price: focusT.open_px, color: focusT.side === 'short' ? '#D9383A' : '#0A8F5B',
        lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: '开仓',
      }) });
    }
    if (focusT.close_px != null && (!rev || (cc != null && cc <= curMs))) {
      priceLines.push({ series: s, line: s.createPriceLine({
        price: focusT.close_px, color: focusT.realized >= 0 ? '#0A8F5B' : '#D9383A',
        lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '平仓',
      }) });
    }
  }

  curActives = actives;
  renderPosLabels();
  renderNowLine();
  renderMarkers();
  renderAiLayer();
  updateSoloBarState(curMs);

  // 锚点落在「当前这根 K 线之内」即算已生效。
  // 若按 a.ts <= curMs 判，4H 末根 12-06 00:00 永远看不到 01:00 的提现锚点。
  let wd = 0;
  for (const a of T.anchors) if (a.withdraw && a.ts < curMs + BARS[bar]) wd = a.withdraw;

  // 账户权益（未扣提现）= 初始 + 累计已实现 + 浮动盈亏。
  // 刻意不给「账户资产 = 权益 − 提现」：提现时点不可考，中途值会失真到 $449 这种离谱数字。
  const eqNoWd = T.meta.init_capital + realized + upnl;

  drawEquity();

  $('p-equity').textContent = fmtUSD(eqNoWd);
  const mEq = Math.min(idx + 1, eqSeries ? eqSeries.n : 0);
  const st = eqStats(mEq);
  $('acct-sub').innerHTML = st.peak > -Infinity
    ? '峰值 ' + fmtUSD(st.peak) + ' · 最大回撤 <span class="dn">' +
      (st.mdd === 0 ? '0.0%' : fmtPct(st.mdd * 100)) + '</span>（' + bar + '）'
    : '峰值 — · 最大回撤 —';
  $('acct-sub').title = st.mdd < 0
    ? '最大回撤按当前周期 ' + bar + ' 计算：自 ' + fmtUSD(st.ddPeak) + '（' +
      fmtMD(timeline[st.ddFrom]) + '）跌至 ' + fmtUSD(eqSeries.eq[st.ddAt]) + '（' +
      fmtMD(timeline[st.ddAt]) + '）。峰值 ' + fmtUSD(st.peak) + ' 出现在 ' +
      fmtMD(timeline[st.peakAt]) + ' —— 两者不是同一段行情，回撤不是从峰值算的。' +
      '周期越粗，谷底越可能被平滑，回撤数值越小。'
    : '';
  const negN = countNeg(mEq);
  const warn = $('acct-warn');
  warn.hidden = negN === 0;
  if (negN) {
    warn.textContent = '⚠ 模型负值 ' + negN + ' 根';
    warn.title = '模型只按「初始资金 + 15 笔已实现 + 浮动盈亏」推算，未计强平，' +
      '也未计中途追加保证金（他自述「经常加保证金扛单」，但金额与时点无公开记录）。' +
      '已揭示区间内有 ' + negN + ' 根 K 线的权益为负（最低 ' + fmtUSD(eqMin(mEq)) +
      '），属模型假象 —— 现实中仓位会先被强平，不会出现负权益。';
  }
  const rEl = $('p-realized');
  rEl.textContent = fmtUSD(realized);
  rEl.className = realized >= 0 ? 'up' : 'down';
  const uEl = $('p-upnl');
  uEl.textContent = fmtUSD(upnl);
  uEl.className = upnl > 0 ? 'up' : upnl < 0 ? 'down' : '';
  $('p-wd').textContent = fmtUSD(wd);
  $('p-wd').title = '按币coin 快照的累计提现显示。' +
    '已确认两次提现：600 万（11-21 12:06 → 11-23 11:29 空仓窗口）、' +
    '900 万（12-05 07:07 最后一笔平仓之后）。' +
    '存疑：11-20 / 11-21 快照读数为 170 万，与「600 万 + 900 万」口径不符，未证实。';
  $('p-count').textContent = closedCount + ' / ' + T.trades.length;
  // 必须与 closedCount 同口径（都用 snap 后的平仓 K 线），否则会出现「15/15 + 86.67%」
  const winN = T.trades.filter((t) => t.close_ts != null && snap(t.close_ts) <= curMs && t.realized > 0).length;
  $('p-wr').textContent = closedCount ? (winN / closedCount * 100).toFixed(2) + '%' : '—';
  $('p-time').textContent = fmtT(curMs);
  $('clock').textContent = fmtT(curMs);
  $('p-prog').style.width = (idx / (timeline.length - 1) * 100).toFixed(1) + '%';

  if (actives.length) {
    $('pos-empty').style.display = 'none';
    $('pos-body').style.display = 'block';
    $('pos-count').textContent = actives.length + ' 个在场';
    let h = '';
    for (const t of actives) {
      const cls = t._pnl > 0 ? 'up' : t._pnl < 0 ? 'down' : '';
      h += '<div class="poscard">' +
        '<div class="pos-head">' +
          '<span class="coin">' + logoHtml(t.inst) + '</span>' +
          '<span class="pos-sym">' + t.inst.replace('-USDT-SWAP', 'USDT 永续') + '</span>' +
          '<span class="side ' + t.side + '">' + (t.side === 'short' ? '做空' : '做多') + '</span>' +
          '<span class="lev">' + t.lev + '</span>' +
          '<span class="pid">#' + t.id + '</span>' +
        '</div>' +
        '<div class="pos-grid">' +
          '<div><label>持仓数量</label><b>' + (t.qty ? t.qty.toLocaleString() : '未披露') + '</b></div>' +
          '<div><label>保证金(估)</label><b>' + fmtUSD(t._margin) + '</b></div>' +
          '<div><label>开仓均价</label><b class="cost">' + fmtPx(t.open_px) + '</b></div>' +
          '<div><label>标记价格</label><b>' + fmtPx(t._mark) + '</b></div>' +
        '</div>' +
        '<div class="pos-pnl">' +
          '<div><label>' + (t._pnl < 0 ? '浮动亏损' : '浮动盈亏') + '</label><b class="big ' + cls + '">' +
            fmtUSD(t._pnl) + '</b></div>' +
          '<div><label>收益率</label><b class="big ' + cls + '">' + fmtPct(t._roi) + '</b></div>' +
        '</div>' +
        '<div class="pos-foot"><label>最终平仓价</label><span>' + fmtPx(t.close_px) +
          '</span><label>最终已实现</label><span class="' + (t.realized >= 0 ? 'up' : 'down') +
          '">' + fmtUSD(t.realized) + '</span></div>' +
        (t.qty ? '' : '<div class="pos-note">数量未披露 · 浮动盈亏未计入曲线</div>') +
        '</div>';
    }
    $('pos-list').innerHTML = h;
  } else {
    $('pos-empty').style.display = 'block';
    $('pos-body').style.display = 'none';
    $('pos-list').innerHTML = '';
    $('pos-count').textContent = '0 个在场';
  }

  updateHeaderReadout('btc', 'BTC-USDT-SWAP', hoverMs.btc != null ? hoverMs.btc : curMs, hoverMs.btc != null);
  updateHeaderReadout('eth', 'ETH-USDT-SWAP', hoverMs.eth != null ? hoverMs.eth : curMs, hoverMs.eth != null);
  const bA = actives.filter((t) => t.inst === 'BTC-USDT-SWAP');
  const eA = actives.filter((t) => t.inst === 'ETH-USDT-SWAP');
  const bb = $('btc-badge'), eb = $('eth-badge');
  bb.textContent = bA.length ? bA.map((t) => (t.side === 'short' ? '空' : '多') + '#' + t.id).join(' ') : '空仓';
  bb.className = 'pos-badge' + (bA.length ? ' ' + bA[0].side : '');
  eb.textContent = eA.length ? eA.map((t) => (t.side === 'short' ? '空' : '多') + '#' + t.id).join(' ') : '空仓';
  eb.className = 'pos-badge' + (eA.length ? ' ' + eA[0].side : '');

  document.querySelectorAll('.tr').forEach((el) => {
    const id = +el.dataset.id;
    const t = T.trades.find((x) => x.id === id);
    el.classList.toggle('active', !!focusT && focusT.id === id);
    el.classList.toggle('done', t.close_ts != null && t.close_ts <= curMs);
  });

  $('seek').value = Math.round(idx / (timeline.length - 1) * 100);
  updateModeHint();
}

/* ---------- 视野 ---------- */
function applyView() {
  const w = $('chart-btc').clientWidth || 900;
  for (const c of [charts.btc, charts.eth]) {
    if (!c) continue;
    try {
      if (view === 'all') {
        if (focus) {
          c.timeScale().applyOptions({ rightOffset: 4 });
          // 逻辑坐标范围可为贴近时间轴末端的交易（如 12-05 平仓单）保留右侧呼吸空间
          const extraR = focus.zoomTo >= timeline.length - 1 ? 6 : 2;
          c.timeScale().setVisibleLogicalRange({
            from: focus.zoomFrom, to: focus.zoomTo + extraR,
          });
        } else {
          c.timeScale().applyOptions({ rightOffset: 0 });
          c.timeScale().fitContent();
        }
      } else {
        // 实时播放：单笔演练用特写视野（~72根宽、右留10根），全局回放用宽视野
        const winBars = focusT ? (SOLO_WIN[bar] || 72) : WINDOW[bar];
        const ro = focusT ? 10 : 8;
        c.timeScale().applyOptions({ barSpacing: Math.max(focusT ? 4 : 2.5, w / winBars), rightOffset: ro });
        c.timeScale().scrollToRealTime();
      }
    } catch (e) {}
  }
  syncRsiRanges();
  syncOverlay();
  updateDensityNote();
}

/* 库把 K 线间距下限锁在 0.5px/根：周期太密时全景装不下全部 K 线，必须明说。
 * 用纯几何判定（绘图区宽度 / 最小间距），不依赖库返回的可见范围（setData 后会读到旧值）。 */
function updateDensityNote() {
  const el = $('dense'), box = $('ov-btc');
  if (!el || !box) return;
  const maxBars = Math.floor(box.clientWidth / MIN_BAR_PX);
  if (view !== 'all' || focusT || timeline.length <= maxBars) { el.hidden = true; return; }
  const days = (maxBars * BARS[bar] / 86400000).toFixed(1);
  const NAME = { '15m': '15分', '30m': '30分', '1H': '1小时', '4H': '4小时' };
  // 只建议「比当前更粗、且在当前视口装得下」的周期（原来硬编码会建议切到当前周期）
  const ok = ['15m', '30m', '1H', '4H'].filter((b) => BARS[b] > BARS[bar] &&
    K.klines[b]['BTC-USDT-SWAP'].length <= maxBars);
  el.hidden = false;
  el.textContent = '⚠ ' + bar + ' 太密（K 线渲染下限 ' + MIN_BAR_PX + 'px/根），全景只能显示最近 ' +
    days + ' 天' + (ok.length ? '；看全 38 天请用 ' + ok.map((b) => NAME[b]).join(' / ') : '');
}

function updateModeHint() {
  if (focusT) {
    const pre = SOLO_PRE[bar] || 16;
    $('modehint').textContent = view === 'play'
      ? '单笔实盘演练 #' + focusT.id + '：从开仓前 ' + pre + ' 根(' + bar + ')无剧透逐根推进；点「看全段」恢复完整图'
      : '单笔回溯 #' + focusT.id + '：点「▶ 演练本单」可从开仓前 ' + pre + ' 根重演开平仓全过程';
    return;
  }
  const n = document.querySelectorAll('.mk:not(.leg)').length;
  const ln = document.querySelectorAll('.mk.leg').length;
  $('modehint').textContent = view === 'all'
    ? '全景：全部 K 线 + 买卖点（' + n + ' / 30' + (ln ? ' · 逐腿 ' + ln : '') + '），可拖动/滚轮缩放'
    : '实时播放：K 线一根根冒出来，买卖点随时间出现，视图自动跟随最新一根';
}

/* ---------- 聚焦某一笔 ---------- */
function recomputeFocus() {
  if (!focusT) { focus = null; range = null; return; }
  const t = focusT;
  const a = idxOfMs(snap(t.open_ts));
  const b = t.close_ts != null ? idxOfMs(snap(t.close_ts)) : timeline.length - 1;
  // 短单静态全景至少留出左右各 24 根上下文；实时演练按周期自适应前置/后置根数
  const pad = Math.max(24, Math.round((b - a) * 0.38));
  const pre = SOLO_PRE[bar] || 16;
  const post = SOLO_POST[bar] || 10;
  focus = {
    id: t.id,
    openIdx: a,
    closeIdx: b,
    preBars: pre,
    postBars: post,
    zoomFrom: Math.max(0, a - pad),
    zoomTo: Math.min(timeline.length - 1, b + pad),
    playFrom: Math.max(0, a - pre),
    playTo: Math.min(timeline.length - 1, b + post),
  };
  range = { from: focus.playFrom, to: focus.playTo };
}

/* 图上 AI 裸 K 推演标注层：成交量分隔区 + 阻力/支撑色带 + 止损参考线 + 关键信号 K 线引导气泡 */
function renderAiLayer() {
  for (const [key, inst] of [['btc', 'BTC-USDT-SWAP'], ['eth', 'ETH-USDT-SWAP']]) {
    const box = $('ai-' + key);
    const c = charts[key], s = series[key];
    if (!box || !c || !s) continue;
    const volChrome = (V && indOn.vol) ? '<div class="ai-vol-sep"></div>' : '';
    const rev = (focusT && focusT.inst === inst && AI && AI.reviews) ? AI.reviews[String(focusT.id)] : null;
    if (!rev || !showAiOverlay) {
      box.innerHTML = volChrome;
      continue;
    }
    const W = box.clientWidth, H = box.clientHeight;
    if (W <= 0 || H <= 0) { box.innerHTML = ''; continue; }

    let h = volChrome;
    const maxY = indOn.vol ? H * 0.77 : H * 0.94;  // 开启成交量时严格避让底部 21.5% 副图
    const placedC = [];     // 统一碰撞注册表：左侧标签 + 买/卖标记 + AI 引导气泡
    const leftTagYs = [];
    // 0. 读取已渲染的买/卖标记位置，让引导气泡自动避让
    const mkBox = $('mk-' + key);
    if (mkBox) {
      mkBox.querySelectorAll('.mk').forEach((m) => {
        const mx = parseFloat(m.style.left), my = parseFloat(m.style.top);
        if (isFinite(mx) && isFinite(my)) {
          const mw = m.classList.contains('wide') ? 94 : 34;
          placedC.push({ x: mx, y: my, w: mw, h: 24 });
        }
      });
    }
    // 1. 支撑 / 阻力 / 互换色带
    for (const z of (rev.zones || [])) {
      let y1 = null, y2 = null;
      try { y1 = s.priceToCoordinate(z.hi); y2 = s.priceToCoordinate(z.lo); } catch (e) {}
      if (y1 == null || y2 == null || !isFinite(y1) || !isFinite(y2)) continue;
      let top = Math.min(y1, y2), bot = Math.max(y1, y2);
      if (bot < 0 || top > maxY) continue;
      if (bot - top < 16) {
        const mid = (top + bot) / 2;
        top = mid - 8; bot = mid + 8;
      }
      top = Math.max(2, top);
      bot = Math.min(maxY, bot);
      const zH = Math.max(14, bot - top);
      const zMid = top + zH / 2;
      leftTagYs.push(zMid);
      const zw = Math.min(270, z.label.length * 8.5 + 20);
      placedC.push({ x: 8 + zw / 2, y: zMid, w: zw, h: 20 });
      h += '<div class="ai-zone ' + z.type + '" style="top:' + top.toFixed(1) + 'px;height:' +
           zH.toFixed(1) + 'px"><span class="ai-ztag">' + z.label + '</span></div>';
    }
    // 2. 隐含止损参考虚线（自动避让左侧色带标签，绝不叠字）
    for (const ln of (rev.lines || [])) {
      let y = null;
      try { y = s.priceToCoordinate(ln.px); } catch (e) {}
      if (y == null || !isFinite(y) || y < 8 || y > maxY) continue;
      let tagCenter = y - 2;
      for (const zy of leftTagYs) {
        if (Math.abs(tagCenter - zy) < 20) {
          tagCenter = y <= zy ? Math.max(12, zy - 21) : Math.min(maxY - 12, zy + 21);
        }
      }
      const tagTopRel = (tagCenter - 9) - y;
      const slw = Math.min(220, ln.label.length * 8.5 + 20);
      placedC.push({ x: 8 + slw / 2, y: tagCenter, w: slw, h: 20 });
      h += '<div class="ai-slline" style="top:' + y.toFixed(1) + 'px"><span class="ai-sltag" style="top:' +
           tagTopRel.toFixed(1) + 'px">' + ln.label + '</span></div>';
    }
    // 3. 关键裸 K 形态引导气泡（单笔实盘演练时无剧透按时间逐一浮现）
    let svgLines = '';
    const soloPlay = !!(focusT && view === 'play');
    const curMs = timeline[idx];
    for (const co of (rev.callouts || [])) {
      if (soloPlay && snap(co.ts) > curMs) continue;
      let ax = null, ay = null;
      try { ax = c.timeScale().timeToCoordinate(toSec(snap(co.ts))); } catch (e) {}
      try { ay = s.priceToCoordinate(co.px); } catch (e) {}
      if (ax == null || ay == null || !isFinite(ax) || !isFinite(ay)) continue;
      if (ax < 10 || ax > W - 10 || ay < 6 || ay > maxY) continue;
      const bw = Math.min(250, co.txt.length * 9 + 24);
      const bh = 24;
      let lx = Math.max(bw / 2 + 8, Math.min(W - bw / 2 - 8, ax + (co.dx || 0)));
      let ly = Math.max(16, Math.min(maxY - bh / 2 - 4, ay + (co.dy || (co.pos === 'above' ? -36 : 36))));
      const collides = (tx, ty) => placedC.some((p) =>
        Math.abs(p.x - tx) < (p.w + bw) * 0.48 && Math.abs(p.y - ty) < ((p.h || bh) + bh) * 0.5 + 3
      );
      if (collides(lx, ly)) {
        const dirY = co.pos === 'above' ? -1 : 1;
        const cands = [
          [lx, ly + dirY * 26], [lx, ly - dirY * 26],
          [lx + 80, ly], [lx - 80, ly],
          [lx + 90, ly + dirY * 26], [lx - 90, ly + dirY * 26],
          [lx, ly + dirY * 52], [lx, ly - dirY * 52],
        ];
        for (const [cx, cy] of cands) {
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
           'px;top:' + ly.toFixed(1) + 'px">' + co.txt + '</div>';
    }
    if (svgLines) {
      h = '<svg class="ai-svg" viewBox="0 0 ' + W + ' ' + H + '">' + svgLines + '</svg>' + h;
    }
    box.innerHTML = h;
  }
}

/* 切换 K 线周期工具函数（供工具栏按钮与 AI 卡片「切 15m 看形态」共用） */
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
  $('bar-label2').textContent = targetBar;
  render();
  applyView();
  if (focusT) renderSoloDetail(focusT);
  requestAnimationFrame(() => { fitCharts(); applyView(); syncRsiRanges(); renderMarkers(); renderNowLine(); renderAiLayer(); });
  setTimeout(() => { syncRsiRanges(); renderMarkers(); renderAiLayer(); }, 120);
}

/* 单笔回溯：右侧上方双 Tab（AI 裸 K 推演 + 交割单与逐腿明细，零遮挡左侧 K 线） */
function renderSoloDetail(t) {
  const el = $('solodetail');
  if (!el) return;
  if (!t) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  const rev = (AI && AI.reviews) ? AI.reviews[String(t.id)] : null;
  if (!rev && soloTab === 'ai') soloTab = 'legs';

  const legs = t.legs || [];
  const st = t.legs_status || 'none';
  const badge = st === 'complete'
    ? '<span class="legok">完整逐腿 ' + legs.length + ' 条</span>'
    : (st === 'partial'
      ? '<span class="legwarn">部分腿 ' + legs.length + ' 条（非全量）</span>'
      : '<span class="legwarn">该笔无逐腿数据</span>');

  let tabsHtml = '';
  if (rev) {
    tabsHtml = '<div class="sd-tabs">' +
      '<button class="sd-tab' + (soloTab === 'ai' ? ' on' : '') + '" data-sdtab="ai">🧠 AI 裸K推演</button>' +
      '<button class="sd-tab' + (soloTab === 'legs' ? ' on' : '') + '" data-sdtab="legs">📋 交割单 (' + legs.length + ')</button>' +
      '<button class="solo-ai-btn' + (showAiOverlay ? ' on' : '') + '" id="solo-ai-toggle" title="开关图上 AI 阻力/支撑带与关键裸K标注">图上线</button>' +
      '</div>';
  }

  let bodyHtml = '';
  if (rev && soloTab === 'ai') {
    const barHint = (rev.best_bar && rev.best_bar !== bar)
      ? '<button class="ai-barbtn" id="ai-switch-bar" data-bar="' + rev.best_bar + '">🔎 切 ' + rev.best_bar + ' 看形态</button>'
      : '';
    const pnlCls = t.realized >= 0 ? 'up' : 'down';
    const pnlSign = t.realized > 0 ? '+' : '';
    const posStr = t.inst.replace('-USDT-SWAP', '') + ' ' + (t.side === 'short' ? '做空' : '做多') + ' ' +
      t.lev + ' · ' + (t.qty ? t.qty.toLocaleString('en-US') + '张' : '数量未披露');
    const roiTxt = fmtPct(roiOf(t));
    const recapHtml =
      '<div class="ai-recap">' +
        '<div class="ai-rc"><label>仓位规模</label><b>' + posStr + '</b></div>' +
        '<div class="ai-rc"><label>总盈利 / 收益率</label><b class="' + pnlCls + '">' +
          pnlSign + fmtUSD(t.realized) + ' (' + roiTxt + ')</b></div>' +
        '<div class="ai-rc"><label>入场点位</label><b>' + fmtMD(t.open_ts) + ' @ ' + fmtPx(t.open_px) + '</b></div>' +
        '<div class="ai-rc"><label>出场点位 (' + (CONF[t.close_conf] || t.close_conf) + ')</label><b>' +
          (t.close_ts != null ? fmtMD(t.close_ts) + ' @ ' + fmtPx(t.close_px) : '待考') + '</b></div>' +
      '</div>';
    bodyHtml = '<div class="ai-card">' +
      '<div class="ai-toprow"><span class="ai-setup">' + rev.setup_tag + '</span>' + barHint + '</div>' +
      recapHtml +
      '<div class="ai-sec"><div class="ai-sec-t">开仓依据（裸 K 形态 + 成交量）</div><ul class="ai-ul">' +
        rev.entry_points.map((x) => '<li>' + x + '</li>').join('') +
      '</ul></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">止盈 / 隐含止损推演</div><ul class="ai-ul">' +
        rev.exit_sl.map((x) => '<li>' + x + '</li>').join('') +
      '</ul></div>' +
      '<div class="ai-sec"><div class="ai-sec-t">当时宏观与资金背景</div><div class="ai-macro">' + rev.macro + '</div></div>' +
      '<div class="ai-rules">' +
        rev.rules.map((r) => '<span class="ai-pill ' + (r.ok ? 'ok' : 'warn') + '">' + (r.ok ? '✅ ' : '⚠️ ') + r.txt + '</span>').join('') +
      '</div>' +
      '<div class="ai-foot">口径：' + rev.confidence_note + ' · ' + (AI.disclaimer || '') + '</div>' +
      '</div>';
  } else {
    const kvs = [];
    if (t.fee_usd != null) kvs.push(['手续费', '-$' + t.fee_usd.toLocaleString('en-US'), 'fee']);
    if (t.margin_wan != null) kvs.push(['保证金', t.margin_wan.toLocaleString('en-US') + ' 万U', '']);
    if (t.pos_value_wan != null) kvs.push(['持仓价值', t.pos_value_wan.toLocaleString('en-US') + ' 万U', '']);
    if (t.max_qty != null) kvs.push(['最大持仓', t.max_qty.toLocaleString('en-US') + ' 张', '']);
    if (t.hold_str) kvs.push(['持仓时长', t.hold_str, '']);
    let gridHtml = '';
    if (kvs.length) {
      gridHtml = '<div class="sd-grid">' + kvs.map(([k, v, cls]) =>
        '<div class="sd-kv"><label>' + k + '</label><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>'
      ).join('') + '</div>';
    }
    let legsHtml = '';
    if (legs.length) {
      legsHtml = '<div class="sd-legs-wrap"><div class="sd-legs-h"><span>逐腿操作记录（交割单）</span><span>时间 / 方向 / 数量 / 均价</span></div>';
      for (const lg of legs) {
        const isOpen = lg.side === 'open';
        const b = t.side === 'short' ? !isOpen : isOpen;
        legsHtml += '<div class="sd-leg">' +
          '<span class="tm">' + fmtMD(lg.ts) + '</span>' +
          '<span class="ac ' + (b ? 'b' : 's') + (isOpen ? '' : ' hollow') + '">' + (b ? '买' : '卖') + '</span>' +
          '<span class="sz">' + lg.size.toLocaleString('en-US') + '</span>' +
          '<span class="px">@' + fmtPx(lg.px) + '</span></div>';
      }
      legsHtml += '</div>';
    } else {
      legsHtml = '<div class="sd-legs-wrap"><div class="sd-empty">该笔交易暂无公开逐腿交割明细（仅保留仓位级开/平仓均价）</div></div>';
    }
    bodyHtml = gridHtml + legsHtml;
  }

  el.hidden = false;
  el.innerHTML = (rev ? tabsHtml : '<div class="sd-head"><span>#' + t.id + ' 交割单与逐腿</span>' + badge + '</div>') + bodyHtml;
  el.querySelectorAll('.sd-tab').forEach((btn) => {
    btn.onclick = () => { soloTab = btn.dataset.sdtab; renderSoloDetail(t); };
  });
  const aiBtn = $('solo-ai-toggle');
  if (aiBtn) aiBtn.onclick = () => {
    showAiOverlay = !showAiOverlay;
    aiBtn.classList.toggle('on', showAiOverlay);
    renderAiLayer();
  };
  const sw = $('ai-switch-bar');
  if (sw) sw.onclick = () => switchBar(sw.dataset.bar);
}

/* 单笔回溯：只留这一笔的图与上方独立摘要栏，永不遮挡 K 线 */
function applySolo() {
  const L = document.querySelector('.left');
  const R = document.querySelector('.right');
  const barEl = $('solobar');
  if (!L || !R) return;
  const t = focusT;
  L.classList.toggle('solomode', !!t);
  R.classList.toggle('solomode', !!t);
  if (t) L.dataset.solo = t.inst === 'BTC-USDT-SWAP' ? 'btc' : 'eth';
  else delete L.dataset.solo;

  if (barEl) {
    if (!t) {
      barEl.hidden = true;
      barEl.innerHTML = '';
    } else {
      const ob = orderSide(t, false) === 'B';
      const cb = t.close_ts != null ? orderSide(t, true) === 'B' : null;
      barEl.hidden = false;
      barEl.innerHTML =
        '<div class="solo-id">' +
          '<span class="coin">' + logoHtml(t.inst) + '</span>' +
          '<b>#' + t.id + '</b>' +
          '<span>' + t.inst.replace('-USDT-SWAP', '') + '</span>' +
          '<span class="side ' + t.side + '">' + (t.side === 'short' ? '空' : '多') + '</span>' +
          '<span class="lev">' + t.lev + '</span>' +
          '<span class="qty">' + (t.qty ? t.qty.toLocaleString() + '张' : '量未披露') + '</span>' +
          '<span class="conf ' + t.close_conf + '">' + (CONF[t.close_conf] || t.close_conf) + '</span>' +
        '</div>' +
        '<div class="solo-pts">' +
          '<span class="solo-pt"><span class="k">开</span>' +
            '<span class="v">' + fmtMD(t.open_ts) + ' @' + fmtPx(t.open_px) + '</span></span>' +
          (t.close_ts != null
            ? '<span class="solo-pt"><span class="k">平</span>' +
              '<span class="v">' + fmtMD(t.close_ts) + ' @' + fmtPx(t.close_px) + '</span></span>'
            : '<span class="solo-pt"><span class="k">平</span><span class="v">待考</span></span>') +
        '</div>' +
        '<div class="solo-pnl ' + (t.realized >= 0 ? 'up' : 'down') + '" id="solo-pnl">' +
          '<span class="k">盈利</span><b>' + fmtUSD(t.realized) + '</b>' +
          '<span class="p">' + fmtPct(roiOf(t)) + '</span>' +
        '</div>' +
        '<div class="solo-acts">' +
          '<button class="solo-play" id="solo-play" title="从开仓前自动预留 K 线开始无剧透实盘演练">▶ 演练本单</button>' +
          '<button class="solo-x" id="solo-full" hidden title="退出实时演练，查看本单完整 K 线">▦ 全段</button>' +
          '<button class="solo-x" id="solo-close" title="返回全景双图">✕ 全景</button>' +
        '</div>';
      const playBtn = $('solo-play');
      if (playBtn) playBtn.onclick = () => {
        if (view === 'play' && playing) { stop(); updateSoloBarState(timeline[idx]); }
        else startSoloReplay();
      };
      const fullBtn = $('solo-full');
      if (fullBtn) fullBtn.onclick = () => exitSoloReplay();
      const closeBtn = $('solo-close');
      if (closeBtn) closeBtn.onclick = () => { stop(); clearFocus(); buildSeekMarks(); render(); applyView(); };
      updateSoloBarState(timeline[idx]);
    }
  }
  renderSoloDetail(t);
  fitCharts();      // 隐藏/恢复图表后尺寸会变，必须重新量一次
}

/* 同步单笔顶部栏状态：实时浮盈 / 开仓倒计时 / 演练按钮文案 */
function updateSoloBarState(curMs) {
  if (!focusT || !focus) return;
  const pnlEl = $('solo-pnl');
  const playBtn = $('solo-play');
  const fullBtn = $('solo-full');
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
  if (!soloPlay) {
    pnlEl.className = 'solo-pnl ' + (t.realized >= 0 ? 'up' : 'down');
    pnlEl.innerHTML = '<span class="k">盈利</span><b>' + fmtUSD(t.realized) + '</b><span class="p">' + fmtPct(roiOf(t)) + '</span>';
    return;
  }
  const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : null;
  if (curMs < oc) {
    const left = Math.max(1, focus.openIdx - idx);
    pnlEl.className = 'solo-pnl pre';
    pnlEl.innerHTML = '<span class="k">开仓铺垫</span><b class="pre">距开仓 ' + left + ' 根</b>';
  } else if (cc == null || curMs < cc) {
    const c = candleAt(t.inst, curMs);
    const mark = c ? c[4] : t.open_px;
    const lev = parseFloat(t.lev) || 1;
    // 若有完整逐腿记录，按截至当前 K 线的真实持仓数量与加权开仓均价算实时浮盈，避免多腿/做T单初期失真
    let curQty = t.qty || 0, avgPx = t.open_px, partRealized = 0;
    if (t.legs_status === 'complete' && t.legs && t.legs.length) {
      let q = 0, cost = 0, real = 0;
      for (const lg of t.legs) {
        if (lg.ts == null || snap(lg.ts) > curMs) continue;
        if (lg.side === 'open') {
          cost += lg.size * lg.px;
          q += lg.size;
        } else if (q > 0) {
          const a = cost / q;
          const dq = Math.min(q, lg.size);
          real += (t.side === 'short' ? (a - lg.px) : (lg.px - a)) * dq;
          q -= dq;
          cost = q > 0 ? a * q : 0;
        }
      }
      if (q > 0) { curQty = q; avgPx = cost / q; partRealized = real; }
    }
    const diff = t.side === 'short' ? (avgPx - mark) : (mark - avgPx);
    const upnl = curQty ? (diff * curQty + partRealized) : 0;
    const margin = curQty ? (avgPx * curQty / lev) : 0;
    const pct = margin > 0 ? (upnl / margin * 100) : ((diff / avgPx) * lev * 100);
    const cls = (curQty ? upnl : diff) > 0 ? 'up' : ((curQty ? upnl : diff) < 0 ? 'down' : '');
    if (curQty) {
      pnlEl.className = 'solo-pnl ' + cls;
      pnlEl.innerHTML = '<span class="k">实时浮盈</span><b>' + fmtUSD(upnl) + '</b><span class="p">' + fmtPct(pct) + '</span>';
    } else {
      pnlEl.className = 'solo-pnl ' + cls;
      pnlEl.innerHTML = '<span class="k">持仓中</span><b>' + fmtPct(pct) + '</b>';
    }
  } else {
    pnlEl.className = 'solo-pnl ' + (t.realized >= 0 ? 'up' : 'down');
    pnlEl.innerHTML = '<span class="k">已落袋</span><b>' + fmtUSD(t.realized) + '</b><span class="p">' + fmtPct(roiOf(t)) + '</span>';
  }
}

/* 启动/继续/重播单笔实盘演练（从开仓前 N 根自适应起跑，无剧透推进） */
function startSoloReplay() {
  if (!focusT || !focus) return;
  const freshStart = view !== 'play' || idx < focus.playFrom || idx >= focus.playTo;
  if (view !== 'play') {
    view = 'play';
    document.querySelectorAll('.viewbtn').forEach((x) =>
      x.classList.toggle('on', x.dataset.view === 'play'));
  }
  if (freshStart) {
    idx = focus.playFrom;
    anchorMs = timeline[idx];
    dataKey = '';
    seenMk.clear();
    fired.clear();
  }
  render();
  applyView();
  play();
  updateSoloBarState(timeline[idx]);
}

/* 退出单笔演练，回到本单完整静态复盘视图 */
function exitSoloReplay() {
  if (!focusT || !focus) return;
  stop();
  view = 'all';
  document.querySelectorAll('.viewbtn').forEach((x) =>
    x.classList.toggle('on', x.dataset.view === 'all'));
  idx = focus.openIdx;
  anchorMs = timeline[idx];
  dataKey = '';
  seenMk.clear();
  fired.clear();
  render();
  applyView();
  requestAnimationFrame(() => { fitCharts(); applyView(); syncRsiRanges(); renderMarkers(); renderNowLine(); renderAiLayer(); });
}

function updateFocusChip() {
  const el = $('focus');
  $('btn-fit').classList.toggle('on', !!focusT);
  if (!focusT) { el.hidden = true; applySolo(); return; }
  el.hidden = false;
  $('focus-txt').textContent = '回溯 #' + focusT.id + ' ' +
    focusT.inst.replace('-USDT-SWAP', '') + ' ' +
    (focusT.side === 'short' ? '空' : '多') + ' ' + focusT.lev;
  applySolo();
}

function clearFocus() {
  focusT = null;
  recomputeFocus();
  updateFocusChip();
}

function jumpToTrade(t) {
  stop();
  // 若当前处于「实时播放」模式，点击单笔交易需切回「全景」以加载完整持仓 K 线与平仓点
  if (view !== 'all') {
    view = 'all';
    document.querySelectorAll('.viewbtn').forEach((x) =>
      x.classList.toggle('on', x.dataset.view === 'all'));
    dataKey = '';
    seenMk.clear();
  }
  focusT = t;
  soloTab = (AI && AI.reviews && AI.reviews[String(t.id)]) ? 'ai' : 'legs';
  recomputeFocus();
  idx = focus.openIdx;
  anchorMs = timeline[idx];
  fired.clear();
  updateFocusChip();
  render();
  applyView();
  // 下一帧再校准一次叠加层坐标，避免刚展开单图高度时的 1 帧偏移
  requestAnimationFrame(() => { fitCharts(); applyView(); syncRsiRanges(); renderMarkers(); renderNowLine(); renderAiLayer(); });
  // 窄屏端交易列表在图表下方，点选后自动滚动回单笔信息栏与 K 线图
  if (window.innerWidth <= 1180) {
    const sb = $('solobar');
    if (sb) sb.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* ---------- 播放 ---------- */
function step() {
  const maxIdx = range ? range.to : timeline.length - 1;
  if (idx >= maxIdx) { stop(); return; }
  idx = Math.min(idx + 1, maxIdx);
  anchorMs = timeline[idx];
  fireSoundsAt(timeline[idx]);
  render();
  if (view === 'play') applyView();
}

/* 回放推进到 ms 时，触发该时刻的开/平仓音效（单笔演练时仅触发本单，避免串音） */
function fireSoundsAt(ms) {
  const list = focusT ? [focusT] : T.trades;
  for (const t of list) {
    const oc = snap(t.open_ts), cc = t.close_ts != null ? snap(t.close_ts) : null;
    if (oc === ms && !fired.has('o' + t.id)) {
      fired.add('o' + t.id);
      if (soundOn) (orderSide(t, false) === 'B' ? SFX.buy : SFX.sell)();
      flashBadge(t, false);
    }
    if (cc === ms && !fired.has('c' + t.id)) {
      fired.add('c' + t.id);
      if (soundOn) (t.realized >= 0 ? SFX.win : SFX.lose)();
      flashBadge(t, true);
    }
  }
}

/* 图上闪一下提示 */
function flashBadge(t, isClose) {
  const box = $('flash');
  if (!box) return;
  const el = document.createElement('div');
  const good = isClose ? t.realized >= 0 : null;
  el.className = 'flash-item ' +
    (good === null ? (orderSide(t, false) === 'B' ? 'b' : 's') : (good ? 'w' : 'l'));
  el.innerHTML = isClose
    ? (orderSide(t, true) === 'B' ? 'B' : 'S') + ' #' + t.id + ' 平仓 ' + fmtUSD(t.realized)
    : (orderSide(t, false) === 'B' ? 'B' : 'S') + ' #' + t.id +
      (t.side === 'short' ? ' 开空 ' : ' 开多 ') + (t.qty || '') + ' @' + fmtPx(t.open_px);
  box.appendChild(el);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  setTimeout(() => { try { el.remove(); } catch (e) {} }, 2600);
}

function play() {
  if (playing) return;
  const maxIdx = range ? range.to : timeline.length - 1;
  if (idx >= maxIdx) {
    idx = range ? range.from : 0;
    fired.clear();          // 重播必须清去重集合，否则第二遍音效与闪提示全都不触发
  }
  // 聚焦某笔时 idx 正好停在开仓那根，step() 是先 ++ 再触发，所以这里补一次
  fireSoundsAt(timeline[idx]);
  playing = true;
  $('btn-play').textContent = '⏸ 暂停';
  $('live-dot').classList.add('on');
  timer = setInterval(step, Math.max(16, 1000 / speed));
}
function stop() {
  playing = false;
  if (timer) { clearInterval(timer); timer = null; }
  $('btn-play').textContent = '▶ 播放';
  $('live-dot').classList.remove('on');
  if (focusT) updateSoloBarState(timeline[idx]);
}
function seekToIdx(i) {
  idx = Math.max(0, Math.min(i, timeline.length - 1));
  anchorMs = timeline[idx];
  fired.clear();
  render();
  if (view === 'play') applyView();
}
function idxOfMs(ms) {
  let lo = 0, hi = timeline.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (timeline[m] <= ms) lo = m; else hi = m - 1; }
  return lo;
}

/* ---------- 列表 ---------- */
function buildTrades() {
  const box = $('trades');
  box.innerHTML = '';
  for (const t of T.trades.slice().sort((a, b) => a.open_ts - b.open_ts)) {
    const d = document.createElement('div');
    d.className = 'tr ' + (t.realized >= 0 ? 'win' : 'lose');
    d.dataset.id = t.id;
    const cd = t.close_ts ? fmtMD(t.close_ts) : '待考';
    d.innerHTML =
      '<span class="n">' + t.id + '</span>' +
      '<span class="m"><span class="l1">' + t.inst.replace('-USDT-SWAP', '') + ' ' +
        (t.side === 'short' ? '空' : '多') + ' ' + t.lev +
        '<span class="conf ' + t.close_conf + '">' + (CONF[t.close_conf] || t.close_conf) +
        '</span></span>' +
        '<span class="l2">' + fmtMD(t.open_ts) + ' → ' + cd + '</span></span>' +
      '<span class="v" title="币coin 展示收益率 ' + t.roi + '；本页按已实现收益÷保证金重算">' +
        '<b>' + fmtUSD(t.realized) + '</b><small>' + fmtPct(roiOf(t)) + '</small></span>';
    d.onclick = () => jumpToTrade(t);
    box.appendChild(d);
  }
}

function buildSeekMarks() {
  const box = $('seek-marks');
  box.innerHTML = '';
  const span = timeline[timeline.length - 1] - timeline[0];
  for (const t of T.trades) {
    const i = document.createElement('i');
    i.className = (t.realized >= 0 ? 'win' : 'lose') + (focusT && focusT.id === t.id ? ' on' : '');
    i.dataset.id = t.id;
    i.style.left = ((t.open_ts - timeline[0]) / span * 100) + '%';
    i.title = '#' + t.id + ' ' + fmtT(t.open_ts);
    i.onclick = () => jumpToTrade(t);
    box.appendChild(i);
  }
}

/* ---------- 十字光标悬浮提示 ---------- */
function tipHtml(t, isClose, lg) {
  const head = '<b>#' + t.id + '</b> ' + t.inst.replace('-USDT-SWAP', '') + ' ' +
    (t.side === 'short' ? '做空' : '做多') + ' ' + t.lev;
  if (lg) {
    const isOpen = lg.side === 'open';
    const act = (t.side === 'short' ? !isOpen : isOpen) ? '买入' : '卖出';
    return head + ' · <b>逐腿(' + (isOpen ? '开仓/加仓' : '平仓/减仓') + ')</b><br>' +
      fmtT(lg.ts) + '<br>' + act + ' ' + lg.size.toLocaleString('en-US') + ' @ ' + fmtPx(lg.px);
  }
  if (!isClose) {
    const lev = parseFloat(t.lev) || 1;
    return head + ' · <b>开仓</b><br>' + fmtT(t.open_ts) + ' @ ' + fmtPx(t.open_px) +
      '<br>数量 ' + (t.qty ? t.qty.toLocaleString() : '<i>未披露</i>') +
      (t.qty ? ' · 保证金(估) ' + fmtUSD(t.open_px * t.qty / lev) : '');
  }
  const cls = t.realized >= 0 ? 'pos' : 'neg';
  return head + ' · <b>平仓</b> <i>(' + (CONF[t.close_conf] || t.close_conf) + ')</i><br>' +
    fmtT(t.close_ts) + ' @ ' + fmtPx(t.close_px) + '<br>已实现 <span class="' + cls + '">' +
    fmtUSD(t.realized) + ' (' + fmtPct(roiOf(t)) + ')</span>' +
    (t.roi !== fmtPct(roiOf(t)) ? '<br><i>币coin 展示 ' + t.roi + '</i>' : '');
}

function bindTips() {
  for (const [key, inst] of [['btc', 'BTC-USDT-SWAP'], ['eth', 'ETH-USDT-SWAP']]) {
    charts[key].subscribeCrosshairMove((param) => {
      const tip = $('tip-' + key);
      if (!param || param.time == null || !param.point) {
        hoverMs[key] = null;
        if (timeline.length) updateHeaderReadout(key, inst, timeline[idx], false);
        if (tip) tip.style.display = 'none';
        hlMarkers(key, null);
        return;
      }
      const ms = fromSec(param.time);
      hoverMs[key] = ms;
      updateHeaderReadout(key, inst, ms, true);
      if (!tip) return;
      // 精确命中优先；否则就近吸附——全景下一根 K 线可能只有 1px 宽，要求精确命中没法用
      const c = charts[key], px = param.point.x;
      let hits = [], exactAny = false;
      for (const m of markers[inst]) {
        let mx = null;
        try { mx = c.timeScale().timeToCoordinate(m.time); } catch (e) {}
        if (mx == null || !isFinite(mx)) continue;
        const d = Math.abs(mx - px);
        const ex = m.time === param.time;
        if (ex) exactAny = true;
        if (ex || d <= NEAR_PX) hits.push({ t: m.t, isClose: m.isClose, lg: m.lg || null, ex: ex, time: m.time, d: d });
      }
      if (exactAny) {
        hits = hits.filter((h) => h.ex);
      } else if (hits.length) {
        const best = Math.min.apply(null, hits.map((h) => h.d));
        hits = hits.filter((h) => h.d <= best + 1);
      }
      hlMarkers(key, hits.map((h) => h.time));
      if (!hits.length) { tip.style.display = 'none'; return; }
      const vb = volAt(inst, ms);
      const volLine = vb ? '<hr><i>当根成交额 ' + fmtVolUSDT(vb.v) + '（' + vb.r.toFixed(2) + '× 均量）</i>' : '';
      tip.innerHTML = hits.map((h) => tipHtml(h.t, h.isClose, h.lg)).join('<hr>') + volLine;
      tip.style.display = 'block';
      const wrap = $('chart-' + key).parentElement;
      const W = wrap.clientWidth, H = wrap.clientHeight;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = param.point.x + 16, top = param.point.y + 16;
      if (left + tw > W - 4) left = param.point.x - tw - 16;
      if (top + th > H - 4) top = param.point.y - th - 16;
      tip.style.left = Math.max(3, left) + 'px';
      tip.style.top = Math.max(3, top) + 'px';
    });
    if (rsiCharts[key]) {
      rsiCharts[key].subscribeCrosshairMove((param) => {
        if (!param || param.time == null) {
          hoverMs[key] = null;
          if (timeline.length) updateHeaderReadout(key, inst, timeline[idx], false);
          return;
        }
        const ms = fromSec(param.time);
        hoverMs[key] = ms;
        updateHeaderReadout(key, inst, ms, true);
      });
    }
  }
}

/* ---------- 启动 ---------- */
/* 单文件版把数据内联成全局变量（双击 file:// 打开时 fetch 会被浏览器拦掉）；
 * 目录版/线上版没有这两个全局变量，就照旧从 data/ 读。 */
async function loadData(name, key) {
  if (window[key]) return window[key];
  const r = await fetch('data/' + name);
  if (!r.ok) throw new Error(name + ' HTTP ' + r.status);
  return r.json();
}

async function loadOpt(name) {
  try {
    const r = await fetch('data/' + name);
    return r.ok ? r.json() : null;
  } catch (e) { return null; }
}

async function boot() {
  const [k, t, v, ai, wm] = await Promise.all([
    loadData('klines.json', '__KLINES__'),
    loadData('trades.json', '__TRADES__'),
    loadOpt('volumes.json'),
    loadOpt('ai_pa_reviews.json'),
    loadOpt('warmup.json'),
  ]);
  K = k; T = t; V = v; AI = ai; W = wm;
  if (!T.trades || !T.trades.length) throw new Error('trades.json 里没有交易数据');
  if (!K.klines || !K.klines['1H']) throw new Error('klines.json 缺少 1H 周期数据');

  prepLWC();
  setBar('1H');
  initCharts();
  buildTrades();
  buildSeekMarks();

  const lg = $('chk-legs');
  if (lg) lg.onchange = () => {
    showLegs = lg.checked;
    seenMk.clear();
    render();
  };
  if ($('f-legs') && T.meta.total_legs != null) $('f-legs').textContent = String(T.meta.total_legs);
  if ($('f-fee') && T.meta.total_fee_usd != null) $('f-fee').textContent = fmtUSD(T.meta.total_fee_usd);
  bindTips();

  $('coin-btc').innerHTML = logoHtml('BTC-USDT-SWAP');
  $('coin-eth').innerHTML = logoHtml('ETH-USDT-SWAP');

  $('t-init').textContent = fmtUSD(T.meta.init_capital);
  $('t-cum').textContent = fmtUSD(T.meta.official_cum_pnl);
  $('t-wd').textContent = fmtUSD(T.meta.official_withdraw);
  $('t-roi').textContent = (T.meta.official_cum_pnl / T.meta.init_capital * 100)
    .toLocaleString('en-US', { maximumFractionDigits: 0 }) + '%';
  $('t-wr').textContent = T.meta.win_rate;
  $('p-note').innerHTML = '官方收益 <b>' + fmtUSD(T.meta.official_cum_pnl) +
    '</b> · 15 笔少 <b>' + fmtUSD(T.meta.official_cum_pnl - T.meta.total_realized) +
    '</b>（币coin 四舍五入）<br>权益未扣提现 · 提现时点不可考';
  $('p-note').title = '官方口径累计收益 ' + fmtUSD(T.meta.official_cum_pnl) +
    '，账户资产 ' + fmtUSD(T.meta.official_equity) + '；本页按 15 笔已平仓加总计算，' +
    '差额来自币coin 页面万级四舍五入。\n' +
    '账户权益未扣提现：币coin 快照里的「累计提现」是时点累计值而非提现事件，' +
    '提现发生在哪一刻无从得知，硬扣会让权益在 11-23 跌成负数。';

  $('btn-play').onclick = () => {
    if (playing) { stop(); return; }
    if (focusT && view === 'all') { startSoloReplay(); return; }
    play();
  };
  $('btn-reset').onclick = () => {
    stop(); clearFocus(); idx = 0; anchorMs = timeline[0];
    fired.clear(); seenMk.clear();
    $('flash').innerHTML = '';
    buildSeekMarks(); render(); applyView();
  };
  $('btn-fit').onclick = () => { clearFocus(); buildSeekMarks(); render(); applyView(); };
  $('focus-x').onclick = () => { clearFocus(); buildSeekMarks(); render(); applyView(); };
  $('chk-sound').onchange = (e) => {
    soundOn = e.target.checked;
    if (soundOn) SFX.buy();
  };
  $('sel-speed').onchange = (e) => { speed = +e.target.value; if (playing) { stop(); play(); } };
  $('seek').oninput = (e) => {
    stop(); clearFocus(); buildSeekMarks();
    seekToIdx(Math.round(e.target.value / 100 * (timeline.length - 1)));
  };
  document.querySelectorAll('.viewbtn').forEach((b) => {
    b.onclick = () => {
      if (view === b.dataset.view) return;
      if (focusT) {
        if (b.dataset.view === 'play') { startSoloReplay(); return; }
        else { exitSoloReplay(); return; }
      }
      view = b.dataset.view;
      document.querySelectorAll('.viewbtn').forEach((x) => x.classList.toggle('on', x === b));
      dataKey = ''; seenMk.clear();
      updateModeHint(); render(); applyView();
    };
  });
  document.querySelectorAll('.barbtn').forEach((b) => {
    b.onclick = () => switchBar(b.dataset.bar);
  });
  document.querySelectorAll('.indbtn').forEach((b) => {
    b.onclick = () => toggleInd(b.dataset.ind);
  });

  updateModeHint();
  updateFocusChip();
  render();
  applyView();
  const onResize = () => { fitCharts(); applyView(); render(); };
  window.addEventListener('resize', onResize);
  setTimeout(onResize, 120);
  setTimeout(onResize, 500);
  // 缩放/拖动图表时，叠加层（标记、浮盈标签、竖线、AI推演标注）要跟着重新定位
  try {
    const onView = () => {
      renderPosLabels(); renderNowLine(); renderMarkers(); renderAiLayer();
      updateModeHint();      // 标记数会随可见范围变，applyView 之后必须刷新
    };
    charts.btc.timeScale().subscribeVisibleLogicalRangeChange(onView);
    charts.eth.timeScale().subscribeVisibleLogicalRangeChange(onView);
  } catch (e) {}

  window.__replay = {
    get timeline() { return timeline; },
    get bar() { return bar; },
    get view() { return view; },
    get focus() { return focus; },
    get showLegs() { return showLegs; },
    get indOn() { return Object.assign({}, indOn); },
    toggleInd, startSoloReplay, exitSoloReplay, LWC_IND,
    T, K, charts, series, rsiCharts, rsiSeries, getIdx: () => idx, seekToIdx, play, stop, setBar, render, applyView,
    toSec, fromSec, tickLabel,
    get eqSeries() { return eqSeries; }, get eqRange() { return eqRange; }, eqStats,
    jumpToTrade: (id) => jumpToTrade(T.trades.find((t) => t.id === id)),
    clearFocus,
    getState: () => ({ idx, curMs: timeline[idx], playing, bar, view, n: timeline.length,
                      focus: focus ? focus.id : null }),
  };
}

boot().catch((e) => {
  // 顶部 5 项在 HTML 里是静态硬编码的真实数字，加载失败时必须置空，
  // 否则会显示一份「看起来正常」但其实是假的数据。
  for (const id of ['t-init', 't-cum', 't-wd', 't-roi', 't-wr']) {
    const el = $(id);
    if (el) el.textContent = '—';
  }
  const box = document.createElement('div');
  box.className = 'booterr';
  box.textContent = '加载失败：' + e.message;
  document.body.appendChild(box);
});
})();
