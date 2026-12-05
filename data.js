// data.js - State, Storage, Presets & Financial Modeling Prep (FMP) Live Lookup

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

function normalizeTickerForFmp(rawSymbol) {
  let sym = rawSymbol.trim().toUpperCase();
  let isCanadian = false;

  if (sym.startsWith('TSE:') || sym.startsWith('TSX:')) {
    sym = sym.replace(/^(TSE:|TSX:)/, '') + '.TO';
    isCanadian = true;
  } else if (sym.startsWith('CVE:') || sym.startsWith('TSXV:')) {
    sym = sym.replace(/^(CVE:|TSXV:)/, '') + '.V';
    isCanadian = true;
  } else if (sym.endsWith('.TRT')) {
    sym = sym.replace(/\.TRT$/, '.TO');
    isCanadian = true;
  } else if (sym.endsWith('.TRV')) {
    sym = sym.replace(/\.TRV$/, '.V');
    isCanadian = true;
  } else if (sym.endsWith('.TO') || sym.endsWith('.V')) {
    isCanadian = true;
  }

  return { fmpSymbol: sym, isCanadian };
}

function firstItem(payload) {
  if (Array.isArray(payload) && payload.length > 0) return payload[0];
  if (payload && typeof payload === 'object' && !payload['Error Message']) return payload;
  return null;
}

function numVal(...candidates) {
  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    const parsed = Number(val);
    if (!isNaN(parsed) && isFinite(parsed)) return parsed;
  }
  return null;
}

export async function fetchFromFmp(rawSymbol, { quoteOnly = false } = {}) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Missing FMP API Key');
  }

  const { fmpSymbol, isCanadian } = normalizeTickerForFmp(rawSymbol);
  const encSym = encodeURIComponent(fmpSymbol);
  const encKey = encodeURIComponent(apiKey);
  const base = 'https://financialmodelingprep.com/stable';

  const quoteUrl = `${base}/quote?symbol=${encSym}&apikey=${encKey}`;

  if (quoteOnly) {
    const qRaw = await fetch(quoteUrl).then((r) => r.json());
    if (qRaw && qRaw['Error Message']) {
      throw new Error(qRaw['Error Message']);
    }
    const q = firstItem(qRaw);
    if (!q || !numVal(q.price)) {
      throw new Error(`No live FMP quote found for ${fmpSymbol}`);
    }
    state.price = numVal(q.price);
    if (q.name && !state.name) state.name = q.name;
    state.dataSource = 'FMP Live';
    persistActive();
    return {
      symbol: state.symbol,
      price: state.price,
      hasFundamentals: true
    };
  }

  const profileUrl = `${base}/profile?symbol=${encSym}&apikey=${encKey}`;
  const metricsUrl = `${base}/key-metrics-ttm?symbol=${encSym}&apikey=${encKey}`;
  const ratiosUrl = `${base}/ratios-ttm?symbol=${encSym}&apikey=${encKey}`;

  const [qRaw, pRaw, mRaw, rRaw] = await Promise.all([
    fetch(quoteUrl).then((r) => r.json()).catch(() => null),
    fetch(profileUrl).then((r) => r.json()).catch(() => null),
    fetch(metricsUrl).then((r) => r.json()).catch(() => null),
    fetch(ratiosUrl).then((r) => r.json()).catch(() => null)
  ]);

  const errMsg = [qRaw, pRaw, mRaw, rRaw].find((x) => x && x['Error Message'])?.['Error Message'];
  if (errMsg) {
    throw new Error(errMsg);
  }

  const q = firstItem(qRaw);
  const p = firstItem(pRaw);
  const m = firstItem(mRaw);
  const r = firstItem(rRaw);

  const livePrice = numVal(q?.price, p?.price);
  const hasFundamentals = Boolean(p || m || r);

  if (!livePrice && !hasFundamentals) {
    throw new Error(`No FMP data found for ${fmpSymbol}`);
  }

  if (livePrice && livePrice > 0) {
    state.price = livePrice;
  }

  const companyName = p?.companyName || q?.name;
  if (companyName) {
    state.name = companyName;
  }

  const repCurr = (p?.currency || q?.currency || (isCanadian ? 'CAD' : 'USD')).toUpperCase();
  state.reportingCurrency = repCurr;
  state.tradingCurrency = isCanadian ? 'CAD' : repCurr;

  const marketCap = numVal(q?.marketCap, p?.mktCap, p?.marketCap, m?.marketCapTTM, m?.marketCap);
  let shares = numVal(q?.sharesOutstanding, p?.sharesOutstanding);
  if ((!shares || shares <= 0) && marketCap && state.price > 0) {
    shares = Math.round(marketCap / state.price);
  }
  if (shares && shares > 0) {
    state.shares = shares;
  }

  const peRatio = numVal(q?.pe, r?.priceToEarningsRatioTTM, r?.peRatioTTM);
  let eps = numVal(q?.eps, p?.eps, r?.netIncomePerShareTTM, m?.netIncomePerShareTTM);
  if ((eps === null || eps === 0) && peRatio && peRatio > 0 && state.price > 0) {
    eps = Number((state.price / peRatio).toFixed(2));
  }
  if (eps !== null) {
    state.eps = Number(eps.toFixed(2));
    state.forwardEps = Number((eps * 1.08).toFixed(2));
  }

  const fcfPerShare = numVal(r?.freeCashFlowPerShareTTM, m?.freeCashFlowPerShareTTM);
  if (fcfPerShare !== null) {
    state.fcfPerShare = Number(fcfPerShare.toFixed(2));
  }

  const cfPerShare = numVal(r?.operatingCashFlowPerShareTTM, m?.operatingCashFlowPerShareTTM);
  if (cfPerShare !== null) {
    state.cashFlowPerShare = Number(cfPerShare.toFixed(2));
  }

  const revPerShare = numVal(r?.revenuePerShareTTM, m?.revenuePerShareTTM);
  if (revPerShare !== null) {
    state.revenuePerShare = Number(revPerShare.toFixed(2));
  }

  const divYieldRaw = numVal(r?.dividendYieldTTM, m?.dividendYieldTTM);
  let divPerShare = numVal(p?.lastDiv, p?.lastDividend, r?.dividendPerShareTTM, m?.dividendPerShareTTM);
  if ((divPerShare === null || divPerShare === 0) && divYieldRaw && divYieldRaw > 0 && state.price > 0) {
    const yieldDec = divYieldRaw > 1 ? divYieldRaw / 100 : divYieldRaw;
    divPerShare = Number((state.price * yieldDec).toFixed(3));
  }
  if (divPerShare !== null) {
    state.dividendPerShare = divPerShare;
  }

  const ev = numVal(m?.enterpriseValueTTM, m?.enterpriseValue);
  const evToEbitda = numVal(m?.evToEBITDATTM, m?.enterpriseValueOverEBITDATTM, r?.enterpriseValueMultipleTTM);
  if (ev && marketCap) {
    state.netDebt = Math.round(ev - marketCap);
  }
  if (ev && evToEbitda && evToEbitda > 0) {
    state.ebitda = Math.round(ev / evToEbitda);
  }

  state.symbol = rawSymbol.trim().toUpperCase();
  state.manualMultiplesTarget = null;
  state.dataSource = 'FMP Live';
  persistActive();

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
