import {
  PRESETS,
  getState,
  setState,
  patchState,
  getWatchlist,
  loadStorage,
  persistActive,
  saveToWatchlist,
  deleteFromWatchlist,
  replaceWatchlist,
  getApiKey,
  setApiKey,
  getAvKey,
  setAvKey,
  fetchLiveFxRate,
  fetchFromFmp,
  parsePastedFinancialText,
  clone
} from './data.js?v=6';

import {
  fmtMoney,
  fmtPct,
  fmtCompact,
  computeValuation,
  computeGaugePositions
} from './valuation.js?v=4';

let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function setText(id, txt) {
  const el = document.getElementById(id);
  if (el) el.textContent = txt;
}

function bindVal(id, val) {
  const el = document.getElementById(id);
  if (el && document.activeElement !== el) {
    el.value = val ?? '';
  }
}

function buildRulerTicks() {
  const ruler = document.getElementById('ruler-ticks');
  if (!ruler || ruler.children.length > 0) return;
  for (let i = 0; i <= 28; i++) {
    const tick = document.createElement('span');
    tick.className = 'gauge-tick' + (i % 4 === 0 ? ' major' : '');
    ruler.appendChild(tick);
  }
}

function updateGaugeUI(v) {
  const pos = computeGaugePositions(v);
  if (!pos) return;

  const setLeft = (id, pct) => {
    const el = document.getElementById(id);
    if (el) el.style.left = `${pct}%`;
  };

  setLeft('marker-floor', pos.pFloor);
  setLeft('marker-buy', pos.pBuy);
  setLeft('marker-current', pos.pCurr);
  setLeft('marker-intrinsic', pos.pInt);

  setLeft('top-lbl-buy', pos.topBuy);
  setLeft('top-lbl-current', pos.topCurr);
  setLeft('bot-lbl-floor', pos.botFloor);
  setLeft('bot-lbl-buy', pos.botBuy);
  setLeft('bot-lbl-current', pos.botCurr);
  setLeft('bot-lbl-intrinsic', pos.botInt);
}

export function renderAll() {
  const state = getState();
  const v = computeValuation(state);

  setText('hero-symbol', state.symbol.replace(':', ': '));
  setText('hero-name', state.name || state.symbol);
  setText(
    'hero-metrics-line',
    `P/E ${v.currentPe.toFixed(1)} • Fwd ${v.forwardPe.toFixed(1)} • Div Yield ${v.divYield.toFixed(1)}%`
  );

  const priceInp = document.getElementById('hero-price-input');
  if (priceInp && document.activeElement !== priceInp) {
    priceInp.value = Number(state.price).toFixed(2);
  }
  setText('hero-currency', state.tradingCurrency);

  const badge = document.getElementById('hero-upside-pill');
  if (badge) {
    badge.textContent = `${fmtPct(v.upsidePct)} Upside`;
    badge.classList.toggle('negative', v.upsidePct < 0);
  }

  const srcBadge = document.getElementById('data-source-badge');
  if (srcBadge) {
    srcBadge.textContent = state.dataSource || 'Preset';
    srcBadge.classList.toggle('live', (state.dataSource || '').includes('Live') || (state.dataSource || '').includes('FMP'));
  }

  setText('val-top-buy', fmtMoney(v.buyLimit));
  setText('val-top-current', fmtMoney(v.price));
  setText('val-bot-floor', fmtMoney(v.yieldFloor));
  setText('val-bot-buy', fmtMoney(v.buyLimit));
  setText('val-bot-current', fmtMoney(v.price));
  setText('val-bot-intrinsic', fmtMoney(v.intrinsicValue));

  const activeMos = Number(state.marginOfSafety) > 1
    ? Number(state.marginOfSafety) / 100
    : Number(state.marginOfSafety);

  document.querySelectorAll('.mos-btn').forEach((btn) => {
    btn.classList.toggle('active', Math.abs(Number(btn.dataset.mos) - activeMos) < 0.001);
  });

  setText('tri-multiples-val', fmtMoney(v.multiplesMean));
  setText(
    'tri-multiples-sub',
    state.manualMultiplesTarget ? 'Custom Target Override' : 'EV/EBITDA • P/E • P/CF • P/S'
  );
  setText('tri-rdcf-val', `${v.impliedGrowth.toFixed(1)}% vs ${v.effGrowth.toFixed(1)}% Est`);
  setText('tri-rdcf-sub', `${Number(state.discountRate || 8.5).toFixed(1)}% WACC • 5Y FCF`);
  setText('tri-yield-val', fmtMoney(v.yieldFloor));
  setText('tri-yield-sub', `at ${v.peakYield.toFixed(1)}% Peak Yield`);

  document.querySelectorAll('.scen-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scen === state.scenario);
  });

  const gSlider = document.getElementById('slider-growth');
  const mSlider = document.getElementById('slider-mult');
  if (gSlider) gSlider.value = state.epsGrowth5Y;
  if (mSlider) mSlider.value = state.terminalMultiple;
  setText('slider-growth-val', `${Number(state.epsGrowth5Y).toFixed(1)}%`);
  setText('slider-mult-val', `${Number(state.terminalMultiple).toFixed(1)}x`);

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
  bindVal('inp-mult-target', state.manualMultiplesTarget ?? '');
  bindVal('inp-wacc', state.discountRate);
  bindVal('inp-rev', state.revenuePerShare);
  bindVal('inp-cf', state.cashFlowPerShare);
  bindVal('inp-ebitda', state.ebitda);
  bindVal('inp-netdebt', state.netDebt);
  bindVal('inp-shares', state.shares);

  const hist = state.historicalMultiples || {};
  bindVal('inp-hist-evebitda', hist.evEbitda);
  bindVal('inp-hist-pe', hist.pe);
  bindVal('inp-hist-pcf', hist.pcf);
  bindVal('inp-hist-ps', hist.ps);

  setText('stat-mcap', fmtCompact(v.marketCap));
  setText('stat-ev', fmtCompact(v.impliedEv));

  buildRulerTicks();
  updateGaugeUI(v);
}

async function handleLiveFetch(rawTicker, { quoteOnly = false } = {}) {
  const ticker = (rawTicker || '').trim().toUpperCase();
  if (!ticker) {
    showToast('Enter a stock ticker (e.g. TSE:T, ENB.TO, AAPL)');
    return false;
  }

  showToast(quoteOnly ? `Refreshing live quote for ${ticker}...` : `Fetching live data for ${ticker}...`);
  try {
    const result = await fetchFromFmp(ticker, { quoteOnly });
    persistActive();
    renderAll();
    const note = quoteOnly
      ? `Updated live quote for ${result.symbol}`
      : result.hasFundamentals
        ? `Loaded live quote & fundamentals for ${result.symbol}`
        : `Loaded live quote for ${result.symbol} (edit fundamentals in drawer if needed)`;
    showToast(note);
    return true;
  } catch (err) {
    showToast(err.message || 'Live lookup failed');
    return false;
  }
}

function renderWatchlist() {
  const container = document.getElementById('watchlist-list');
  if (!container) return;
  const list = getWatchlist();
  container.innerHTML = '';

  list.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'wl-item';
    row.innerHTML = `
      <div class="wl-main">
        <div class="wl-sym">${item.symbol} <span class="wl-sub-name">${item.name || ''}</span></div>
        <div class="wl-meta">${fmtMoney(item.price)} ${item.tradingCurrency} • Div ${fmtMoney(item.dividendPerShare)}</div>
      </div>
      <div class="wl-actions">
        <button type="button" class="pill-btn wl-refresh" data-refresh="${idx}">Live</button>
        <button type="button" class="pill-btn danger-btn" data-del="${idx}">Delete</button>
      </div>
    `;

    row.querySelector('.wl-main').addEventListener('click', () => {
      setState(clone(item));
      persistActive();
      renderAll();
      document.getElementById('watchlist-modal')?.classList.add('hidden');
      showToast(`Loaded ${item.symbol}`);
    });

    row.querySelector('[data-refresh]').addEventListener('click', async (e) => {
      e.stopPropagation();
      setState(clone(item));
      await handleLiveFetch(item.symbol, { quoteOnly: true });
      saveToWatchlist();
      renderWatchlist();
    });

    row.querySelector('[data-del]').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteFromWatchlist(idx);
      renderWatchlist();
    });

    container.appendChild(row);
  });
}

function setupListeners() {
  document.getElementById('hero-price-input')?.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    if (!isNaN(val) && val >= 0) {
      patchState({ price: val, dataSource: 'Manual Price' });
      persistActive();
      renderAll();
    }
  });

  document.getElementById('refresh-live-btn')?.addEventListener('click', async () => {
    const state = getState();
    const src = state.dataSource || '';
    const isSameTickerLive = src.includes('Live') || src.includes('FMP') || src.includes('Preset');
    await handleLiveFetch(state.symbol, { quoteOnly: isSameTickerLive });
  });

  document.querySelectorAll('.mos-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = Number(btn.dataset.mos);
      patchState({ marginOfSafety: raw < 1 ? Math.round(raw * 100) : raw });
      persistActive();
      renderAll();
    });
  });

  document.querySelectorAll('.scen-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      patchState({ scenario: btn.dataset.scen });
      persistActive();
      renderAll();
    });
  });

  document.getElementById('slider-growth')?.addEventListener('input', (e) => {
    patchState({ epsGrowth5Y: Number(e.target.value) });
    persistActive();
    renderAll();
  });

  document.getElementById('slider-mult')?.addEventListener('input', (e) => {
    patchState({ terminalMultiple: Number(e.target.value) });
    persistActive();
    renderAll();
  });

  const drawer = document.getElementById('details-drawer');
  const toggleBtn = document.getElementById('toggle-details-btn');
  const chevron = document.getElementById('drawer-chevron');
  toggleBtn?.addEventListener('click', () => {
    if (!drawer) return;
    const isHidden = drawer.classList.toggle('hidden');
    toggleBtn.setAttribute('aria-expanded', String(!isHidden));
    if (chevron) chevron.textContent = isHidden ? '▾' : '▴';
  });

  const settingsModal = document.getElementById('settings-modal');
  const openSettings = () => {
    const keyInp = document.getElementById('fmp-key-input');
    if (keyInp) keyInp.value = getApiKey();
    const avInp = document.getElementById('av-key-input');
    if (avInp) avInp.value = getAvKey();
    const tickInp = document.getElementById('quick-ticker-input');
    if (tickInp) tickInp.value = getState().symbol;
    settingsModal?.classList.remove('hidden');
  };

  document.getElementById('open-settings-btn')?.addEventListener('click', openSettings);
  document.getElementById('edit-symbol-btn')?.addEventListener('click', () => {
    openSettings();
    setTimeout(() => document.getElementById('quick-ticker-input')?.focus(), 50);
  });
  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    settingsModal?.classList.add('hidden');
  });

  document.getElementById('quick-fetch-btn')?.addEventListener('click', async () => {
    const tick = document.getElementById('quick-ticker-input')?.value;
    const ok = await handleLiveFetch(tick, { quoteOnly: false });
    if (ok) settingsModal?.classList.add('hidden');
  });

  document.getElementById('quick-ticker-input')?.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const ok = await handleLiveFetch(e.target.value, { quoteOnly: false });
      if (ok) settingsModal?.classList.add('hidden');
    }
  });

  document.getElementById('save-fmp-btn')?.addEventListener('click', () => {
    const val = document.getElementById('fmp-key-input')?.value || '';
    setApiKey(val);
    showToast('Saved FMP API Key');
  });

  document.getElementById('save-av-btn')?.addEventListener('click', () => {
    const val = document.getElementById('av-key-input')?.value || '';
    setAvKey(val);
    showToast('Saved Alpha Vantage API Key');
  });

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
      const count = parsePastedFinancialText(pasteBox.value);
      if (count > 0) {
        persistActive();
        renderAll();
        pasteModal?.classList.add('hidden');
        showToast(`Extracted ${count} metrics from pasted data`);
      } else {
        showToast('Could not detect standard labels. Try copying the financial summary table.');
      }
    }
  });

  document.getElementById('load-preset-telus')?.addEventListener('click', () => {
    setState(clone(PRESETS['TSE:T']));
    persistActive();
    renderAll();
    pasteModal?.classList.add('hidden');
    showToast('Loaded TSE: T (TELUS Corp)');
  });

  document.getElementById('load-preset-aqn')?.addEventListener('click', () => {
    setState(clone(PRESETS['TSE:AQN']));
    persistActive();
    renderAll();
    pasteModal?.classList.add('hidden');
    showToast('Loaded TSE: AQN');
  });

  const wlModal = document.getElementById('watchlist-modal');
  document.getElementById('open-watchlist-btn')?.addEventListener('click', () => {
    renderWatchlist();
    wlModal?.classList.remove('hidden');
  });

  document.getElementById('close-watchlist-btn')?.addEventListener('click', () => {
    wlModal?.classList.add('hidden');
  });

  document.getElementById('save-watchlist-btn')?.addEventListener('click', () => {
    const saved = saveToWatchlist();
    renderWatchlist();
    showToast(`Saved ${saved.symbol} to Watchlist`);
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  const bindText = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      patchState({ [key]: e.target.value.trim() });
      persistActive();
      renderAll();
    });
  };
  const bindNum = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      patchState({ [key]: Number(e.target.value) || 0 });
      persistActive();
      renderAll();
    });
  };
  const bindHist = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      const state = getState();
      const historicalMultiples = { ...(state.historicalMultiples || {}), [key]: Number(e.target.value) || 0 };
      patchState({ historicalMultiples });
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

  document.getElementById('inp-mult-target')?.addEventListener('change', (e) => {
    const raw = e.target.value.trim();
    patchState({ manualMultiplesTarget: raw === '' ? null : Number(raw) || 0 });
    persistActive();
    renderAll();
  });

  bindHist('inp-hist-evebitda', 'evEbitda');
  bindHist('inp-hist-pe', 'pe');
  bindHist('inp-hist-pcf', 'pcf');
  bindHist('inp-hist-ps', 'ps');

  document.getElementById('refresh-fx-btn')?.addEventListener('click', async () => {
    const fx = await fetchLiveFxRate();
    patchState({ fxRate: fx });
    persistActive();
    renderAll();
    showToast(`Live USD/CAD: ${fx.toFixed(4)}`);
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const payload = {
      app: 'BlueWaveValuation',
      version: 6,
      exportedAt: new Date().toISOString(),
      watchlist: getWatchlist()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluewave-valuation-${new Date().toISOString().slice(0, 10)}.json`;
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
        const count = replaceWatchlist(list);
        renderAll();
        renderWatchlist();
        showToast(`Imported ${count} stocks`);
      }
    } catch {
      showToast('Invalid JSON file');
    }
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
