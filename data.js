// data.js - State, Storage, Presets & Hybrid US (FMP) + Canadian (Keyless TSX) Lookup

export const STORAGE_WATCHLIST = 'bw_tri_watchlist_v4';
export const STORAGE_ACTIVE = 'bw_tri_active_v4';
export const STORAGE_FMP_KEY = 'bw_tri_fmp_key_v1';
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

  if (sym.startsWith('TSE:') || sym.startsWith('TSX:')) {
    sym = sym.replace(/^(TSE:|TSX:)/, '') + '.TO';
    isCanadian = true;
  } else if (sym.startsWith('CVE:') || sym.startsWith('TSXV:')) {
    sym = sym.replace(/^(CVE:|TSXV:)/, '') + '.V';
    isCanadian = true;
  } else if (sym.endsWith('.TO') || sym.endsWith('.V')) {
    isCanadian = true;
  } else if (sym.endsWith('.TRT')) {
    sym = sym.replace(/\.TRT$/, '.TO');
    isCanadian = true;
  } else if (sym.endsWith('.TRV')) {
    sym = sym.replace(/\.TRV$/, '.V');
    isCanadian = true;
  }

  return { normalizedSymbol: sym, isCanadian };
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

async function fetchCanadianFromYahoo(rawSymbol, yahooSymbol, { quoteOnly = false } = {}) {
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=5d`;
  const chartJson = await fetchJsonWithCorsFallback(chartUrl);
  const meta = chartJson?.chart?.result?.[0]?.meta;
  const livePrice = Number(meta?.regularMarketPrice);

  if (!livePrice || isNaN(livePrice)) {
    throw new Error(`No live TSX quote found for ${yahooSymbol}`);
  }

  const cleanDisplay = rawSymbol.trim().toUpperCase();
  const presetKey = cleanDisplay.startsWith('TSE:')
    ? cleanDisplay
    : `TSE:${yahooSymbol.replace(/\.(TO|V)$/, '')}`;

  const isSameTicker = state.symbol.toUpperCase() === cleanDisplay;
  if (!isSameTicker && PRESETS[presetKey]) {
    state = clone(PRESETS[presetKey]);
  } else if (!isSameTicker) {
    state = {
      ...clone(PRESETS['TSE:T']),
      symbol: cleanDisplay,
      name: meta?.shortName || meta?.longName || yahooSymbol,
      tradingCurrency: 'CAD',
      reportingCurrency: 'CAD',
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

  state.symbol = cleanDisplay;
  state.price = livePrice;
  if (meta?.currency) {
    state.tradingCurrency = meta.currency.toUpperCase();
  }

  let hasFundamentals = Boolean(PRESETS[presetKey]);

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

      const finCurr = (fd.financialCurrency || sd.currency || 'CAD').toUpperCase();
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
  state.dataSource = 'TSX Live';
  persistActive();

  return {
    symbol: state.symbol,
    price: state.price,
    hasFundamentals
  };
}

export async function fetchFromFmp(rawSymbol, { quoteOnly = false } = {}) {
  const { normalizedSymbol, isCanadian } = normalizeTicker(rawSymbol);

  // Route Canadian tickers (.TO / .V) to keyless TSX fallback since FMP free plan is US-only
  if (isCanadian) {
    return await fetchCanadianFromYahoo(rawSymbol, normalizedSymbol, { quoteOnly });
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Missing FMP API Key. Open Settings to add your key.');
  }

  const encSym = encodeURIComponent(normalizedSymbol);
  const encKey = encodeURIComponent(apiKey);
  const base = 'https://financialmodelingprep.com/stable';

  const quotePromise = fetch(`${base}/quote?symbol=${encSym}&apikey=${encKey}`).then((r) => r.json());

  let profilePromise = Promise.resolve([]);
  let metricsPromise = Promise.resolve([]);
  let ratiosPromise = Promise.resolve([]);

  if (!quoteOnly) {
    profilePromise = fetch(`${base}/profile?symbol=${encSym}&apikey=${encKey}`).then((r) => r.json()).catch(() => []);
    metricsPromise = fetch(`${base}/key-metrics-ttm?symbol=${encSym}&apikey=${encKey}`).then((r) => r.json()).catch(() => []);
    ratiosPromise = fetch(`${base}/ratios-ttm?symbol=${encSym}&apikey=${encKey}`).then((r) => r.json()).catch(() => []);
  }

  const [quoteRes, profileRes, metricsRes, ratiosRes] = await Promise.all([
    quotePromise,
    profilePromise,
    metricsPromise,
    ratiosPromise
  ]);

  const errMsg =
    quoteRes?.['Error Message'] ||
    profileRes?.['Error Message'] ||
    metricsRes?.['Error Message'];

  if (errMsg) {
    throw new Error(errMsg);
  }

  const q = Array.isArray(quoteRes) ? quoteRes[0] : null;
  if (!q || !q.price) {
    throw new Error(`No FMP data found for ${normalizedSymbol}`);
  }

  const p = Array.isArray(profileRes) ? profileRes[0] || {} : {};
  const m = Array.isArray(metricsRes) ? metricsRes[0] || {} : {};
  const r = Array.isArray(ratiosRes) ? ratiosRes[0] || {} : {};

  const num = (val) => {
    const parsed = Number(val);
    return val !== null && val !== undefined && !isNaN(parsed) && isFinite(parsed) ? parsed : null;
  };

  state.symbol = rawSymbol.trim().toUpperCase();
  state.price = Number(q.price);

  if (q.name || p.companyName) {
    state.name = p.companyName || q.name;
  }

  if (p.currency) {
    const curr = p.currency.toUpperCase();
    state.tradingCurrency = curr;
    state.reportingCurrency = curr;
  } else {
    state.tradingCurrency = 'USD';
    state.reportingCurrency = 'USD';
  }

  const mcap = num(q.marketCap) || num(p.marketCap);
  const shares = num(q.sharesOutstanding) || (mcap && state.price > 0 ? Math.round(mcap / state.price) : null);
  if (shares && shares > 0) state.shares = shares;

  const pe = num(q.pe) || num(r.priceToEarningsRatioTTM);
  const eps = num(q.eps) || (pe && pe > 0 ? Number((state.price / pe).toFixed(2)) : null);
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
  state.dataSource = 'FMP Live';
  persistActive();

  const hasFundamentals = Boolean(p.companyName || m.enterpriseValueTTM || r.priceToEarningsRatioTTM);

  return {
    symbol: state.symbol,
    price: state.price,
    hasFundamentals
  };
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

  const price = extractNumber([/(?:Price|Current Price|Previous Close|Open)\s*[:\t ]+\$?([0-9]+\.[0-9]+)/i]);
  if (price !== null && price > 0) { state.price = price; updatedFields++; }

  const eps = extractNumber([/(?:EPS \(TTM\)|Diluted EPS|EPS)\s*[:\t ]+\$?(-?[0-9]+\.[0-9]+)/i]);
  if (eps !== null) { state.eps = eps; updatedFields++; }

  const fwdEps = extractNumber([/(?:Forward EPS|Est\.? EPS|Next Year EPS)\s*[:\t ]+\$?(-?[0-9]+\.[0-9]+)/i]);
  if (fwdEps !== null) { state.forwardEps = fwdEps; updatedFields++; }

  const div = extractNumber([/(?:Forward Dividend|Dividend \(Annual\)|Annual Dividend|Dividend Rate)\s*[:\t ]+\$?([0-9]+\.[0-9]+)/i]);
  if (div !== null) { state.dividendPerShare = div; updatedFields++; }

  const fcf = extractNumber([/(?:Free Cash Flow \/ Share|FCF \/ Share|FCF per Share)\s*[:\t ]+\$?(-?[0-9]+\.[0-9]+)/i]);
  if (fcf !== null) { state.fcfPerShare = fcf; updatedFields++; }

  const ebitda = extractNumber([/(?:EBITDA)\s*[:\t ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  if (ebitda !== null && ebitda > 1000) { state.ebitda = ebitda; updatedFields++; }

  const totalDebt = extractNumber([/(?:Total Debt)\s*[:\t ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  const totalCash = extractNumber([/(?:Total Cash|Cash & Equivalents)\s*[:\t ]+\$?([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  if (totalDebt !== null) { state.netDebt = totalDebt - (totalCash || 0); updatedFields++; }

  const shares = extractNumber([/(?:Shares Outstanding|Implied Shares Outstanding)\s*[:\t ]+([0-9]+(?:\.[0-9]+)?)\s*([BMK])?/i]);
  if (shares !== null && shares > 1000) { state.shares = shares; updatedFields++; }

  if (updatedFields > 0) {
    state.dataSource = 'Smart Paste';
    persistActive();
  }
  return updatedFields;
}
