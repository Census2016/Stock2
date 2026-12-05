// valuation.js - Pure 3-Engine Valuation Math & Gauge Positioning

export function fmtMoney(v) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '$0.00';
  return '$' + Number(v).toFixed(2);
}

export function fmtPct(v, showPlus = true) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '0.0%';
  const sign = v > 0 && showPlus ? '+' : '';
  return `${sign}${Number(v).toFixed(1)}%`;
}

export function fmtCompact(v) {
  if (!v || isNaN(v)) return '$0';
  const abs = Math.abs(v);
  if (abs >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  return '$' + Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
}

export function getCurrencyMultiplier(state) {
  if (state.tradingCurrency === 'CAD' && state.reportingCurrency === 'USD') {
    return Number(state.fxRate) || 1.415;
  }
  if (state.tradingCurrency === 'USD' && state.reportingCurrency === 'CAD') {
    return 1 / (Number(state.fxRate) || 1.415);
  }
  return 1;
}

export function solveReverseDcfGrowth(price, fcfPerShare, discountRatePct, terminalMult) {
  if (price <= 0 || fcfPerShare <= 0) return 0;
  const r = Math.max(0.03, (Number(discountRatePct) || 8.5) / 100);
  const tMult = Math.max(5, Number(terminalMult) || 15);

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

export function computeDcfIntrinsic(fcfPerShare, growthPct, discountRatePct, terminalMult) {
  if (fcfPerShare <= 0) return 0;
  const g = (Number(growthPct) ?? 0) / 100;
  const r = Math.max(0.03, (Number(discountRatePct) || 8.5) / 100);
  const tMult = Math.max(5, Number(terminalMult) || 15);
  let pv = 0;
  let cf = fcfPerShare;
  for (let yr = 1; yr <= 5; yr++) {
    cf = cf * (1 + g);
    pv += cf / Math.pow(1 + r, yr);
  }
  const terminalVal = (cf * tMult) / Math.pow(1 + r, 5);
  return pv + terminalVal;
}

export function computeValuation(state) {
  const price = Number(state.price) || 0;
  const fxMult = getCurrencyMultiplier(state);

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

  const rawGrowth = state.epsGrowth5Y !== undefined && state.epsGrowth5Y !== null
    ? Number(state.epsGrowth5Y)
    : 5;
  const effGrowth = Math.max(-10, (isNaN(rawGrowth) ? 5 : rawGrowth) + growthAdj);
  const effTermMult = Math.max(6, (Number(state.terminalMultiple) || 15) + multAdj);
  const discountRate = Math.max(0.03, (Number(state.discountRate) || 8.5) / 100);

  // Engine 1: Multiples Mean (only weight metrics with valid positive fundamentals)
  const hist = state.historicalMultiples || {};
  const w = state.weights || { evEbitda: 35, pe: 30, pcf: 25, ps: 10 };

  const components = [];
  if (ebitda > 0 && shares > 0) {
    const targetEv = ebitda * (Number(hist.evEbitda) || 10);
    const targetMcap = Math.max(0, targetEv - netDebt);
    components.push({ val: targetMcap / shares, weight: Number(w.evEbitda) || 0 });
  }
  if (eps > 0) {
    components.push({ val: eps * (Number(hist.pe) || effTermMult), weight: Number(w.pe) || 0 });
  }
  if (cf > 0) {
    components.push({ val: cf * (Number(hist.pcf) || 8), weight: Number(w.pcf) || 0 });
  }
  if (rev > 0) {
    components.push({ val: rev * (Number(hist.ps) || 1.8), weight: Number(w.ps) || 0 });
  }

  const activeWeightSum = components.reduce((sum, item) => sum + item.weight, 0);
  const hasValidMultiples = components.length > 0 && activeWeightSum > 0;

  let multiplesMean = hasValidMultiples
    ? components.reduce((sum, item) => sum + item.val * item.weight, 0) / activeWeightSum
    : price;

  const hasManualOverride = state.manualMultiplesTarget !== null &&
    state.manualMultiplesTarget !== undefined &&
    Number(state.manualMultiplesTarget) > 0;

  if (hasManualOverride) {
    multiplesMean = Number(state.manualMultiplesTarget);
  }

  if (hasValidMultiples || hasManualOverride) {
    if (scen === 'bear') multiplesMean *= 0.88;
    if (scen === 'bull') multiplesMean *= 1.14;
  }

  // Engine 2: Reverse DCF & Forward DCF
  const baseFcf = fcf > 0 ? fcf : (eps > 0 ? eps * 0.85 : 0);
  const impliedGrowth = solveReverseDcfGrowth(price, baseFcf, state.discountRate, effTermMult);
  const dcfIntrinsic = computeDcfIntrinsic(baseFcf, effGrowth, state.discountRate, effTermMult);

  // Forward EPS terminal value blend
  const baseEps = fwdEps > 0 ? fwdEps : eps;
  const projectedEps5Y = baseEps > 0 ? baseEps * Math.pow(1 + effGrowth / 100, 4) : 0;
  const terminalEpsPrice = projectedEps5Y > 0
    ? (projectedEps5Y * effTermMult) / Math.pow(1 + discountRate, 5)
    : 0;

  const validEngines = [
    (hasValidMultiples || hasManualOverride) ? multiplesMean : 0,
    dcfIntrinsic,
    terminalEpsPrice
  ].filter((x) => x > 0);

  const intrinsicValue = validEngines.length
    ? validEngines.reduce((a, b) => a + b, 0) / validEngines.length
    : price;

  // Engine 3: Yield Floor
  const peakYield = Number(state.peakYield) || 7.5;
  const yieldFloor = div > 0 && peakYield > 0 ? div / (peakYield / 100) : intrinsicValue * 0.72;

  // Margin of Safety Buy Limit (supports both decimal e.g. 0.15 and whole percent e.g. 15)
  const rawMos = Number(state.marginOfSafety);
  const mosFraction = isNaN(rawMos) ? 0.15 : (rawMos >= 1 ? rawMos / 100 : rawMos);
  const buyLimit = intrinsicValue * (1 - mosFraction);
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

export function computeGaugePositions(v) {
  const vals = [v.yieldFloor, v.buyLimit, v.price, v.intrinsicValue].filter((x) => x > 0);
  if (vals.length === 0) return null;

  const minVal = Math.min(...vals) * 0.92;
  const maxVal = Math.max(...vals) * 1.06;
  const span = Math.max(maxVal - minVal, 0.01);

  const toPct = (val) => Math.max(7, Math.min(93, ((val - minVal) / span) * 100));
  const clamp = (pct, min, max) => Math.max(min, Math.min(max, pct));

  const pFloor = toPct(v.yieldFloor);
  const pBuy = toPct(v.buyLimit);
  const pCurr = toPct(v.price);
  const pInt = toPct(v.intrinsicValue);

  return {
    pFloor: clamp(pFloor, 6, 94),
    pBuy: clamp(pBuy, 6, 94),
    pCurr: clamp(pCurr, 6, 94),
    pInt: clamp(pInt, 6, 94),
    topBuy: clamp(pBuy, 14, 72),
    topCurr: clamp(pCurr, 26, 86),
    botFloor: clamp(pFloor, 10, 32),
    botBuy: clamp(pBuy, 28, 56),
    botCurr: clamp(pCurr, 46, 74),
    botInt: clamp(pInt, 72, 90)
  };
}
