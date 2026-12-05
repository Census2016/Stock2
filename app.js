const STORAGE_WATCHLIST = 'bw_tri_watchlist_v1';
const STORAGE_ACTIVE = 'bw_tri_active_v1';
const STORAGE_API_KEY = 'bw_tri_fmp_key_v1';

const PRESETS = {
  'TSE:T': {
    symbol: 'TSE:T',
    name: 'TELUS Corp',
    tradingCurrency: 'CAD',
    reportingCurrency: 'CAD',
    fxRate: 1.4240,
    price: 21.40,
    eps: 1.41,
    forwardEps: 1.55,
    fcfPerShare: 1.48,
    dividendPerShare: 1.52,
    peakYield: 7.8,
    revenuePerShare: 13.65,
    ebitda: 7150000000,
    netDebt: 27800000000,
    shares: 1485000000,
    cashFlowPerShare: 3.10,
    marginOfSafety: 15,
    scenario: 'base',
    epsGrowth5Y: 5.1,
    terminalMultiple: 15.5,
    discountRate: 8.5,
    manualMultiplesTarget: null,
    historicalMultiples: {
      evEbitda: 9.8,
      pe: 18.2,
      pcf: 8.4,
      ps: 1.85
    },
    weights: {
      evEbitda: 35,
      pe: 30,
      pcf: 25,
      ps: 10
    }
  },
  'TSE:AQN': {
    symbol: 'TSE:AQN',
    name: 'Algonquin Power & Utilities',
    tradingCurrency: 'CAD',
    reportingCurrency: 'USD',
    fxRate: 1.4240,
    price: 8.19,
    eps: 0.52,
    forwardEps: 0.58,
    fcfPerShare: 0.35,
    dividendPerShare: 0.364,
    peakYield: 5.5,
    revenuePerShare: 3.62,
    ebitda: 1260000000,
    netDebt: 9340000000,
    shares: 769990872,
    cashFlowPerShare: 1.12,
    marginOfSafety: 15,
    scenario: 'base',
    epsGrowth5Y: 6.2,
    terminalMultiple: 16.0,
    discountRate: 8.5,
    manualMultiplesTarget: null,
    historicalMultiples: {
      evEbitda: 15.5,
      pe: 17.2,
      pcf: 7.4,
      ps: 1.85
    },
    weights: {
      evEbitda: 40,
      pe: 25,
      pcf: 25,
      ps: 10
    }
  }
};

let state = clone(PRESETS['TSE:T']);
let watchlist = [];
let toastTimer = null;

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}

function fmtMoney(v) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '$0.00';
  return '$' + Number(v).toFixed(2);
}

function fmtPct(v, showPlus = true) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '0.0%';
  const sign = v > 0 && showPlus ? '+' : '';
  return `${sign}${Number(v).toFixed(1)}%`;
}

function fmtCompact(v) {
  if (!v || isNaN(v)) return '$0';
  const abs = Math.abs(v);
  if (abs >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  return '$' + Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function normalizeState(raw) {
  const base = clone(PRESETS['TSE:T']);
  const merged = {
    ...base,
    ...raw,
    historicalMultiples: {
      ...base.historicalMultiples,
      ...(raw?.historicalMultiples || {})
    },
    weights: {
      ...base.weights,
      ...(raw?.weights || {})
    }
  };
  if (merged.marginOfSafety > 0 && merged.marginOfSafety < 1) {
    merged.marginOfSafety = Math.round(merged.marginOfSafety * 100);
  }
  return merged;
}

function loadStorage() {
  try {
    const wl = localStorage.getItem(STORAGE_WATCHLIST);
    watchlist = wl ? JSON.parse(wl).map(normalizeState) : [clone(PRESETS['TSE:T']), clone(PRESETS['TSE:AQN'])];
    if (!Array.isArray(watchlist) || watchlist.length === 0) {
      watchlist = [clone(PRESETS['TSE:T']), clone(PRESETS['TSE:AQN'])];
    }
    const active = localStorage.getItem(STORAGE_ACTIVE);
    if (active) {
      state = normalizeState(JSON.parse(active));
    } else {
      state = clone(watchlist[0]);
    }
  } catch {
    watchlist = [clone(PRESETS['TSE:T']), clone(PRESETS['TSE:AQN'])];
    state = clone(PRESETS['TSE:T']);
  }
}

function persistActive() {
  try {
    localStorage.setItem(STORAGE_ACTIVE, JSON.stringify(state));
  } catch {}
}

function saveToWatchlist() {
  const sym = (state.symbol || 'UNKNOWN').trim().toUpperCase();
  state.symbol = sym;
  const idx = watchlist.findIndex((item) => item.symbol.toUpperCase() === sym);
  if (idx >= 0) {
    watchlist[idx] = clone(state);
  } else {
    watchlist.unshift(clone(state));
  }
  localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
  persistActive();
  showToast(`Saved ${state.symbol} to Watchlist`);
}

function getCurrencyMultiplier() {
  if (state.tradingCurrency === 'CAD' && state.reportingCurrency === 'USD') {
    return Number(state.fxRate) || 1.424;
  }
  if (state.tradingCurrency === 'USD' && state.reportingCurrency === 'CAD') {
    return 1 / (Number(state.fxRate) || 1.424);
  }
  return 1;
}

function solveReverseDcfGrowth(price, fcfPerShare, discountRatePct, terminalMult) {
  if (price <= 0 || fcfPerShare <= 0) return 0;
  const r = Math.max(0.03, (discountRatePct || 8.5) / 100);
  const tMult = Math.max(5, terminalMult || 15);

  const pvAtGrowth = (g) => {
    let pv = 0;
    let cf = fcfPerShare;
    for (let yr = 1; yr <= 5; yr++) {
      cf = cf * (1 + g);
      pv += cf / Math.pow(1 + r, yr);
    }
    const terminalVal = (cf * tMult) / Math.pow(1 + r, 5);
    return pv + terminalVal;
  };

  let low = -0.25;
  let high = 0.50;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (pvAtGrowth(mid) < price) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return ((low + high) / 2) * 100;
}

function computeDcfIntrinsic(fcfPerShare, growthPct, discountRatePct, terminalMult) {
  if (fcfPerShare <= 0) return 0;
  const g = (growthPct || 0) / 100;
  const r = Math.max(0.03, (discountRatePct || 8.5) / 100);
  const tMult = Math.max(5, terminalMult || 15);
  let pv = 0;
  let cf = fcfPerShare;
  for (let yr = 1; yr <= 5; yr++) {
    cf = cf * (1 + g);
    pv += cf / Math.pow(1 + r, yr);
  }
  const terminalVal = (cf * tMult) / Math.pow(1 + r, 5);
  return pv + terminalVal;
}

function computeValuation() {
  const price = Number(state.price) || 0;
  const fxMult = getCurrencyMultiplier();

  const eps = (Number(state.eps) || 0) * fxMult;
  const fwdEps = (Number(state.forwardEps) || Number(state.eps) || 0) * fxMult;
  const fcf = (Number(state.fcfPerShare) || 0) * fxMult;
  const div = (Number(state.dividendPerShare) || 0) * fxMult;
  const rev = (Number(state.revenuePerShare) || 0) * fxMult;
  const cf = (Number(state.cashFlowPerShare) || 0) * fxMult;
  const shares = Number(state.shares) || 0;
  const ebitda = (Number(state.ebitda) || 0) * fxMult;
  const netDebt = (Number(state.netDebt) || 0) * fxMult;

  const currentPe = eps > 0 ? price / eps : 0;
  const forwardPe = fwdEps > 0 ? price / fwdEps : currentPe;
  const divYield = price > 0 ? (div / price) * 100 : 0;

  const scen = state.scenario || 'base';
  const growthAdj = scen === 'bear' ? -2.0 : scen === 'bull' ? 2.5 : 0;
  const multAdj = scen === 'bear' ? -2.0 : scen === 'bull' ? 2.5 : 0;

  const effGrowth = Math.max(-10, (Number(state.epsGrowth5Y) || 5) + growthAdj);
  const effTermMult = Math.max(6, (Number(state.terminalMultiple) || 15) + multAdj);
  const wacc = Number(state.discountRate) || 8.5;

  // Engine 1: Multiples Mean
  const hist = state.historicalMultiples || {};
  const w = state.weights || { evEbitda: 35, pe: 30, pcf: 25, ps: 10 };
  const totalW = (w.evEbitda || 0) + (w.pe || 0) + (w.pcf || 0) + (w.ps || 0) || 100;

  const targetPePrice = eps > 0 ? eps * (hist.pe || effTermMult) : price;
  const targetPcfPrice = cf > 0 ? cf * (hist.pcf || 8) : price;
  const targetPsPrice = rev > 0 ? rev * (hist.ps || 1.8) : price;
  let targetEvPrice = price;
  if (ebitda > 0 && shares > 0) {
    const targetEv = ebitda * (hist.evEbitda || 10);
    const targetMcap = Math.max(0, targetEv - netDebt);
    targetEvPrice = targetMcap / shares;
  }

  let multiplesMean = (
    targetEvPrice * (w.evEbitda || 0) +
    targetPePrice * (w.pe || 0) +
    targetPcfPrice * (w.pcf || 0) +
    targetPsPrice * (w.ps || 0)
  ) / totalW;

  if (state.manualMultiplesTarget !== null && state.manualMultiplesTarget > 0) {
    multiplesMean = Number(state.manualMultiplesTarget);
  }

  if (scen === 'bear') multiplesMean *= 0.88;
  if (scen === 'bull') multiplesMean *= 1.14;

  // Engine 2: Reverse DCF & Forward DCF
  const baseCashMetric = fcf > 0 ? fcf : eps * 0.85;
  const impliedGrowth = solveReverseDcfGrowth(price, baseCashMetric, wacc, effTermMult);
  const dcfIntrinsic = computeDcfIntrinsic(baseCashMetric, effGrowth, wacc, effTermMult);

  const projectedEps5Y = (fwdEps > 0 ? fwdEps : eps) * Math.pow(1 + effGrowth / 100, 4);
  const terminalEpsPrice = (projectedEps5Y * effTermMult) / Math.pow(1 + wacc / 100, 5);

  const validEngines = [multiplesMean, dcfIntrinsic, terminalEpsPrice].filter((x) => x > 0);
  const intrinsicValue = validEngines.length
    ? validEngines.reduce((a, b) => a + b, 0) / validEngines.length
    : price;

  // Engine 3: Yield Floor
  const peakYield = Number(state.peakYield) || 7.5;
  const yieldFloor = div > 0 && peakYield > 0 ? div / (peakYield / 100) : intrinsicValue * 0.72;

  // Margin of Safety Buy Limit
  const mos = Number(state.marginOfSafety) || 15;
  const buyLimit = intrinsicValue * (1 - mos / 100);

  const upsidePct = price > 0 ? ((intrinsicValue - price) / price) * 100 : 0;

  return {
    price,
    currentPe,
    forwardPe,
    divYield,
    multiplesMean,
    impliedGrowth,
    effGrowth,
    effTermMult,
    wacc,
    dcfIntrinsic,
    yieldFloor,
    peakYield,
    intrinsicValue,
    buyLimit,
    upsidePct,
    marketCap: price * shares,
    impliedEv: price * shares + netDebt
  };
}

function buildRulerTicks() {
  const ruler = document.getElementById('ruler-ticks');
  if (!ruler || ruler.children.length > 0) return;
  for (let i = 0; i <= 28; i++) {
    const tick = document.createElement('span');
    tick.className = 'ruler-tick' + (i % 4 === 0 ? ' major' : '');
    ruler.appendChild(tick);
  }
}

function updateGaugePositions(v) {
  const vals = [v.yieldFloor, v.buyLimit, v.price, v.intrinsicValue].filter((x) => x > 0);
  if (vals.length === 0) return;

  const minVal = Math.min(...vals) * 0.92;
  const maxVal = Math.max(...vals) * 1.06;
  const span = Math.max(maxVal - minVal, 0.01);

  const toPct = (val) => Math.max(7, Math.min(93, ((val - minVal) / span) * 100));

  const pFloor = toPct(v.yieldFloor);
  const pBuy = toPct(v.buyLimit);
  const pCurr = toPct(v.price);
  const pInt = toPct(v.intrinsicValue);

  const setLeft = (id, pct, clampMin = 6, clampMax = 94) => {
    const el = document.getElementById(id);
    if (el) el.style.left = `${Math.max(clampMin, Math.min(clampMax, pct))}%`;
  };

  setLeft('marker-floor', pFloor);
  setLeft('marker-buy', pBuy);
  setLeft('marker-current', pCurr);
  setLeft('marker-intrinsic', pInt);

  setLeft('top-lbl-buy', pBuy, 14, 72);
  setLeft('top-lbl-current', pCurr, 26, 86);
  setLeft('bot-lbl-floor', pFloor, 10, 32);
  setLeft('bot-lbl-buy', pBuy, 28, 56);
  setLeft('bot-lbl-current', pCurr, 46, 74);
  setLeft('bot-lbl-intrinsic', pInt, 72, 90);
}

function renderAll() {
  const v = computeValuation();

  // Header
  const symEl = document.getElementById('hero-symbol');
  const nameEl = document.getElementById('hero-name');
  const metricsEl = document.getElementById('hero-metrics-line');
  const priceInp = document.getElementById('hero-price-input');
  const currCode = document.getElementById('hero-currency');
  const badge = document.getElementById('hero-upside-pill');

  if (symEl) symEl.textContent = (state.symbol || 'TSE:T').replace(':', ': ');
  if (nameEl) nameEl.textContent = state.name || state.symbol;
  if (metricsEl) {
    const fxNote = state.tradingCurrency !== state.reportingCurrency
      ? ` • ${state.reportingCurrency}->${state.tradingCurrency}`
      : '';
    metricsEl.textContent = `P/E ${v.currentPe.toFixed(1)} • Fwd ${v.forwardPe.toFixed(1)} • Div Yield ${v.divYield.toFixed(1)}%${fxNote}`;
  }
  if (priceInp && document.activeElement !== priceInp) {
    priceInp.value = Number(state.price).toFixed(2);
  }
  if (currCode) currCode.textContent = state.tradingCurrency;
  if (badge) {
    badge.textContent = `${fmtPct(v.upsidePct)} Upside`;
    badge.classList.toggle('negative', v.upsidePct < 0);
  }

  // Gauge Values
  const setText = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setText('val-top-buy', fmtMoney(v.buyLimit));
  setText('val-top-current', fmtMoney(v.price));
  setText('val-bot-floor', fmtMoney(v.yieldFloor));
  setText('val-bot-buy', fmtMoney(v.buyLimit));
  setText('val-bot-current', fmtMoney(v.price));
  setText('val-bot-intrinsic', fmtMoney(v.intrinsicValue));

  // Margin of Safety pills (supports both 0.15 and 15 data-mos formats)
  document.querySelectorAll('.mos-btn').forEach((btn) => {
    const rawMos = Number(btn.dataset.mos);
    const btnMosPct = rawMos < 1 ? Math.round(rawMos * 100) : rawMos;
    btn.classList.toggle('active', btnMosPct === Number(state.marginOfSafety));
  });

  // Triangulation Cards
  setText('tri-multiples-val', fmtMoney(v.multiplesMean));
  setText('tri-rdcf-val', `${v.impliedGrowth.toFixed(1)}% vs ${v.effGrowth.toFixed(1)}% Est`);
  setText('tri-rdcf-sub', `${v.wacc.toFixed(1)}% WACC • 5Y FCF`);
  setText('tri-yield-val', fmtMoney(v.yieldFloor));
  setText('tri-yield-sub', `at ${v.peakYield.toFixed(1)}% Peak Yield`);

  // Scenario pills & sliders
  document.querySelectorAll('.scen-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scen === state.scenario);
  });

  const gSlider = document.getElementById('slider-growth');
  const mSlider = document.getElementById('slider-mult');
  if (gSlider) gSlider.value = state.epsGrowth5Y;
  if (mSlider) mSlider.value = state.terminalMultiple;
  setText('slider-growth-val', `${Number(state.epsGrowth5Y).toFixed(1)}%`);
  setText('slider-mult-val', `${Number(state.terminalMultiple).toFixed(1)}x`);

  // Sync Fundamentals inputs inside collapsible drawer
  const bindVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) el.value = val ?? '';
  };

  bindVal('inp-symbol', state.symbol);
  bindVal('inp-name', state.name);
  bindVal('inp-trade-curr', state.tradingCurrency);
  bindVal('inp-rep-curr', state.reportingCurrency);
  bindVal('inp-fx', state.fxRate);
  bindVal('inp-eps', state.eps);
  bindVal('inp-fwd-eps', state.forwardEps);
  bindVal('inp-fcf', state.fcfPerShare);
  bindVal('inp-div', state.dividendPerShare);
  bindVal('inp-peak-yield', state.peakYield);
  bindVal('inp-mult-target', state.manualMultiplesTarget !== null ? state.manualMultiplesTarget : v.multiplesMean.toFixed(2));
  bindVal('inp-wacc', state.discountRate);
  bindVal('inp-rev', state.revenuePerShare);
  bindVal('inp-cf', state.cashFlowPerShare);
  bindVal('inp-ebitda', state.ebitda);
  bindVal('inp-netdebt', state.netDebt);
  bindVal('inp-shares', state.shares);
  bindVal('hist-ev-ebitda', state.historicalMultiples.evEbitda);
  bindVal('hist-pe', state.historicalMultiples.pe);
  bindVal('hist-pcf', state.historicalMultiples.pcf);
  bindVal('hist-ps', state.historicalMultiples.ps);

  setText('fund-mcap', fmtCompact(v.marketCap));
  setText('fund-ev', fmtCompact(v.impliedEv));

  buildRulerTicks();
  updateGaugePositions(v);
}

// Smart Paste Parser (Works offline with copied text from Yahoo Finance, StockAnalysis, Seeking Alpha)
function parsePastedFinancialText(rawText) {
  const text = rawText.replace(/,/g, '');
  let updatedFields = 0;

  const extractNumber = (patterns) => {
    for (const regex of patterns) {
      const match = text.match(regex);
      if (match && match[1]) {
        let num = parseFloat(match[1]);
        const suffix = (match[2] || '').toUpperCase();
        if (suffix === 'B') num *= 1e9;
        else if (suffix === 'M') num *= 1e6;
        else if (suffix === 'K') num *= 1e3;
        if (!isNaN(num)) return num;
      }
    }
    return null;
  };

  const symMatch = rawText.match(/\(([A-Z]{2,4}:\s*[A-Z0-9.-]+|[A-Z]{1,5}(?:\.TO|\.V)?)\)/);
  if (symMatch && symMatch[1]) {
    state.symbol = symMatch[1].replace(/\s+/g, '');
    updatedFields++;
  }

  const price = extractNumber([
    /(?:Price|Current Price|Previous Close|Open)\s*[:	 ]+\$?([0-9]+\.[0-9]+)/i
  ]);
  if (price !== null && price > 0) {
    state.price = price;
    updatedFields++;
  }

  const eps = extractNumber([
    /(?:EPS \(TTM\)|Diluted EPS|EPS)\s*[:	 ]+\$?(-?[0-9]+\.[0-9]+)/i
  ]);
  if (eps !== null) {
    state.eps = eps;
    updatedFields++;
  }

  const fwdEps = extractNumber([
    /(?:Forward EPS|Est\.? EPS|Next Year EPS)\s*[:	 ]+\$?(-?[0-9]+\.[0-9]+)/i
  ]);
  if (fwdEps !== null) {
    state.forwardEps = fwdEps;
    updatedFields++;
  }

  const div = extractNumber([
    /(?:Forward Dividend|Dividend \(Annual\)|Annual Dividend|Dividend Rate|Dividend)\s*[:	 ]+\$?([0-9]+\.[0-9]+)/i
  ]);
  if (div !== null) {
    state.dividendPerShare = div;
    updatedFields++;
  }

  const fcf = extractNumber([
    /(?:Free Cash Flow \/ Share|FCF \/ Share|FCF\/Sh|FCF per Share)\s*[:	 ]+\$?(-?[0-9]+\.[0-9]+)/i
  ]);
  if (fcf !== null) {
    state.fcfPerShare = fcf;
    updatedFields++;
  }

  const ebitda = extractNumber([
    /(?:EBITDA)\s*[:	 ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i
  ]);
  if (ebitda !== null && ebitda > 1000) {
    state.ebitda = ebitda;
    updatedFields++;
  }

  const totalDebt = extractNumber([
    /(?:Total Debt)\s*[:	 ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i
  ]);
  const totalCash = extractNumber([
    /(?:Total Cash|Cash & Equivalents)\s*[:	 ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i
  ]);
  if (totalDebt !== null) {
    state.netDebt = totalDebt - (totalCash || 0);
    updatedFields++;
  }

  const shares = extractNumber([
    /(?:Shares Outstanding|Implied Shares Outstanding)\s*[:	 ]+([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i
  ]);
  if (shares !== null && shares > 1000) {
    state.shares = shares;
    updatedFields++;
  }

  if (updatedFields > 0) {
    state.manualMultiplesTarget = null;
    persistActive();
    renderAll();
    showToast(`Parsed ${updatedFields} metrics from text!`);
    return true;
  }
  showToast('Could not detect standard labels. Try copying the Yahoo/StockAnalysis summary.');
  return false;
}

async function fetchLiveFxRate() {
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=CAD');
    const data = await res.json();
    if (data && data.rates && data.rates.CAD) {
      return Number(data.rates.CAD);
    }
  } catch {}
  return state.fxRate || 1.4240;
}

function normalizeFmpTicker(raw) {
  let s = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (s.startsWith('TSE:')) s = s.slice(4) + '.TO';
  else if (s.startsWith('TSX:')) s = s.slice(4) + '.TO';
  else if (s.startsWith('CVE:')) s = s.slice(4) + '.V';
  return s;
}

async function fetchFromFmp(rawTicker) {
  const cleanDisplaySymbol = rawTicker.trim().toUpperCase();
  // Check local presets or watchlist first
  const presetMatch = Object.values(PRESETS).find(
    (p) => p.symbol.toUpperCase() === cleanDisplaySymbol || p.symbol.replace(':', '') === cleanDisplaySymbol.replace(':', '')
  );
  if (presetMatch) {
    state = clone(presetMatch);
    persistActive();
    renderAll();
    showToast(`Loaded preset ${state.symbol}`);
    return true;
  }

  const wlMatch = watchlist.find((w) => w.symbol.toUpperCase() === cleanDisplaySymbol);
  if (wlMatch) {
    state = clone(wlMatch);
    persistActive();
    renderAll();
    showToast(`Loaded ${state.symbol} from Watchlist`);
    return true;
  }

  const apiKey = localStorage.getItem(STORAGE_API_KEY) || '';
  if (!apiKey) {
    state.symbol = cleanDisplaySymbol;
    state.name = cleanDisplaySymbol;
    state.tradingCurrency = cleanDisplaySymbol.includes('TSE:') || cleanDisplaySymbol.endsWith('.TO') ? 'CAD' : 'USD';
    state.reportingCurrency = state.tradingCurrency;
    persistActive();
    renderAll();
    showToast(`Switched to ${state.symbol}. Add FMP API key or edit fundamentals.`);
    return true;
  }

  const fmpSymbol = normalizeFmpTicker(cleanDisplaySymbol);
  showToast(`Fetching ${fmpSymbol}...`);

  try {
    const [quoteRes, profileRes, ratiosRes, metricsRes] = await Promise.all([
      fetch(`https://financialmodelingprep.com/api/v3/quote/${encodeURIComponent(fmpSymbol)}?apikey=${encodeURIComponent(apiKey)}`),
      fetch(`https://financialmodelingprep.com/api/v3/profile/${encodeURIComponent(fmpSymbol)}?apikey=${encodeURIComponent(apiKey)}`),
      fetch(`https://financialmodelingprep.com/api/v3/ratios-ttm/${encodeURIComponent(fmpSymbol)}?apikey=${encodeURIComponent(apiKey)}`),
      fetch(`https://financialmodelingprep.com/api/v3/key-metrics-ttm/${encodeURIComponent(fmpSymbol)}?apikey=${encodeURIComponent(apiKey)}`)
    ]);

    const [quoteArr, profileArr, ratiosArr, metricsArr] = await Promise.all([
      quoteRes.json(),
      profileRes.json(),
      ratiosRes.json(),
      metricsRes.json()
    ]);

    const q = Array.isArray(quoteArr) ? quoteArr[0] : null;
    const p = Array.isArray(profileArr) ? profileArr[0] : null;
    const r = Array.isArray(ratiosArr) ? ratiosArr[0] : null;
    const m = Array.isArray(metricsArr) ? metricsArr[0] : null;

    if (!q || !q.price) {
      showToast(`No FMP data found for ${fmpSymbol}`);
      return false;
    }

    const isCad = fmpSymbol.endsWith('.TO') || fmpSymbol.endsWith('.V') || (p && p.currency === 'CAD');
    state = normalizeState({
      symbol: cleanDisplaySymbol,
      name: (p && p.companyName) || q.name || cleanDisplaySymbol,
      tradingCurrency: isCad ? 'CAD' : 'USD',
      reportingCurrency: (p && p.currency) || (isCad ? 'CAD' : 'USD'),
      fxRate: state.fxRate || 1.4240,
      price: Number(q.price) || 0,
      eps: Number(q.eps) || 0,
      forwardEps: Number(q.eps) ? Number((q.eps * 1.07).toFixed(2)) : 0,
      fcfPerShare: Number(m?.freeCashFlowPerShareTTM) || 0,
      dividendPerShare: Number(p?.lastDiv) || Number(m?.dividendPerShareTTM) || 0,
      peakYield: Number(m?.dividendYieldTTM) ? Number(((m.dividendYieldTTM * 100) * 1.15).toFixed(1)) : 6.0,
      revenuePerShare: Number(m?.revenuePerShareTTM) || 0,
      cashFlowPerShare: Number(m?.operatingCashFlowPerShareTTM) || 0,
      ebitda: Number(q.ebitda) || 0,
      netDebt: Number(m?.netDebtToEBITDATTM && q.ebitda ? m.netDebtToEBITDATTM * q.ebitda : 0),
      shares: Number(q.sharesOutstanding) || 0,
      marginOfSafety: state.marginOfSafety || 15,
      scenario: 'base',
      epsGrowth5Y: 6.0,
      terminalMultiple: Number(r?.peRatioTTM) ? Math.min(24, Math.max(10, Number(r.peRatioTTM.toFixed(1)))) : 16.0,
      discountRate: state.discountRate || 8.5,
      manualMultiplesTarget: null
    });

    persistActive();
    renderAll();
    showToast(`Loaded live data for ${state.symbol}`);
    return true;
  } catch {
    showToast('FMP request failed. Check API key or network.');
    return false;
  }
}

function setupListeners() {
  // Hero price live input
  document.getElementById('hero-price-input')?.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    if (!isNaN(val) && val >= 0) {
      state.price = val;
      persistActive();
      renderAll();
    }
  });

  // Quick Edit symbol button in hero card
  document.getElementById('edit-symbol-btn')?.addEventListener('click', () => {
    const settingsModal = document.getElementById('settings-modal');
    const tickerInp = document.getElementById('quick-ticker-input');
    settingsModal?.classList.remove('hidden');
    if (tickerInp) {
      tickerInp.value = state.symbol;
      tickerInp.focus();
      tickerInp.select();
    }
  });

  // Margin of Safety buttons (.mos-btn)
  document.querySelectorAll('.mos-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = Number(btn.dataset.mos);
      state.marginOfSafety = raw < 1 ? Math.round(raw * 100) : raw;
      persistActive();
      renderAll();
    });
  });

  // Scenario buttons (.scen-btn)
  document.querySelectorAll('.scen-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.scenario = btn.dataset.scen;
      persistActive();
      renderAll();
    });
  });

  // Interactive sliders (#slider-growth & #slider-mult)
  document.getElementById('slider-growth')?.addEventListener('input', (e) => {
    state.epsGrowth5Y = Number(e.target.value);
    persistActive();
    renderAll();
  });

  document.getElementById('slider-mult')?.addEventListener('input', (e) => {
    state.terminalMultiple = Number(e.target.value);
    persistActive();
    renderAll();
  });

  // Expandable Fundamentals Drawer
  document.getElementById('toggle-details-btn')?.addEventListener('click', () => {
    const drawer = document.getElementById('details-drawer');
    const chev = document.getElementById('drawer-chevron');
    if (!drawer) return;
    const isHidden = drawer.classList.toggle('hidden');
    if (chev) chev.textContent = isHidden ? '▾' : '▴';
  });

  // Paste Data Modal
  const pasteModal = document.getElementById('paste-modal');
  const pasteBox = document.getElementById('paste-textarea');

  document.getElementById('open-paste-btn')?.addEventListener('click', async () => {
    pasteModal?.classList.remove('hidden');
    if (pasteBox) {
      pasteBox.value = '';
      try {
        const clip = await navigator.clipboard.readText();
        if (clip) pasteBox.value = clip;
      } catch {}
      pasteBox.focus();
    }
  });

  document.getElementById('close-paste-btn')?.addEventListener('click', () => {
    pasteModal?.classList.add('hidden');
  });

  document.getElementById('parse-paste-btn')?.addEventListener('click', () => {
    if (pasteBox && pasteBox.value.trim()) {
      if (parsePastedFinancialText(pasteBox.value)) {
        pasteModal?.classList.add('hidden');
      }
    }
  });

  document.getElementById('load-preset-telus')?.addEventListener('click', () => {
    state = clone(PRESETS['TSE:T']);
    persistActive();
    renderAll();
    pasteModal?.classList.add('hidden');
    showToast('Loaded TSE: T (TELUS Corp)');
  });

  document.getElementById('load-preset-aqn')?.addEventListener('click', () => {
    state = clone(PRESETS['TSE:AQN']);
    persistActive();
    renderAll();
    pasteModal?.classList.add('hidden');
    showToast('Loaded TSE: AQN');
  });

  // Watchlist Modal
  const wlModal = document.getElementById('watchlist-modal');
  const renderWatchlist = () => {
    const container = document.getElementById('watchlist-list');
    if (!container) return;
    container.innerHTML = '';
    watchlist.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'wl-item';
      row.innerHTML = `
        <div class="wl-main">
          <div class="wl-sym">${item.symbol} <span class="wl-sub-name">${item.name || ''}</span></div>
          <div class="wl-meta">${fmtMoney(item.price)} ${item.tradingCurrency} • Div ${fmtMoney(item.dividendPerShare)}</div>
        </div>
        <button type="button" class="pill-btn danger-btn" data-del="${idx}">Delete</button>
      `;
      row.querySelector('.wl-main').addEventListener('click', () => {
        state = normalizeState(clone(item));
        persistActive();
        renderAll();
        wlModal?.classList.add('hidden');
        showToast(`Loaded ${item.symbol}`);
      });
      row.querySelector('[data-del]').addEventListener('click', (e) => {
        e.stopPropagation();
        watchlist.splice(idx, 1);
        localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
        renderWatchlist();
      });
      container.appendChild(row);
    });
  };

  document.getElementById('open-watchlist-btn')?.addEventListener('click', () => {
    renderWatchlist();
    wlModal?.classList.remove('hidden');
  });

  document.getElementById('close-watchlist-btn')?.addEventListener('click', () => {
    wlModal?.classList.add('hidden');
  });

  document.getElementById('save-watchlist-btn')?.addEventListener('click', () => {
    saveToWatchlist();
    renderWatchlist();
  });

  // Settings & Ticker Lookup Modal
  const settingsModal = document.getElementById('settings-modal');
  const fmpKeyInput = document.getElementById('fmp-key-input');

  document.getElementById('open-settings-btn')?.addEventListener('click', () => {
    if (fmpKeyInput) {
      fmpKeyInput.value = localStorage.getItem(STORAGE_API_KEY) || '';
    }
    settingsModal?.classList.remove('hidden');
  });

  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    settingsModal?.classList.add('hidden');
  });

  document.getElementById('save-fmp-btn')?.addEventListener('click', () => {
    if (fmpKeyInput) {
      localStorage.setItem(STORAGE_API_KEY, fmpKeyInput.value.trim());
      showToast('Saved FMP API Key');
    }
  });

  document.getElementById('quick-fetch-btn')?.addEventListener('click', async () => {
    const inp = document.getElementById('quick-ticker-input');
    if (inp && inp.value.trim()) {
      const ok = await fetchFromFmp(inp.value);
      if (ok) settingsModal?.classList.add('hidden');
    }
  });

  document.getElementById('quick-ticker-input')?.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      const ok = await fetchFromFmp(e.target.value);
      if (ok) settingsModal?.classList.add('hidden');
    }
  });

  // Bind Fundamental Inputs inside drawer (#inp-*)
  const bindText = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[key] = e.target.value.trim();
      persistActive();
      renderAll();
    });
  };
  const bindNum = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[key] = Number(e.target.value) || 0;
      persistActive();
      renderAll();
    });
  };
  const bindHist = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state.historicalMultiples[key] = Number(e.target.value) || 0;
      state.manualMultiplesTarget = null;
      persistActive();
      renderAll();
    });
  };

  bindText('inp-symbol', 'symbol');
  bindText('inp-name', 'name');
  bindText('inp-trade-curr', 'tradingCurrency');
  bindText('inp-rep-curr', 'reportingCurrency');
  bindNum('inp-fx', 'fxRate');
  bindNum('inp-eps', 'eps');
  bindNum('inp-fwd-eps', 'forwardEps');
  bindNum('inp-fcf', 'fcfPerShare');
  bindNum('inp-div', 'dividendPerShare');
  bindNum('inp-peak-yield', 'peakYield');
  bindNum('inp-wacc', 'discountRate');
  bindNum('inp-rev', 'revenuePerShare');
  bindNum('inp-cf', 'cashFlowPerShare');
  bindNum('inp-ebitda', 'ebitda');
  bindNum('inp-netdebt', 'netDebt');
  bindNum('inp-shares', 'shares');

  bindHist('hist-ev-ebitda', 'evEbitda');
  bindHist('hist-pe', 'pe');
  bindHist('hist-pcf', 'pcf');
  bindHist('hist-ps', 'ps');

  document.getElementById('inp-mult-target')?.addEventListener('change', (e) => {
    const val = parseFloat(e.target.value);
    state.manualMultiplesTarget = !isNaN(val) && val > 0 ? val : null;
    persistActive();
    renderAll();
  });

  document.getElementById('refresh-fx-btn')?.addEventListener('click', async () => {
    const fx = await fetchLiveFxRate();
    state.fxRate = fx;
    persistActive();
    renderAll();
    showToast(`Live USD/CAD: ${fx.toFixed(4)}`);
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const payload = { app: 'BlueWaveTriangulation', version: 1, exportedAt: new Date().toISOString(), watchlist };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluewave-triangulation-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Exported JSON Backup');
  });

  const importInp = document.getElementById('import-json-input');
  document.getElementById('import-json-btn')?.addEventListener('click', () => {
    if (importInp) {
      importInp.value = '';
      importInp.click();
    }
  });

  importInp?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : parsed.watchlist;
      if (Array.isArray(list) && list.length > 0) {
        watchlist = list.map(normalizeState);
        localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
        state = clone(watchlist[0]);
        persistActive();
        renderAll();
        wlModal?.classList.add('hidden');
        showToast(`Imported ${watchlist.length} stocks`);
      }
    } catch {
      showToast('Invalid JSON file');
    }
  });

  // Close modals when clicking backdrop
  [pasteModal, wlModal, settingsModal].forEach((modal) => {
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

loadStorage();
setupListeners();
renderAll();
