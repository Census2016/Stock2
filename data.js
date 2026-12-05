// data.js - State, Storage, Presets & Multi-Provider (FMP -> Alpha Vantage -> Yahoo Finance) Lookup

export const STORAGE_WATCHLIST = 'bw_tri_watchlist_v4';
export const STORAGE_ACTIVE = 'bw_tri_active_v4';
export const STORAGE_FMP_KEY = 'bw_tri_fmp_key_v1';
export const STORAGE_AV_KEY = 'bw_tri_av_key_v1';
export const DEFAULT_FMP_KEY = 'K8Mt6D5GMju7ewmwKBMC9Wj7LjmtORxi';

export const PRESETS = {
  'TSE:T': {
    symbol: 'TSE:T',
    name: 'TELUS Corp',
    tradingCurrency: 'CAD',
    reportingCurrency: 'CAD',
    fxRate: 1.4150,
    price: 14.83,
    eps: 0.92,
    forwardEps: 1.05,
    fcfPerShare: 1.15,
    dividendPerShare: 0.75,
    peakYield: 7.8,
    revenuePerShare: 12.80,
    ebitda: 7100000000,
    netDebt: 28200000000,
    shares: 1590000000,
    cashFlowPerShare: 2.85,
    marginOfSafety: 15,
    scenario: 'base',
    epsGrowth5Y: 5.1,
    terminalMultiple: 15.5,
    discountRate: 8.5,
    manualMultiplesTarget: null,
    dataSource: 'Preset',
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
    fxRate: 1.4150,
    price: 6.45,
    eps: 0.38,
    forwardEps: 0.44,
    fcfPerShare: 0.35,
    dividendPerShare: 0.26,
    peakYield: 5.5,
    revenuePerShare: 3.15,
    ebitda: 1120000000,
    netDebt: 6150000000,
    shares: 769990872,
    cashFlowPerShare: 0.95,
    marginOfSafety: 15,
    scenario: 'base',
    epsGrowth5Y: 5.5,
    terminalMultiple: 15.0,
    discountRate: 8.5,
    manualMultiplesTarget: null,
    dataSource: 'Preset',
    historicalMultiples: {
      evEbitda: 14.5,
      pe: 16.5,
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

const DUAL_LISTED_US_MAP = {
  T: 'TU',
  'RCI.B': 'RCI',
  'BIP.UN': 'BIP',
  'BEP.UN': 'BEP',
  'BBU.UN': 'BBU',
  'BPY.UN': 'BPY'
};

export function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

let state = clone(PRESETS['TSE:T']);
let watchlist = [];

export function getState() {
  return state;
}

export function setState(newState) {
  state = newState;
}

export function patchState(partial) {
  state = { ...state, ...partial };
}

export function getWatchlist() {
  return watchlist;
}

export function getApiKey() {
  return localStorage.getItem(STORAGE_FMP_KEY) || DEFAULT_FMP_KEY;
}

export function setApiKey(key) {
  const clean = (key || '').trim();
  if (clean) {
    localStorage.setItem(STORAGE_FMP_KEY, clean);
  } else {
    localStorage.removeItem(STORAGE_FMP_KEY);
  }
}

export function getAvKey() {
  return localStorage.getItem(STORAGE_AV_KEY) || '';
}

export function setAvKey(key) {
  const clean = (key || '').trim();
  if (clean) {
    localStorage.setItem(STORAGE_AV_KEY, clean);
  } else {
    localStorage.removeItem(STORAGE_AV_KEY);
  }
}

export function loadStorage() {
  try {
    const wl = localStorage.getItem(STORAGE_WATCHLIST);
    watchlist = wl ? JSON.parse(wl) : [clone(PRESETS['TSE:T']), clone(PRESETS['TSE:AQN'])];
    if (!Array.isArray(watchlist) || watchlist.length === 0) {
      watchlist = [clone(PRESETS['TSE:T']), clone(PRESETS['TSE:AQN'])];
    }
    const active = localStorage.getItem(STORAGE_ACTIVE);
    if (active) {
      state = { ...clone(PRESETS['TSE:T']), ...JSON.parse(active) };
    } else {
      state = clone(watchlist[0]);
    }
  } catch {
    watchlist = [clone(PRESETS['TSE:T']), clone(PRESETS['TSE:AQN'])];
    state = clone(PRESETS['TSE:T']);
  }
}

export function persistActive() {
  try {
    localStorage.setItem(STORAGE_ACTIVE, JSON.stringify(state));
  } catch {}
}

export function saveToWatchlist() {
  const idx = watchlist.findIndex((item) => item.symbol.toUpperCase() === state.symbol.toUpperCase());
  if (idx >= 0) {
    watchlist[idx] = clone(state);
  } else {
    watchlist.unshift(clone(state));
  }
  localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
  persistActive();
  return state;
}

export function deleteFromWatchlist(index) {
  watchlist.splice(index, 1);
  localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
}

export function replaceWatchlist(newList) {
  watchlist = newList;
  localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
  state = clone(watchlist[0]);
  persistActive();
  return watchlist.length;
}

export async function fetchLiveFxRate() {
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=CAD');
    const data = await res.json();
    if (data && data.rates && data.rates.CAD) {
      return Number(data.rates.CAD);
    }
  } catch {}
  return state.fxRate || 1.4150;
}

function normalizeTicker(rawSymbol) {
  let sym = rawSymbol.trim().toUpperCase();
  let isCanadian = false;
  let isVenture = false;

  if (sym.startsWith('TSE:') || sym.startsWith('TSX:')) {
    sym = sym.replace(/^(TSE:|TSX:)/, '') + '.TO';
    isCanadian = true;
  } else if (sym.startsWith('CVE:') || sym.startsWith('TSXV:')) {
    sym = sym.replace(/^(CVE:|TSXV:)/, '') + '.V';
    isCanadian = true;
    isVenture = true;
  } else if (sym.endsWith('.TO')) {
    isCanadian = true;
  } else if (sym.endsWith('.V')) {
    isCanadian = true;
    isVenture = true;
  } else if (sym.endsWith('.TRT')) {
    sym = sym.replace(/\.TRT$/, '.TO');
    isCanadian = true;
  } else if (sym.endsWith('.TRV')) {
    sym = sym.replace(/\.TRV$/, '.V');
    isCanadian = true;
    isVenture = true;
  }

  const rootTicker = sym.replace(/\.(TO|V)$/, '');
  const avSymbol = isCanadian ? (isVenture ? `${rootTicker}.TRV` : `${rootTicker}.TRT`) : sym;
  const usSymbol = DUAL_LISTED_US_MAP[rootTicker] || rootTicker;

  return { normalizedSymbol: sym, rootTicker, avSymbol, usSymbol, isCanadian };
}

function resetStateIfNew(cleanDisplay, presetKey, defaultCurr = 'USD', fallbackName = '') {
  const isSameTicker = state.symbol.toUpperCase() === cleanDisplay;
  if (!isSameTicker && presetKey && PRESETS[presetKey]) {
    state = clone(PRESETS[presetKey]);
  } else if (!isSameTicker) {
    state = {
      ...clone(PRESETS['TSE:T']),
      symbol: cleanDisplay,
      name: fallbackName || cleanDisplay,
      tradingCurrency: defaultCurr,
      reportingCurrency: defaultCurr,
      eps: 0,
      forwardEps: 0,
      fcfPerShare: 0,
      dividendPerShare: 0,
      revenuePerShare: 0,
      cashFlowPerShare: 0,
      ebitda: 0,
      netDebt: 0,
      shares: 0,
      manualMultiplesTarget: null
    };
  }
}

async function safeFetchJson(url) {
  try {
    const res = await fetch(url);
    const text = await res.text();
    if (!text) return null;
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return { _rawText: trimmed, _status: res.status };
    }
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

async function fetchJsonWithCorsFallback(targetUrl) {
  const proxies = [
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`
  ];

  for (const buildProxy of proxies) {
    try {
      const res = await fetch(buildProxy(targetUrl));
      if (!res.ok) continue;
      const text = await res.text();
      if (!text || text.trim().startsWith('<')) continue;
      return JSON.parse(text);
    } catch {
      // Try next proxy
    }
  }
  return null;
}

// Alpha Vantage Lookup (Supports both US and Canadian .TRT/.TRV)
async function fetchFromAlphaVantage(displaySymbol, avSymbol, isCanadian, { quoteOnly = false } = {}) {
  const avKey = getAvKey();
  if (!avKey) return null;

  const base = 'https://www.alphavantage.co/query';
  const encSym = encodeURIComponent(avSymbol);
  const encKey = encodeURIComponent(avKey);

  const quoteRes = await safeFetchJson(`${base}?function=GLOBAL_QUOTE&symbol=${encSym}&apikey=${encKey}`);
  const gq = quoteRes?.['Global Quote'];
  const livePrice = Number(gq?.['05. price']);

  if (!livePrice || isNaN(livePrice)) {
    return null;
  }

  const root = avSymbol.replace(/\.(TRT|TRV)$/, '');
  const presetKey = isCanadian ? (displaySymbol.startsWith('TSE:') ? displaySymbol : `TSE:${root}`) : null;

  resetStateIfNew(displaySymbol, presetKey, isCanadian ? 'CAD' : 'USD', avSymbol);
  state.symbol = displaySymbol;
  state.price = livePrice;
  state.tradingCurrency = isCanadian ? 'CAD' : 'USD';

  let hasFundamentals = Boolean(presetKey && PRESETS[presetKey]);

  if (!quoteOnly) {
    const ov = await safeFetchJson(`${base}?function=OVERVIEW&symbol=${encSym}&apikey=${encKey}`);
    if (ov && ov.Symbol) {
      const num = (val) => {
        const parsed = Number(val);
        return val !== null && val !== undefined && val !== 'None' && val !== '-' && !isNaN(parsed) && isFinite(parsed)
          ? parsed
          : null;
      };

      if (ov.Name) state.name = ov.Name;
      if (ov.Currency) state.reportingCurrency = ov.Currency.toUpperCase();

      const eps = num(ov.EPS);
      const fwdPe = num(ov.ForwardPE);
      const divPerShare = num(ov.DividendPerShare);
      const revPerShare = num(ov.RevenuePerShareTTM);
      const ebitda = num(ov.EBITDA);
      const shares = num(ov.SharesOutstanding);
      const trailingPe = num(ov.TrailingPE);

      if (eps !== null) state.eps = eps;
      if (fwdPe !== null && fwdPe > 0) {
        state.forwardEps = Number((livePrice / fwdPe).toFixed(2));
      } else if (eps !== null) {
        state.forwardEps = Number((eps * 1.06).toFixed(2));
      }
      if (divPerShare !== null) state.dividendPerShare = divPerShare;
      if (revPerShare !== null) state.revenuePerShare = revPerShare;
      if (ebitda !== null && ebitda > 0) state.ebitda = ebitda;
      if (shares !== null && shares > 0) state.shares = shares;
      if (trailingPe !== null && trailingPe > 0) {
        state.historicalMultiples = { ...(state.historicalMultiples || {}), pe: trailingPe };
      }

      hasFundamentals = Boolean(eps !== null || ebitda !== null || divPerShare !== null);
    }
  }

  state.manualMultiplesTarget = null;
  state.dataSource = isCanadian ? 'AV TSX Live' : 'AV Live';
  persistActive();

  return {
    symbol: state.symbol,
    price: state.price,
    hasFundamentals
  };
}

// Universal Yahoo Finance Lookup (Supports US, Canadian .TO/.V, and International tickers)
async function fetchFromYahoo(displaySymbol, yahooSymbol, isCanadian, { quoteOnly = false } = {}) {
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=5d`;
  const chartJson = await fetchJsonWithCorsFallback(chartUrl);
  const meta = chartJson?.chart?.result?.[0]?.meta;
  const livePrice = Number(meta?.regularMarketPrice);

  if (!livePrice || isNaN(livePrice)) {
    return null;
  }

  const presetKey = isCanadian
    ? (displaySymbol.startsWith('TSE:') ? displaySymbol : `TSE:${yahooSymbol.replace(/\.(TO|V)$/, '')}`)
    : null;
  const detectedCurr = (meta?.currency || (isCanadian ? 'CAD' : 'USD')).toUpperCase();

  resetStateIfNew(displaySymbol, presetKey, detectedCurr, meta?.shortName || meta?.longName || yahooSymbol);
  state.symbol = displaySymbol;
  state.price = livePrice;
  state.tradingCurrency = detectedCurr;
  state.reportingCurrency = detectedCurr;

  let hasFundamentals = Boolean(presetKey && PRESETS[presetKey]);

  if (!quoteOnly) {
    const modules = 'price,summaryDetail,defaultKeyStatistics,financialData';
    const summaryUrl = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(yahooSymbol)}?modules=${modules}`;
    const sumJson = await fetchJsonWithCorsFallback(summaryUrl);
    const res = sumJson?.quoteSummary?.result?.[0];

    if (res && (res.price || res.summaryDetail || res.financialData)) {
      const sd = res.summaryDetail || {};
      const ks = res.defaultKeyStatistics || {};
      const fd = res.financialData || {};
      const pr = res.price || {};

      const rawNum = (obj) => {
        const v = obj && typeof obj === 'object' ? obj.raw : obj;
        return typeof v === 'number' && isFinite(v) ? v : null;
      };

      if (pr.longName || pr.shortName) {
        state.name = pr.longName || pr.shortName;
      }

      const finCurr = (fd.financialCurrency || sd.currency || detectedCurr).toUpperCase();
      state.reportingCurrency = finCurr;

      const eps = rawNum(ks.trailingEps);
      const fwdEps = rawNum(ks.forwardEps);
      const divRate = rawNum(sd.dividendRate);
      const shares = rawNum(ks.sharesOutstanding);
      const ebitda = rawNum(fd.ebitda);
      const totalDebt = rawNum(fd.totalDebt);
      const totalCash = rawNum(fd.totalCash);
      const fcfTotal = rawNum(fd.freeCashflow);
      const revPerShare = rawNum(fd.revenuePerShare);
      const ocfTotal = rawNum(fd.operatingCashflow);

      if (eps !== null) state.eps = eps;
      if (fwdEps !== null) state.forwardEps = fwdEps;
      if (divRate !== null) state.dividendPerShare = divRate;
      if (shares !== null && shares > 0) state.shares = shares;
      if (ebitda !== null && ebitda > 0) state.ebitda = ebitda;
      if (totalDebt !== null) state.netDebt = totalDebt - (totalCash || 0);
      if (revPerShare !== null && revPerShare > 0) state.revenuePerShare = revPerShare;
      if (fcfTotal !== null && shares && shares > 0) {
        state.fcfPerShare = Number((fcfTotal / shares).toFixed(2));
      }
      if (ocfTotal !== null && shares && shares > 0) {
        state.cashFlowPerShare = Number((ocfTotal / shares).toFixed(2));
      }

      hasFundamentals = Boolean(eps !== null || ebitda !== null || divRate !== null);
    }
  }

  state.manualMultiplesTarget = null;
  state.dataSource = isCanadian ? 'TSX Live' : 'Yahoo Live';
  persistActive();

  return {
    symbol: state.symbol,
    price: state.price,
    hasFundamentals
  };
}

// Core FMP Fetcher (Returns null on Premium/Whitelist/Rate-limit errors so fallback can run)
async function executeFmpFetch(displaySymbol, fmpSymbol, { quoteOnly = false, convertUsToCad = false } = {}) {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  const encSym = encodeURIComponent(fmpSymbol);
  const encKey = encodeURIComponent(apiKey);
  const base = 'https://financialmodelingprep.com/stable';

  const quotePromise = safeFetchJson(`${base}/quote?symbol=${encSym}&apikey=${encKey}`);
  const fxPromise = convertUsToCad ? fetchLiveFxRate() : Promise.resolve(1);

  let profilePromise = Promise.resolve([]);
  let metricsPromise = Promise.resolve([]);
  let ratiosPromise = Promise.resolve([]);

  if (!quoteOnly) {
    profilePromise = safeFetchJson(`${base}/profile?symbol=${encSym}&apikey=${encKey}`);
    metricsPromise = safeFetchJson(`${base}/key-metrics-ttm?symbol=${encSym}&apikey=${encKey}`);
    ratiosPromise = safeFetchJson(`${base}/ratios-ttm?symbol=${encSym}&apikey=${encKey}`);
  }

  const [quoteRes, fxRate, profileRes, metricsRes, ratiosRes] = await Promise.all([
    quotePromise,
    fxPromise,
    profilePromise,
    metricsPromise,
    ratiosPromise
  ]);

  if (!quoteRes || quoteRes._rawText || quoteRes['Error Message']) {
    return null;
  }

  const q = Array.isArray(quoteRes) ? quoteRes[0] : null;
  if (!q || !q.price) {
    return null;
  }

  const p = Array.isArray(profileRes) ? profileRes[0] || {} : {};
  const m = Array.isArray(metricsRes) ? metricsRes[0] || {} : {};
  const r = Array.isArray(ratiosRes) ? ratiosRes[0] || {} : {};

  const num = (val) => {
    const parsed = Number(val);
    return val !== null && val !== undefined && !isNaN(parsed) && isFinite(parsed) ? parsed : null;
  };

  resetStateIfNew(displaySymbol, null, convertUsToCad ? 'CAD' : 'USD', p.companyName || q.name || displaySymbol);
  state.symbol = displaySymbol;

  if (convertUsToCad) {
    state.fxRate = fxRate;
    state.tradingCurrency = 'CAD';
    state.reportingCurrency = 'USD';
    state.price = Number((Number(q.price) * fxRate).toFixed(2));
  } else {
    state.price = Number(q.price);
    if (p.currency) {
      const curr = p.currency.toUpperCase();
      state.tradingCurrency = curr;
      state.reportingCurrency = curr;
    } else {
      state.tradingCurrency = 'USD';
      state.reportingCurrency = 'USD';
    }
  }

  if (q.name || p.companyName) {
    state.name = p.companyName || q.name;
  }

  const mcap = num(q.marketCap) || num(p.marketCap);
  const usdPrice = Number(q.price);
  const shares = num(q.sharesOutstanding) || (mcap && usdPrice > 0 ? Math.round(mcap / usdPrice) : null);
  if (shares && shares > 0) state.shares = shares;

  const pe = num(q.pe) || num(r.priceToEarningsRatioTTM);
  const eps = num(q.eps) || (pe && pe > 0 ? Number((usdPrice / pe).toFixed(2)) : null);
  if (eps !== null) {
    state.eps = eps;
    if (!state.forwardEps || !quoteOnly) {
      state.forwardEps = Number((eps * 1.08).toFixed(2));
    }
  }

  const lastDiv = num(p.lastDividend) || num(r.dividendPerShareTTM);
  if (lastDiv !== null && !quoteOnly) {
    state.dividendPerShare = lastDiv;
  }

  const fcfPerShare = num(r.freeCashFlowPerShareTTM) || num(m.freeCashFlowPerShareTTM);
  if (fcfPerShare !== null) state.fcfPerShare = Number(fcfPerShare.toFixed(2));

  const revPerShare = num(r.revenuePerShareTTM) || num(m.revenuePerShareTTM);
  if (revPerShare !== null) state.revenuePerShare = Number(revPerShare.toFixed(2));

  const ocfPerShare = num(r.operatingCashFlowPerShareTTM) || num(m.operatingCashFlowPerShareTTM);
  if (ocfPerShare !== null) state.cashFlowPerShare = Number(ocfPerShare.toFixed(2));

  const ev = num(m.enterpriseValueTTM);
  const evToEbitda = num(m.evToEBITDATTM) || num(r.enterpriseValueMultipleTTM);
  if (ev && evToEbitda && evToEbitda > 0) {
    state.ebitda = Math.round(ev / evToEbitda);
  }
  if (ev && mcap) {
    state.netDebt = Math.round(ev - mcap);
  }

  state.manualMultiplesTarget = null;
  state.dataSource = convertUsToCad ? 'FMP (US→CAD)' : 'FMP Live';
  persistActive();

  const hasFundamentals = Boolean(p.companyName || m.enterpriseValueTTM || r.priceToEarningsRatioTTM);

  return {
    symbol: state.symbol,
    price: state.price,
    hasFundamentals
  };
}

export async function fetchFromFmp(rawSymbol, { quoteOnly = false } = {}) {
  const { normalizedSymbol, avSymbol, usSymbol, isCanadian } = normalizeTicker(rawSymbol);
  const displaySymbol = rawSymbol.trim().toUpperCase();

  if (isCanadian) {
    // 1. Alpha Vantage TSX (.TRT / .TRV)
    const avResult = await fetchFromAlphaVantage(displaySymbol, avSymbol, true, { quoteOnly });
    if (avResult) return avResult;

    // 2. Yahoo Finance TSX (.TO / .V)
    const yahooResult = await fetchFromYahoo(displaySymbol, normalizedSymbol, true, { quoteOnly });
    if (yahooResult) return yahooResult;

    // 3. FMP Dual-Listed US ticker converted to CAD
    const fmpCadResult = await executeFmpFetch(displaySymbol, usSymbol, { quoteOnly, convertUsToCad: true });
    if (fmpCadResult) return fmpCadResult;

    // 4. Yahoo Finance Dual-Listed US ticker converted to CAD
    const yahooUsResult = await fetchFromYahoo(displaySymbol, usSymbol, false, { quoteOnly });
    if (yahooUsResult) {
      const fx = await fetchLiveFxRate();
      state.fxRate = fx;
      state.tradingCurrency = 'CAD';
      state.price = Number((state.price * fx).toFixed(2));
      state.dataSource = 'Yahoo (US→CAD)';
      persistActive();
      return { symbol: state.symbol, price: state.price, hasFundamentals: yahooUsResult.hasFundamentals };
    }

    throw new Error(`No live quote found for ${displaySymbol}`);
  }

  // US & International Tickers:
  // 1. FMP Live
  const fmpResult = await executeFmpFetch(displaySymbol, normalizedSymbol, { quoteOnly, convertUsToCad: false });
  if (fmpResult) return fmpResult;

  // 2. Alpha Vantage US
  const avUsResult = await fetchFromAlphaVantage(displaySymbol, normalizedSymbol, false, { quoteOnly });
  if (avUsResult) return avUsResult;

  // 3. Yahoo Finance Universal Fallback (handles FLUT and non-whitelisted FMP symbols)
  const yahooUsResult = await fetchFromYahoo(displaySymbol, normalizedSymbol, false, { quoteOnly });
  if (yahooUsResult) return yahooUsResult;

  throw new Error(`No live quote found for ${displaySymbol}`);
}

export function parsePastedFinancialText(rawText) {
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

  const price = extractNumber([/(?:Price|Current Price|Previous Close|Open)\s*[:	 ]+\$?([0-9]+\.[0-9]+)/i]);
  if (price !== null && price > 0) { state.price = price; updatedFields++; }

  const eps = extractNumber([/(?:EPS \(TTM\)|Diluted EPS|EPS)\s*[:	 ]+\$?(-?[0-9]+\.[0-9]+)/i]);
  if (eps !== null) { state.eps = eps; updatedFields++; }

  const fwdEps = extractNumber([/(?:Forward EPS|Est\.? EPS|Next Year EPS)\s*[:	 ]+\$?(-?[0-9]+\.[0-9]+)/i]);
  if (fwdEps !== null) { state.forwardEps = fwdEps; updatedFields++; }

  const div = extractNumber([/(?:Forward Dividend|Dividend \(Annual\)|Annual Dividend|Dividend Rate)\s*[:	 ]+\$?([0-9]+\.[0-9]+)/i]);
  if (div !== null) { state.dividendPerShare = div; updatedFields++; }

  const fcf = extractNumber([/(?:Free Cash Flow \/ Share|FCF \/ Share|FCF per Share)\s*[:	 ]+\$?(-?[0-9]+\.[0-9]+)/i]);
  if (fcf !== null) { state.fcfPerShare = fcf; updatedFields++; }

  const ebitda = extractNumber([/(?:EBITDA)\s*[:	 ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  if (ebitda !== null && ebitda > 1000) { state.ebitda = ebitda; updatedFields++; }

  const totalDebt = extractNumber([/(?:Total Debt)\s*[:	 ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  const totalCash = extractNumber([/(?:Total Cash|Cash & Equivalents)\s*[:	 ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  if (totalDebt !== null) { state.netDebt = totalDebt - (totalCash || 0); updatedFields++; }

  const shares = extractNumber([/(?:Shares Outstanding|Implied Shares Outstanding)\s*[:	 ]+([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  if (shares !== null && shares > 1000) { state.shares = shares; updatedFields++; }

  if (updatedFields > 0) {
    state.dataSource = 'Smart Paste';
    persistActive();
  }
  return updatedFields;
}
