// data.js - State, Storage, Presets & Alpha Vantage Live Lookup

export const STORAGE_WATCHLIST = 'bw_tri_watchlist_v3';
export const STORAGE_ACTIVE = 'bw_tri_active_v3';
export const STORAGE_AV_KEY = 'bw_tri_av_key_v1';
export const DEFAULT_AV_KEY = '8AHQR6ZA0646L3F9';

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
  return localStorage.getItem(STORAGE_AV_KEY) || DEFAULT_AV_KEY;
}

export function setApiKey(key) {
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

function normalizeTickerForAlphaVantage(rawSymbol) {
  let sym = rawSymbol.trim().toUpperCase();
  let isCanadian = false;

  if (sym.startsWith('TSE:') || sym.startsWith('TSX:')) {
    sym = sym.replace(/^(TSE:|TSX:)/, '') + '.TRT';
    isCanadian = true;
  } else if (sym.startsWith('CVE:') || sym.startsWith('TSXV:')) {
    sym = sym.replace(/^(CVE:|TSXV:)/, '') + '.TRV';
    isCanadian = true;
  } else if (sym.endsWith('.TO')) {
    sym = sym.replace(/\.TO$/, '.TRT');
    isCanadian = true;
  } else if (sym.endsWith('.V')) {
    sym = sym.replace(/\.V$/, '.TRV');
    isCanadian = true;
  } else if (sym.endsWith('.TRT') || sym.endsWith('.TRV')) {
    isCanadian = true;
  }

  return { avSymbol: sym, isCanadian };
}

export async function fetchFromAlphaVantage(rawSymbol) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Missing Alpha Vantage API Key');
  }

  const { avSymbol, isCanadian } = normalizeTickerForAlphaVantage(rawSymbol);

  const quoteUrl = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(avSymbol)}&apikey=${encodeURIComponent(apiKey)}`;
  const overviewUrl = `https://www.alphavantage.co/query?function=OVERVIEW&symbol=${encodeURIComponent(avSymbol)}&apikey=${encodeURIComponent(apiKey)}`;

  const [quoteRes, ovRes] = await Promise.all([
    fetch(quoteUrl).then((r) => r.json()).catch(() => ({})),
    fetch(overviewUrl).then((r) => r.json()).catch(() => ({}))
  ]);

  if (quoteRes.Note || ovRes.Note || quoteRes.Information || ovRes.Information) {
    throw new Error('Alpha Vantage rate limit reached (25 req/day). Try again shortly.');
  }

  const gq = quoteRes['Global Quote'] || {};
  const livePrice = parseFloat(gq['05. price']);
  const hasOverview = Boolean(ovRes && ovRes.Symbol);

  if ((!livePrice || isNaN(livePrice)) && !hasOverview) {
    throw new Error(`No Alpha Vantage data found for ${avSymbol}`);
  }

  const num = (val) => {
    const parsed = parseFloat(val);
    return !isNaN(parsed) && isFinite(parsed) ? parsed : null;
  };

  const shares = num(ovRes.SharesOutstanding);
  const revTtm = num(ovRes.RevenueTTM);
  const ebitda = num(ovRes.EBITDA);
  const eps = num(ovRes.EPS);
  const fwdPe = num(ovRes.ForwardPE);
  const divPerShare = num(ovRes.DividendPerShare);
  const divYieldPct = num(ovRes.DividendYield);

  if (livePrice && livePrice > 0) {
    state.price = livePrice;
  }
  if (ovRes.Name) {
    state.name = ovRes.Name;
  }
  if (ovRes.Currency) {
    state.reportingCurrency = ovRes.Currency.toUpperCase();
  } else if (isCanadian) {
    state.reportingCurrency = 'CAD';
  }
  if (isCanadian) {
    state.tradingCurrency = 'CAD';
  } else if (ovRes.Currency) {
    state.tradingCurrency = ovRes.Currency.toUpperCase();
  }

  if (eps !== null) state.eps = eps;
  if (fwdPe && fwdPe > 0 && state.price > 0) {
    state.forwardEps = Number((state.price / fwdPe).toFixed(2));
  } else if (eps !== null) {
    state.forwardEps = eps;
  }
  if (divPerShare !== null) {
    state.dividendPerShare = divPerShare;
  } else if (divYieldPct !== null && state.price > 0) {
    state.dividendPerShare = Number((state.price * divYieldPct).toFixed(3));
  }

  if (shares !== null && shares > 0) state.shares = shares;
  if (ebitda !== null && ebitda > 0) state.ebitda = ebitda;
  if (revTtm !== null && shares && shares > 0) {
    state.revenuePerShare = Number((revTtm / shares).toFixed(2));
  }

  state.symbol = rawSymbol.trim().toUpperCase();
  state.manualMultiplesTarget = null;
  state.dataSource = 'Alpha Vantage Live';
  persistActive();

  return {
    symbol: state.symbol,
    price: state.price,
    hasOverview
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
