// ==UserScript==
// @name         JASH VIP ULTIMATE 1 — WinGo BIG & SMALL Prediction HUD & AutoBet (1M & 30S)
// @namespace    https://github.com/jash0388/jashvip
// @version      64.0
// @description  👑 JASH VIP V64.0 · ANSH X VIP Prediction, Min-2-Bets-Per-Cycle then Play Until Loss + 1-15 RNG Wait + /live Dashboard, Take Profit & Guaranteed Martingale.
// @match        *://*.raxiwin.club/*
// @match        *://*.raxiwin.*/*
// @match        *://*.dmplay0.com/*
// @match        *://*.dmplay*.com/*
// @match        *://*.dmfirst7.com/*
// @match        *://*.dmfirst0.com/*
// @match        *://*.dmfirst*.com/*
// @match        *://*.in999vv.com/*
// @match        *://*.in999*.com/*
// @match        *://*.us3b7o.com/*
// @match        *://*.daman*.com/*
// @match        *://*.tiranga*.com/*
// @match        *://*.bdg*.com/*
// @match        *://*/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      draw.ar-lottery01.com
// @connect      *
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  // Helpers to check whether the current frame is a visible top/game viewport (checked dynamically so 0x0 document-start iframes are never killed)
  function isTinySubframeNow() {
    try {
      return window !== window.top && ((window.innerWidth > 0 && window.innerWidth < 200) || (window.innerHeight > 0 && window.innerHeight < 200) || (window.innerWidth === 0 && window.innerHeight === 0));
    } catch (e) {
      return false;
    }
  }

  if (window.__JASH_VIP_ULTIMATE_ACTIVE__) {
    try {
      const prevHud = document.getElementById('jash-hud');
      if (prevHud) {
        prevHud.style.display = 'block';
        return;
      }
    } catch (e) { }
  }
  window.__JASH_VIP_ULTIMATE_ACTIVE__ = true;

  // Crash-proof Storage Helpers (never fail if localStorage is restricted at document-start)
  const memStore = new Map();
  function safeGet(key, fallback = null) {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v;
    } catch (e) { }
    try {
      if (typeof GM_getValue === 'function') {
        const gv = GM_getValue(key, null);
        if (gv !== null && gv !== undefined) return String(gv);
      }
    } catch (e) { }
    return memStore.has(key) ? memStore.get(key) : fallback;
  }
  function safeSet(key, val) {
    const str = String(val);
    memStore.set(key, str);
    try { localStorage.setItem(key, str); } catch (e) { }
    try { if (typeof GM_setValue === 'function') GM_setValue(key, str); } catch (e) { }
  }
  function safeRemove(key) {
    memStore.delete(key);
    try { localStorage.removeItem(key); } catch (e) { }
  }

  console.log(
    "%c👑 JASH VIP ULTIMATE V64.0 · ANSH X VIP + MIN-2-BETS + PLAY UNTIL LOSS + 1-15 RNG + /LIVE ACTIVE",
    "background:linear-gradient(135deg,#00f5a0,#00d9ff,#8b5cf6);color:#000;font-size:15px;font-weight:900;padding:8px 16px;border-radius:8px;box-shadow:0 0 25px rgba(0,245,160,0.6);"
  );

  // ── 1. WAKE LOCK & PREVENT SLEEP ──────────────────────────
  let wakeLockObj = null;
  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) wakeLockObj = await navigator.wakeLock.request('screen');
    } catch (e) { }
  }
  setInterval(requestWakeLock, 8000);
  requestWakeLock();

  // ── 2. STATE PERSISTENCE & RISK MANAGEMENT ─────────────
  let GAME_MODE = '1M';
  try {
    const initHref = (window.location.href || '').toLowerCase();
    if (initHref.includes('wingo_30s') || initHref.includes('gamecode=wingo_30s') || initHref.includes('30s')) {
      GAME_MODE = '30S';
    } else {
      const savedMode = localStorage.getItem('JASH_MODE');
      if (savedMode === '30S' || savedMode === '1M') GAME_MODE = savedMode;
    }
  } catch (e) {
    GAME_MODE = '1M';
  }

  // User Configurable Base Stake & Martingale Progression (Dynamic scaling from Base)
  let BASE_MAIN_BET = parseInt(safeGet('JASH_BASE_MAIN', '5'), 10);
  if (isNaN(BASE_MAIN_BET) || BASE_MAIN_BET < 1) BASE_MAIN_BET = 5;

  let BASE_OPP_BET = 2;
  let MARTINGALE_MODE = '2X';
  let HEDGE_MULTIPLIES = false;

  function getStakeForStep(step) {
    const s = Math.max(0, parseInt(step, 10) || 0);
    const base = Math.max(1, parseInt(BASE_MAIN_BET, 10) || 5);
    if (base === 5) {
      const table5 = [5, 11, 24, 53, 116, 255, 560, 1230, 2700, 5940, 13000, 28600];
      if (s < table5.length) return table5[s];
      let cur = table5[table5.length - 1];
      let cumLoss = table5.reduce((a, b) => a + b, 0);
      for (let i = table5.length; i <= s; i++) {
        cur = Math.ceil((cumLoss + base) / 0.96);
        cumLoss += cur;
      }
      return cur;
    }
    // Dynamic 1.96x payout recovery: each step covers all accumulated losses + base target profit
    let cur = base;
    let cumLoss = base;
    for (let i = 1; i <= s; i++) {
      cur = Math.ceil((cumLoss + base) / 0.96);
      cumLoss += cur;
    }
    return cur;
  }

  function getProgressionPreview() {
    const s0 = getStakeForStep(0);
    const s1 = getStakeForStep(1);
    const s2 = getStakeForStep(2);
    const s3 = getStakeForStep(3);
    return `${s0} ➔ ${s1} ➔ ${s2} ➔ ${s3}`;
  }

  let currentEngineLevel = 1;
  let wins = parseInt(safeGet('JASH_WINS', '0'), 10) || 0;
  let losses = parseInt(safeGet('JASH_LOSSES', '0'), 10) || 0;
  let martingaleStep = parseInt(safeGet('JASH_STEP', '0'), 10) || 0;
  let LOSS_STREAK = parseInt(safeGet('JASH_LOSS_STREAK', '0'), 10) || 0;
  let running = false;
  let isMinimized = false;

  // 🎯 TAKE PROFIT (MAX WIN STOP) STATE
  let TP_ENABLED = safeGet('JASH_TP_ENABLED', 'false') === 'true';
  let TP_TARGET = parseInt(safeGet('JASH_TP_TARGET', '5'), 10);
  if (isNaN(TP_TARGET) || TP_TARGET < 1) TP_TARGET = 5;
  let TP_UNIT = safeGet('JASH_TP_UNIT', 'WINS') === 'PROFIT' ? 'PROFIT' : 'WINS';
  let tpSessionWins = parseInt(safeGet('JASH_TP_SESS_WINS', '0'), 10) || 0;
  let tpSessionProfit = parseFloat(safeGet('JASH_TP_SESS_PROFIT', '0')) || 0;
  let tpTriggered = false;

  let currentPeriod = null;
  let lastPredicted = safeGet('JASH_LAST_PRED', null);
  let lastTargetNums = [0, 2];
  let lastBetPeriod = safeGet('JASH_LAST_BET_P', null);
  let pendingBet = null;
  let isBettingInProgress = false;
  let lastBetTime = 0;
  let bettingStatusText = 'IDLE · READY TO START';

  // 🔄 PLAY UNTIL LOSS + NORMAL 1-15 RNG SKIP CYCLE AFTER LOSS (NO 3L OVERRIDE)
  // MIN 2 BETS PER CYCLE: even if bet 1 loses, bet 2 is placed before RNG wait starts
  let activeWinStreak = parseInt(safeGet('JASH_ACTIVE_WIN_STREAK', '0'), 10) || 0;
  let cycleBetCount   = parseInt(safeGet('JASH_CYCLE_BET_COUNT', '0'), 10) || 0; // bets placed since last cooldown ended
  let cooldownArmedPeriod = safeGet('JASH_COOLDOWN_FROM', null);
  let nextAllowedPeriod = null;
  let cooldownSkipCount = 0;
  try {
    const savedP = safeGet('JASH_NEXT_ALLOWED_P', null);
    if (savedP) nextAllowedPeriod = BigInt(savedP);
    const savedSkip = safeGet('JASH_SKIP_ROUNDS', null);
    if (savedSkip) cooldownSkipCount = parseInt(savedSkip, 10) || 0;
  } catch (e) { }

  let PLACED_PERIODS = new Set();
  let RESOLVED_PERIODS = new Set();
  let LOCKED_TIME_BUCKETS = new Set();
  const FAILED_RETRY_MAP = new Map();
  let lastConfirmAttempted = false;

  function getPeriodSeriesTag(pStr) {
    const s = String(pStr || '');
    if (s.includes('10005')) return '30S';
    if (s.includes('10001')) return '1M';
    return null;
  }

  let RECORDED_BETS = [];
  try {
    const saved = safeGet('JASH_BETS', null);
    if (saved) {
      const raw = JSON.parse(saved);
      if (Array.isArray(raw)) {
        // Deduplicate existing history so no period ever shows twice
        const seenP = new Set();
        RECORDED_BETS = raw.filter(b => {
          const p = String(b.period || '').trim();
          if (!p || seenP.has(p)) return false;
          seenP.add(p);
          return true;
        });
      }
    }
  } catch (e) { }

  // Populate PLACED_PERIODS from loaded history to prevent duplicate bets across reloads
  RECORDED_BETS.forEach(b => {
    if (b.period) {
      PLACED_PERIODS.add('P_' + b.period);
      PLACED_PERIODS.add(String(b.period));
    }
  });

  function persistAll() {
    safeSet('JASH_MODE', GAME_MODE);
    safeSet('JASH_BASE_MAIN', BASE_MAIN_BET);
    safeSet('JASH_BASE_OPP', BASE_OPP_BET);
    safeSet('JASH_MART_MODE', MARTINGALE_MODE);
    safeSet('JASH_HEDGE_MULT', HEDGE_MULTIPLIES ? 'true' : 'false');
    safeSet('JASH_WINS', wins);
    safeSet('JASH_LOSSES', losses);
    safeSet('JASH_STEP', martingaleStep);
    safeSet('JASH_LOSS_STREAK', LOSS_STREAK);
    safeSet('JASH_TP_ENABLED', TP_ENABLED ? 'true' : 'false');
    safeSet('JASH_TP_TARGET', TP_TARGET);
    safeSet('JASH_TP_UNIT', TP_UNIT);
    safeSet('JASH_TP_SESS_WINS', tpSessionWins);
    safeSet('JASH_TP_SESS_PROFIT', tpSessionProfit.toFixed(2));
    safeSet('JASH_ACTIVE_WIN_STREAK', activeWinStreak);
    safeSet('JASH_CYCLE_BET_COUNT', cycleBetCount);
    safeRemove('JASH_BURST_COUNT');
    if (nextAllowedPeriod) {
      safeSet('JASH_NEXT_ALLOWED_P', nextAllowedPeriod.toString());
      safeSet('JASH_SKIP_ROUNDS', cooldownSkipCount);
      if (cooldownArmedPeriod) safeSet('JASH_COOLDOWN_FROM', cooldownArmedPeriod);
    } else {
      safeRemove('JASH_NEXT_ALLOWED_P');
      safeRemove('JASH_SKIP_ROUNDS');
      safeRemove('JASH_COOLDOWN_FROM');
    }
    if (lastPredicted) safeSet('JASH_LAST_PRED', lastPredicted);
    if (lastBetPeriod) safeSet('JASH_LAST_BET_P', lastBetPeriod);
    try {
      safeSet('JASH_BETS', JSON.stringify(RECORDED_BETS));
    } catch (e) { }
  }

  // ── 5. PERSISTENT DRAW HISTORY & SERVER INTERCEPTION ──────
  const DRAW_HISTORY_MAP = new Map();
  let CURRENT_API_DRAWS = [];
  let LOTTERY_HISTORY = [];
  let isFetching = false;
  let lastFetchedTime = 0;

  function ingestDrawList(list) {
    if (!Array.isArray(list) || list.length === 0) return;
    list.forEach(item => {
      const issue = String(item.issueNumber || item.issueNo || item.period || item.issue || '').trim();
      const numRaw = item.number != null ? item.number : (item.lotteryResults != null ? item.lotteryResults : item.result);
      const num = parseInt(numRaw, 10);
      if (!/^\d+$/.test(issue) || isNaN(num)) return;
      DRAW_HISTORY_MAP.set(issue, {
        issueNumber: issue,
        period: issue,
        number: num,
        size: num >= 5 ? 'BIG' : 'SMALL'
      });
    });

    // Prune buffer to 200 items to prevent memory leak
    if (DRAW_HISTORY_MAP.size > 200) {
      const keys = Array.from(DRAW_HISTORY_MAP.keys());
      keys.slice(0, keys.length - 120).forEach(k => DRAW_HISTORY_MAP.delete(k));
    }

    // Sort descending (newest first)
    const sorted = Array.from(DRAW_HISTORY_MAP.values());
    sorted.sort((a, b) => {
      try {
        return BigInt(b.period) > BigInt(a.period) ? 1 : -1;
      } catch (e) {
        return 0;
      }
    });

    LOTTERY_HISTORY = sorted;
    if (sorted.length > 0) {
      CURRENT_API_DRAWS = sorted.slice(0, 15);
      try {
        const apiNext = (BigInt(sorted[0].issueNumber) + 1n).toString();
        if (!currentPeriod || (/^\d+$/.test(currentPeriod) && BigInt(apiNext) > BigInt(currentPeriod))) {
          currentPeriod = apiNext;
        }
      } catch (e) { }
    }

    checkAllPendingBets();
    updateHud();
  }

  // Intercept XHR for site's internal lottery responses
  try {
    const origXhrOpen = XMLHttpRequest.prototype.open;
    const origXhrSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this._url = url ? String(url) : '';
      return origXhrOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (body) {
      this.addEventListener('load', () => {
        try {
          if (this._url && (this._url.includes('GetHistoryIssuePage') || this._url.includes('GetGameIssue') || this._url.includes('lotteryHistoricalRecords') || this._url.includes('getIssueData') || this._url.includes('GetHistory') || this._url.includes('saasLottery'))) {
            const j = JSON.parse(this.responseText);
            const list = j?.data?.list || j?.data?.issueHistory || (Array.isArray(j.data) ? j.data : []);
            if (Array.isArray(list) && list.length > 0) {
              ingestDrawList(list);
            }
          }
        } catch (e) { }
      });
      return origXhrSend.apply(this, arguments);
    };
  } catch (e) { }

  // Intercept window.fetch for site's internal lottery responses
  try {
    const origFetch = window.fetch;
    window.fetch = async function (...args) {
      const res = await origFetch.apply(this, args);
      try {
        const url = (args[0] && typeof args[0] === 'string') ? args[0] : (args[0]?.url || '');
        if (url && (url.includes('GetHistoryIssuePage') || url.includes('GetGameIssue') || url.includes('lotteryHistoricalRecords') || url.includes('getIssueData') || url.includes('GetHistory') || url.includes('saasLottery'))) {
          const clone = res.clone();
          clone.json().then(j => {
            const list = j?.data?.list || j?.data?.issueHistory || (Array.isArray(j.data) ? j.data : []);
            if (Array.isArray(list) && list.length > 0) {
              ingestDrawList(list);
            }
          }).catch(() => { });
        }
      } catch (e) { }
      return res;
    };
  } catch (e) { }

  function fetchDrawHistory(force = false) {
    const now = Date.now();
    const minGap = force ? 650 : 1800;
    if (isFetching || (now - lastFetchedTime < minGap)) return;
    isFetching = true;
    lastFetchedTime = now;

    const modeSlug = (GAME_MODE === '30S') ? 'WinGo_30S' : 'WinGo_1M';
    const fullUrl = `https://draw.ar-lottery01.com/WinGo/${modeSlug}/GetHistoryIssuePage.json?_t=${now}`;

    function handleList(list) {
      isFetching = false;
      if (Array.isArray(list) && list.length > 0) {
        ingestDrawList(list);
      } else {
        scrapeDomLottery();
      }
    }

    if (typeof GM_xmlhttpRequest !== 'undefined') {
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url: fullUrl,
          timeout: 3800,
          onload: (res) => {
            try {
              const j = JSON.parse(res.responseText);
              handleList(j?.data?.list);
            } catch (e) {
              isFetching = false;
              scrapeDomLottery();
            }
          },
          onerror: () => {
            isFetching = false;
            scrapeDomLottery();
          },
          ontimeout: () => {
            isFetching = false;
            scrapeDomLottery();
          }
        });
        return;
      } catch (e) { }
    }

    fetch(fullUrl)
      .then(r => r.json())
      .then(j => handleList(j?.data?.list))
      .catch(() => {
        isFetching = false;
        scrapeDomLottery();
      });
  }

  function scrapeDomLottery() {
    try {
      // ONLY scrape from Game history table, NEVER from My history!
      const rows = Array.from(document.querySelectorAll('.game-history tr, [class*="game-history"] tr, .record-list tr, table.van-table tr'));
      const items = [];
      for (const r of rows) {
        if (r.closest('#jash-hud')) continue;
        if (r.closest('.my-history, [class*="my-history"], [class*="MyHistory"]')) continue;
        const txt = (r.textContent || '').trim();
        if (txt.includes('Win') || txt.includes('Lose') || txt.includes('₹')) continue;

        const pMatch = txt.match(/\b(2026\d{8,14})\b/);
        const nMatch = txt.match(/\b([0-9])\b/);
        if (pMatch && nMatch) {
          const num = parseInt(nMatch[1], 10);
          items.push({
            issueNumber: pMatch[1],
            period: pMatch[1],
            number: num
          });
        }
      }
      if (items.length > 0) {
        ingestDrawList(items);
      }
    } catch (e) { }
  }

  setInterval(fetchDrawHistory, 3200);
  setInterval(scrapeDomLottery, 1500);
  fetchDrawHistory();

  // ── 6. ANSH X VIP PREDICTION ENGINE (STREAK / ZIGZAG / PAIR / MAJ-6 + L2 FLIP) ──
  /**
   * Mirrors 5_6073452384997090339.html (ANSH X VIP) pickHotDigit:
   * Scores matching side digits over the last 10 draws (+2 weight in top 4, +1 older), tie-broken deterministically by seed.
   */
  function pickHotDigit(history, isBig, seed) {
    const pool = isBig ? [5, 6, 7, 8, 9] : [0, 1, 2, 3, 4];
    const score = new Map(pool.map(d => [d, 0]));
    history.forEach((n, idx) => {
      if (score.has(n)) score.set(n, score.get(n) + (idx < 4 ? 2 : 1));
    });
    let best = pool[(seed + (history[0] || 0)) % 5];
    let bestScore = -1;
    for (let i = 0; i < pool.length; i++) {
      const d = pool[(seed + i) % 5];
      const s = score.get(d);
      if (s > bestScore) { bestScore = s; best = d; }
    }
    return best;
  }

  /**
   * Mirrors 5_6073452384997090339.html computeHonestPrediction(issue, list, lossStreak):
   * - runLen >= 3: follow streak 3..5, cut at 6+
   * - alternating last 3 (zigzag): flip latest side
   * - else: follow runLen === 2 pair, otherwise last-6 BIG majority (>=3), flipped if lossStreak >= 2
   */
  function computeAnshPrediction(issue, list, lossStreak) {
    const seed = parseInt(String(issue || '').slice(-3), 10) || 0;
    const nums = (list || []).slice(0, 10).map(x => parseInt(x.number, 10)).filter(n => !isNaN(n));
    const flip = s => (s === 'BIG' ? 'SMALL' : 'BIG');

    if (!nums.length) {
      const signal = (seed % 2 === 0) ? 'BIG' : 'SMALL';
      return { signal, num: pickHotDigit([], signal === 'BIG', seed), mode: 'SEED', confidence: 60 };
    }

    const sides = nums.map(n => n >= 5 ? 'BIG' : 'SMALL');
    let runLen = 1;
    for (let i = 1; i < sides.length && sides[i] === sides[0]; i++) runLen++;

    let signal;
    let mode;
    let confidence;
    if (runLen >= 3) {
      signal = runLen >= 6 ? flip(sides[0]) : sides[0];
      mode = runLen >= 6 ? `STREAK-${runLen} CUT` : `STREAK-${runLen}`;
      confidence = runLen >= 6 ? 74 : 78;
    } else if (sides.length >= 3 && sides[0] !== sides[1] && sides[1] !== sides[2]) {
      signal = flip(sides[0]);
      mode = 'ZIGZAG';
      confidence = 76;
    } else {
      if (runLen === 2) {
        signal = sides[0];
        mode = lossStreak >= 2 ? 'PAIR L2-FLIP' : 'PAIR-2';
        confidence = 72;
      } else {
        const big6 = sides.slice(0, 6).filter(s => s === 'BIG').length;
        signal = big6 >= 3 ? 'BIG' : 'SMALL';
        mode = lossStreak >= 2 ? `MAJ6(${big6}B) L2-FLIP` : `MAJ6(${big6}B)`;
        confidence = 68;
      }
      if (lossStreak >= 2) signal = flip(signal);
    }

    return {
      signal,
      num: pickHotDigit(nums, signal === 'BIG', seed),
      mode,
      confidence
    };
  }

  // Continuous chronological strategy loss counter across settled history
  // Tracks overall consecutive strategy lossStreak (fed into computeAnshPrediction)
  function analyzeContinuousHistory(rawList, sincePeriod) {
    const src = (rawList && rawList.length) ? rawList : LOTTERY_HISTORY;
    if (!src || src.length < 2) {
      return {
        lossStreak: 0,
        postCooldownLossStreak: 0,
        latestSettledIssue: src && src[0] ? String(src[0].issueNumber || src[0].period || '') : null
      };
    }
    const winList = src.slice(0, 60); // sorted newest -> oldest
    const minPrior = winList.length >= 20 ? 10 : Math.min(5, Math.max(1, winList.length - 2));
    const startIdx = Math.max(0, winList.length - 1 - minPrior);
    let sinceBig = null;
    try {
      if (sincePeriod && /^\d+$/.test(String(sincePeriod))) sinceBig = BigInt(String(sincePeriod));
    } catch (e) { }

    let simLossStreak = 0;
    let postCooldownLossStreak = 0;
    for (let i = startIdx; i >= 0; i--) {
      const target = winList[i];
      const priorList = winList.slice(i + 1, i + 11);
      const actualNum = parseInt(target.number, 10);
      if (isNaN(actualNum) || !priorList.length) continue;
      const actualSize = actualNum >= 5 ? 'BIG' : 'SMALL';
      const targetIssue = String(target.issueNumber || target.period || '');
      const priorIssue = String(priorList[0].issueNumber || priorList[0].period || '');
      const pred = computeAnshPrediction(priorIssue, priorList, simLossStreak);
      const isWin = (pred.signal === actualSize);

      if (isWin) {
        simLossStreak = 0;
      } else {
        simLossStreak++;
      }

      if (sinceBig !== null && /^\d+$/.test(targetIssue)) {
        try {
          if (BigInt(targetIssue) > sinceBig) {
            postCooldownLossStreak = isWin ? 0 : (postCooldownLossStreak + 1);
          } else {
            postCooldownLossStreak = 0;
          }
        } catch (e) { }
      } else {
        postCooldownLossStreak = simLossStreak;
      }
    }
    return {
      lossStreak: simLossStreak,
      postCooldownLossStreak,
      latestSettledIssue: String(winList[0].issueNumber || winList[0].period || '')
    };
  }

  function computePrediction() {
    const list = (CURRENT_API_DRAWS && CURRENT_API_DRAWS.length >= 3) ? CURRENT_API_DRAWS : LOTTERY_HISTORY;
    if (!list || list.length < 3) {
      return {
        prediction: 'BIG',
        oppNums: [5],
        patternLabel: 'ANSH VIP: SYNCING DRAWS...',
        confidence: 50,
        histLossStreak: 0,
        postCooldownLossStreak: 0,
        noData: true
      };
    }

    const histStats = analyzeContinuousHistory(
      LOTTERY_HISTORY.length >= list.length ? LOTTERY_HISTORY : list,
      nextAllowedPeriod ? cooldownArmedPeriod : null
    );
    const latestIssue = String(list[0].issueNumber || list[0].period || currentPeriod || '');
    const res = computeAnshPrediction(latestIssue, list, histStats.lossStreak);

    return {
      prediction: res.signal,
      oppNums: [res.num],
      targetNum: res.num,
      selectedEngine: 'ANSH_VIP',
      regime: res.mode,
      histLossStreak: histStats.lossStreak,
      postCooldownLossStreak: histStats.postCooldownLossStreak,
      patternLabel: `ANSH VIP [${res.mode}] (#${res.num} · L${histStats.lossStreak})`,
      confidence: res.confidence,
      noData: false
    };
  }

  // ── 7. BULLETPROOF BET SETTLEMENT & ORPHAN SAFEGUARD ──────
  function checkAllPendingBets() {
    if (!RECORDED_BETS || RECORDED_BETS.length === 0) return;

    // Settle chronologically oldest-first so Martingale advances/resets in true round order
    for (const bet of [...RECORDED_BETS].reverse()) {
      if (!bet.isPending) continue;

      const pKey = String(bet.period).trim();

      // 🛑 CRITICAL SAFETY GUARD:
      // Never settle the CURRENT or future rounds while they are still active or counting down!
      if (currentPeriod) {
        try {
          const curP = BigInt(currentPeriod);
          const betP = BigInt(pKey);
          if (curP <= betP) {
            // Round is currently active / counting down! The draw hasn't happened yet!
            continue;
          }
        } catch (e) { }
      }

      // 1. Check Live API Draw (Ground Truth)
      let draw = DRAW_HISTORY_MAP.get(pKey);
      if (!draw) {
        const pTail = pKey.slice(-6);
        for (const [k, v] of DRAW_HISTORY_MAP.entries()) {
          if (k.endsWith(pTail)) {
            draw = v;
            break;
          }
        }
      }

      if (draw && draw.number != null && !isNaN(parseInt(draw.number, 10))) {
        const actualNum = parseInt(draw.number, 10);
        const actualSize = actualNum >= 5 ? 'BIG' : 'SMALL';
        const won = (bet.prediction === actualSize);
        resolveBet(bet, draw.period || pKey, won, actualSize, actualNum);
        continue;
      }

      // 2. Check My History specifically for this past period
      const myHistRes = checkMyHistoryDirectOutcome(pKey);
      if (myHistRes) {
        resolveBet(bet, pKey, myHistRes.won, myHistRes.outcomeSize, myHistRes.number);
        continue;
      }

      // 3. Orphan Safeguard: If round is 3+ periods old and missing from feeds
      if (currentPeriod && bet.period) {
        try {
          const curP = BigInt(currentPeriod);
          const betP = BigInt(bet.period);
          if (curP >= betP + 3n) {
            console.warn(`[JASH VIP] ⚠️ Orphan bet #${pKey} missing from feeds. Marking loss to continue safely.`);
            resolveBet(bet, pKey, false, 'UNKNOWN', null, true);
          }
        } catch (e) { }
      }
    }
  }

  function checkMyHistoryDirectOutcome(targetPeriod) {
    try {
      // Look strictly for individual order cards or rows, never generic page wrappers!
      const rows = Array.from(document.querySelectorAll('.my-history .van-row, [class*="my-history"] .van-col, [class*="myHistory"] tr, .record-list tr')).filter(e => e.offsetHeight > 20 && e.offsetHeight < 250);
      for (const r of rows) {
        if (r.closest('#jash-hud')) continue;
        const txt = (r.textContent || '').trim();
        if (txt.includes(targetPeriod) || txt.includes(targetPeriod.slice(-6))) {
          // Must have explicit Win or Lose button on that order card
          const hasWin = /\b(win)\b/i.test(txt) && !/\b(wingo)\b/i.test(txt) && txt.includes('+₹');
          const hasLose = (/\b(lose|lost)\b/i.test(txt) || txt.includes('-₹')) && !txt.includes('+₹');

          if (hasWin) return { won: true, outcomeSize: null, number: null };
          if (hasLose) return { won: false, outcomeSize: null, number: null };
        }
      }
    } catch (e) { }
    return null;
  }

  function isTakeProfitReached() {
    if (!TP_ENABLED || !TP_TARGET || TP_TARGET <= 0) return false;
    return TP_UNIT === 'PROFIT' ? (tpSessionProfit >= TP_TARGET) : (tpSessionWins >= TP_TARGET);
  }

  function checkTakeProfitStop() {
    if (!isTakeProfitReached()) return false;
    running = false;
    tpTriggered = true;
    isBettingInProgress = false;
    nextAllowedPeriod = null;
    cooldownSkipCount = 0;
    const summary = TP_UNIT === 'PROFIT'
      ? `+₹${tpSessionProfit.toFixed(2)} / ₹${TP_TARGET}`
      : `${tpSessionWins}/${TP_TARGET} WINS`;
    bettingStatusText = `🎯 TAKE PROFIT HIT! STOPPED (${summary})`;
    console.log(`%c[👑 JASH VIP] ${bettingStatusText}`, 'background:linear-gradient(90deg,#f59e0b,#10b981);color:#000;font-weight:900;padding:6px 12px;border-radius:4px;');
    persistAll();
    updateHud();
    return true;
  }

  /** Sends a bet status update to the live dashboard using GM_xmlhttpRequest (CSP-safe) or fetch fallback. */
  function pushToLiveDashboard(payload) {
    const bodyStr = JSON.stringify(payload);
    const liveUrl = 'https://jashvip.vercel.app/api/live';
    if (typeof GM_xmlhttpRequest === 'function') {
      try {
        GM_xmlhttpRequest({
          method: 'POST',
          url: liveUrl,
          headers: { 'Content-Type': 'application/json' },
          data: bodyStr,
          timeout: 5000
        });
        return;
      } catch (e) { }
    }
    try {
      fetch(liveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
        keepalive: true
      }).catch(function () { });
    } catch (e) { }
  }

  function resolveBet(bet, period, won, outcomeSize, actualNum, isOrphanLoss = false) {
    if (!bet.isPending) return;
    RESOLVED_PERIODS.add(period);
    RESOLVED_PERIODS.add(String(bet.period));
    bet.isPending = false;
    bet.won = won ? 'WIN 🏆' : 'LOSS ❌';
    if (outcomeSize) bet.actualSize = outcomeSize;
    if (actualNum != null) bet.actualNumber = actualNum;

    const betStake = Math.max(1, Number(bet.stake) || BASE_MAIN_BET);
    if (won) {
      wins++;
      tpSessionWins++;
      tpSessionProfit = Number((tpSessionProfit + betStake * 0.96).toFixed(2));
      LOSS_STREAK = 0;
      martingaleStep = 0;
      activeWinStreak++;
      cycleBetCount++;   // count this winning bet toward minimum-2 cycle
      console.log(`%c[👑 JASH VIP] 🎉 BET WON #${period} | Outcome: ${outcomeSize || 'WIN'} | Win Streak: ${activeWinStreak} · Continue Next Round at Step 0 (₹${getStakeForStep(0)})`, 'background:#00f5a0;color:#000;font-weight:900;padding:4px 8px;');
    } else {
      losses++;
      tpSessionProfit = Number((tpSessionProfit - betStake).toFixed(2));
      LOSS_STREAK++;
      martingaleStep++;
      activeWinStreak = 0;
      cycleBetCount++;   // count this losing bet toward minimum-2 cycle
      const lossPeriodStr = String(bet.period || period || '').replace(/\D/g, '');

      // ── MIN-2-BETS RULE: only arm RNG wait AFTER at least 2 bets in this cycle ──
      if (cycleBetCount < 2) {
        // Allow one more bet before cooling down — do NOT arm nextAllowedPeriod yet
        bettingStatusText = `💔 LOSS #${lossPeriodStr.slice(-4)} · BET 2/2 (MANDATORY)`;
        console.log(`%c[👑 JASH VIP] 💔 LOSS ON #${lossPeriodStr} · Cycle bet ${cycleBetCount}/2 — Placing mandatory 2nd bet before RNG wait`,
          'background:#f97316;color:#fff;font-weight:900;padding:5px 10px;border-radius:4px;');
      } else if (lossPeriodStr && !isTakeProfitReached()) {
        const chosenSkip = Math.floor(Math.random() * 15) + 1; // Normal 1 to 15 skipped rounds
        cooldownSkipCount = chosenSkip;
        cooldownArmedPeriod = lossPeriodStr;
        cycleBetCount = 0; // reset cycle counter when cooldown starts
        try {
          nextAllowedPeriod = BigInt(lossPeriodStr) + BigInt(chosenSkip) + 1n;
          bettingStatusText = `💔 LOSS #${lossPeriodStr.slice(-4)} · RNG WAIT ${chosenSkip} RND${chosenSkip > 1 ? 'S' : ''}`;
          console.log(`%c[👑 JASH VIP] 🎲 LOSS ON #${lossPeriodStr} | Step ${martingaleStep} (₹${getStakeForStep(martingaleStep)}) -> Arming 1-15 RNG wait: ${chosenSkip} skipped rounds (next play at #${nextAllowedPeriod})`,
            'background:#8b5cf6;color:#fff;font-weight:900;padding:5px 10px;border-radius:4px;');
        } catch (e) {
          nextAllowedPeriod = null;
          cooldownArmedPeriod = null;
          cooldownSkipCount = 0;
        }
      } else {
        console.log(`%c[👑 JASH VIP] 💔 BET LOST #${period} | Outcome: ${outcomeSize || 'LOSS'} | Advancing to Step ${martingaleStep} (₹${getStakeForStep(martingaleStep)})`, 'background:#ef4444;color:#fff;font-weight:900;padding:4px 8px;');
      }
    }

    // ── Push to live dashboard (fire & forget) ───────────────────────────────
    pushToLiveDashboard({
      period:       period,
      mode:         GAME_MODE || '30S',
      prediction:   bet.prediction || '?',
      stake:        bet.stake || BASE_MAIN_BET,
      status:       won ? 'WIN' : 'LOSS',
      actualNumber: actualNum,
      actualSize:   outcomeSize || null,
      isExact:      !!(won && actualNum != null && actualNum === bet.targetNum),
      confidence:   bet.confidence || null
    });
    // ─────────────────────────────────────────────────────────────────────────

    if (!(running && checkTakeProfitStop())) {
      persistAll();
      updateHud();
    }
  }

  // ── 8. BULLETPROOF SYNTHETIC TOUCH & POINTER CLICK SYSTEM ──
  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function isElVisible(el) {
    if (!el) return false;
    try {
      const st = window.getComputedStyle ? window.getComputedStyle(el) : el.style;
      if (st) {
        if (st.display === 'none' || st.visibility === 'hidden') return false;
        if (st.opacity !== '' && parseFloat(st.opacity) <= 0.02) return false;
      }
      if (typeof el.getBoundingClientRect === 'function') {
        const r = el.getBoundingClientRect();
        if (r.width <= 1 && r.height <= 1) return false;
      }
      return true;
    } catch (e) {
      return true;
    }
  }

  function isBetSlipPopup(el) {
    if (!el || el.closest('#jash-hud') || !isElVisible(el)) return false;
    const h = el.getBoundingClientRect ? el.getBoundingClientRect().height : el.offsetHeight;
    if (h <= 50 && el.offsetHeight <= 50) return false;
    const cls = ((el.className || '') + ' ' + (el.id || '')).toString();
    if (/toast|notify|support|service|chat|booster|float|keyboard/i.test(cls)) return false;
    return true;
  }

  function findVisibleBetPopup() {
    const selectors = '.van-popup, .popup, [class*="popup" i], [class*="dialog" i], [class*="modal" i], [role="dialog"], uni-popup, [class*="presale" i], [class*="Betting__Popup" i]';
    const matches = Array.from(document.querySelectorAll(selectors)).filter(isBetSlipPopup);
    if (matches.length === 0) return null;
    const betSlip = matches.find(p => {
      if (p.querySelector('input, .van-stepper, [class*="stepper" i]')) return true;
      const t = (p.textContent || '');
      return /(Total\s*amount|Balance|Quantity|Pre-sale|Presale|Confirm|Select\s+(Big|Small))/i.test(t);
    });
    return betSlip || matches[0];
  }

  async function dismissPopups() {
    try {
      // 0. Auto-dismiss only ACTUALLY VISIBLE info dialogs (Pre-sale rules, How to play, wingo info)
      const dialogCloseBtns = Array.from(document.querySelectorAll('button, div, span')).filter(e => {
        if (e.closest('#jash-hud')) return false;
        if (!isElVisible(e)) return false;
        const t = (e.textContent || '').trim().toLowerCase();
        return (t === 'close' || t === 'i know' || t === 'cancel' || t === '✕' || t === '×') && e.offsetWidth > 20;
      });
      for (const b of dialogCloseBtns) {
        const dlg = b.closest('.van-dialog, [class*="dialog"], [class*="modal"], [class*="rule"], [class*="wingo30s"]');
        if (dlg && isElVisible(dlg)) {
          dispatchClick(b);
          await sleep(60);
        }
      }

      // 1. Visible popups cancel buttons
      const popups = document.querySelectorAll('.van-popup, .popup, [class*="popup"]');
      for (const p of popups) {
        if (p.closest('#jash-hud')) continue;
        if (!isElVisible(p)) continue;
        const cancelBtn = Array.from(p.querySelectorAll('button, div, span, [class*="cancel"], [class*="close"]')).find(b => {
          if (!isElVisible(b)) return false;
          const t = (b.textContent || '').trim().toLowerCase();
          return t === 'cancel' || t === 'close' || t === '✕' || t === '×';
        });
        if (cancelBtn) {
          dispatchClick(cancelBtn);
          await sleep(50);
        }
      }

      // 2. Visible overlays
      const overlays = document.querySelectorAll('.van-overlay');
      for (const o of overlays) {
        if (isElVisible(o) && o.offsetHeight > 40) {
          dispatchClick(o);
          await sleep(40);
        }
      }
    } catch (e) { }
  }

  function dispatchClick(el) {
    if (!el) return;
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch (e) { }
    try {
      if (typeof el.click === 'function') {
        el.click();
      } else {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      }
    } catch (e) { }
  }

  function dispatchFullPointerClick(el) {
    if (!el) return;
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch (e) { }
    let cx = 0, cy = 0;
    try {
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
    } catch (e) { }
    try {
      if (typeof PointerEvent === 'function') {
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, isPrimary: true }));
        el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, isPrimary: true }));
      }
    } catch (e) { }
    try {
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy }));
    } catch (e) { }
  }

  function dispatchTouchTap(el) {
    if (!el || typeof Touch === 'undefined' || typeof TouchEvent === 'undefined') return;
    try {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const touch = new Touch({ identifier: Date.now() % 100000, target: el, clientX: cx, clientY: cy, pageX: cx, pageY: cy, screenX: cx, screenY: cy });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [touch], targetTouches: [touch], changedTouches: [touch] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [touch] }));
    } catch (e) { }
  }

  // ── 9. PRECISE FAILSAFE LOCATORS (BIG/SMALL & NUMBERS 0-9) ──
  function findNumberButton(targetNum) {
    const num = parseInt(targetNum, 10);
    if (isNaN(num) || num < 0 || num > 9) return null;
    const numStr = String(num);

    const allEls = Array.from(document.querySelectorAll('*'));

    // 1. Locate Boundaries: Green button (top of balls) and Big/Small/Random (bottom of balls)
    const green = allEls.find(e => /^(green|绿)$/i.test((e.innerText || e.textContent || '').trim()) && !e.closest('#jash-hud'));
    const big = allEls.find(e => /^(big|大)$/i.test((e.innerText || e.textContent || '').trim()) && !e.closest('#jash-hud') && e.offsetWidth > 40);
    const random = allEls.find(e => /^(random|随机)$/i.test((e.innerText || e.textContent || '').trim()) && !e.closest('#jash-hud'));

    const minTop = green ? (green.getBoundingClientRect().top - 5) : 150;
    const maxTop = big ? (big.getBoundingClientRect().bottom + 5) : (random ? (random.getBoundingClientRect().bottom + 60) : 550);

    const candidates = allEls.filter(e => {
      if (e.closest('#jash-hud')) return false;
      if (e.closest('.van-popup, .popup, .van-overlay, .van-dialog, [class*="popup"], [class*="dialog"], [class*="rule"]')) return false;
      if (e.closest('.van-tabs__nav, .van-tabs__wrap, [role="tablist"], [role="tab"], [class*="tab-bar" i], [class*="tabBar" i], .history, [class*="history" i], [class*="record" i], table, .my-history, [class*="GameRecord" i]')) return false;
      if (e.closest('.header, [class*="time"], [class*="clock"], [class*="countdown"]')) return false;

      // 🛑 CRITICAL: KILL FLOATING WIDGETS & BADGES ON RIGHT EDGE (Energy Booster, Dragon, Support)
      const r = e.getBoundingClientRect();
      if (r.right > window.innerWidth - 45) return false;

      const cls = ((e.className || '') + ' ' + (e.parentNode?.className || '')).toString();
      if (/booster|suspend|floating|float|badge|activity|service|support/i.test(cls)) return false;

      // Strict vertical boundary between Green and Big
      if (r.top < minTop || r.bottom > maxTop) return false;

      return true;
    });

    // Strategy 1: Data attributes (data-num, data-number, data-bet, data-value)
    let btn = candidates.find(e => {
      const d = e.getAttribute('data-num') || e.getAttribute('data-number') || e.getAttribute('data-value') || e.getAttribute('data-bet');
      return d === numStr;
    });
    if (btn) return btn.closest('button, [role="button"], .van-col, [class*="item"], [class*="ball"], uni-view') || btn;

    // Strategy 2: Images with matching number (e.g. 0.png, 0-xxx.png, ball_0.png)
    const imgRegex = new RegExp(`(^|/|_|ball|num)0?${numStr}\\.(png|jpg|webp|svg)($|\\?)`, 'i');
    const matchingImg = candidates.find(e => {
      if (e.tagName === 'IMG' || e.tagName === 'UNI-IMAGE') {
        const src = e.getAttribute('src') || e.src || '';
        const alt = e.getAttribute('alt') || '';
        return imgRegex.test(src) || alt === numStr;
      }
      return false;
    });
    if (matchingImg) {
      return matchingImg.closest('button, [role="button"], .van-col, [class*="item"], [class*="ball"], uni-view') || matchingImg;
    }

    // Strategy 3: Class names containing ball-X, num-X
    const clsRegex = new RegExp(`\\b(ball|num|digit)[_-]?${numStr}\\b`, 'i');
    btn = candidates.find(e => typeof e.className === 'string' && clsRegex.test(e.className) && e.offsetWidth > 15);
    if (btn) return btn.closest('button, [role="button"], .van-col, [class*="item"], [class*="ball"], uni-view') || btn;

    // Strategy 4: Ball element text match (width & height between 18px and 95px)
    const textMatches = candidates.filter(el => {
      if (el.offsetWidth < 18 || el.offsetWidth > 95 || el.offsetHeight < 18 || el.offsetHeight > 95) return false;
      const txt = (el.innerText || el.textContent || '').trim();
      return txt === numStr;
    });

    if (textMatches.length > 0) {
      // Row 1 (0..4) is higher up (smaller top); Row 2 (5..9) is lower down (larger top)
      if (num <= 4) {
        textMatches.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      } else {
        textMatches.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top);
      }
      const chosen = textMatches[0];
      return chosen.closest('button, [role="button"], .van-col, [class*="item"], [class*="ball"], uni-view') || chosen;
    }

    return null;
  }

  function getSizeButtonCandidates() {
    return Array.from(document.querySelectorAll('div, button, span, p, a, li, label, uni-button, uni-view')).filter(e => {
      if (e.closest('#jash-hud')) return false;
      if (e.closest('.van-popup, .popup, .van-overlay, .van-dialog, [class*="popup" i], [class*="dialog" i], [class*="modal" i], [class*="rule" i]')) return false;
      if (e.closest('.van-tabs__nav, .van-tabs__wrap, [role="tablist"], [role="tab"], [class*="tab-bar" i], [class*="tabBar" i], .history, [class*="history" i], [class*="record" i], table, .my-history, [class*="GameRecord" i]')) return false;
      if (!isElVisible(e)) return false;

      const r = e.getBoundingClientRect ? e.getBoundingClientRect() : { width: e.offsetWidth, height: e.offsetHeight };
      const w = r.width || e.offsetWidth || 0;
      const h = r.height || e.offsetHeight || 0;
      return w >= 16 && h >= 14 && w <= 650 && h <= 160;
    });
  }

  function promoteSizeTile(el) {
    if (!el) return null;
    const parentTile = el.closest('button, [role="button"], uni-button, uni-view, .van-button, [class*="foot" i], [class*="big" i], [class*="small" i], [class*="btn" i], [class*="item" i]');
    if (parentTile && !parentTile.closest('#jash-hud')) {
      const pr = parentTile.getBoundingClientRect ? parentTile.getBoundingClientRect() : { width: parentTile.offsetWidth, height: parentTile.offsetHeight };
      const pw = pr.width || parentTile.offsetWidth || 0;
      const ph = pr.height || parentTile.offsetHeight || 0;
      if (pw >= 16 && pw <= 650 && ph >= 14 && ph <= 160) return parentTile;
    }
    const w = el.offsetWidth || (el.getBoundingClientRect ? el.getBoundingClientRect().width : 0);
    if (w < 40 && el.parentElement && !el.parentElement.closest('#jash-hud')) {
      const pr = el.parentElement.getBoundingClientRect ? el.parentElement.getBoundingClientRect() : { width: el.parentElement.offsetWidth, height: el.parentElement.offsetHeight };
      const pw = pr.width || el.parentElement.offsetWidth || 999;
      const ph = pr.height || el.parentElement.offsetHeight || 999;
      if (pw >= 40 && pw <= 650 && ph >= 20 && ph <= 160) return el.parentElement;
    }
    return el;
  }

  function pickBestSizeTile(matches, oppositeMatches) {
    if (!matches || matches.length === 0) return null;
    const seen = new Set();
    const tiles = [];
    for (const m of matches) {
      const tile = promoteSizeTile(m);
      if (tile && !seen.has(tile)) {
        seen.add(tile);
        tiles.push(tile);
      }
    }
    const oppRects = (oppositeMatches || []).map(o => {
      const t = promoteSizeTile(o) || o;
      return t.getBoundingClientRect ? t.getBoundingClientRect() : { top: 0, width: t.offsetWidth || 0, height: t.offsetHeight || 0 };
    });
    const scoreTile = (el) => {
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { top: 0, width: el.offsetWidth || 0, height: el.offsetHeight || 0 };
      const w = r.width || el.offsetWidth || 0;
      const h = r.height || el.offsetHeight || 0;
      const cls = (typeof el.className === 'string' ? el.className : '');
      let s = Math.min(w * h, 40000) / 500;
      if (w >= 55 && h >= 24) s += 40;
      if (/^(BUTTON|UNI-BUTTON)$/i.test(el.tagName) || el.getAttribute('role') === 'button' || /(foot-b|foot-s|bet-big|bet-small|btn-big|btn-small)/i.test(cls)) s += 30;
      if (oppRects.some(or => (or.width >= 45 || w >= 45) && Math.abs((or.top || 0) - (r.top || 0)) <= 45)) s += 100;
      return s;
    };
    tiles.sort((a, b) => scoreTile(b) - scoreTile(a));
    return tiles[0] || null;
  }

  function findSizeButton(targetSize) {
    const target = targetSize.trim().toUpperCase();
    const isBig = target === 'BIG';
    const candidates = getSizeButtonCandidates();

    const exactRe = isBig ? /^(big|大)$/i : /^(small|小)$/i;
    const oppExactRe = isBig ? /^(small|小)$/i : /^(big|大)$/i;
    const withOddsRe = isBig ? /^(big|大)(\s*[0-9.]+\s*x?)?$/i : /^(small|小)(\s*[0-9.]+\s*x?)?$/i;
    const oppOddsRe = isBig ? /^(small|小)(\s*[0-9.]+\s*x?)?$/i : /^(big|大)(\s*[0-9.]+\s*x?)?$/i;

    // Strategy 1: Exact label "Big" / "Small" paired horizontally with opposite side button
    const exactMatches = candidates.filter(e => exactRe.test((e.innerText || e.textContent || '').trim()));
    const oppExact = candidates.filter(e => oppExactRe.test((e.innerText || e.textContent || '').trim()));
    if (exactMatches.length > 0) {
      return pickBestSizeTile(exactMatches, oppExact);
    }

    // Strategy 2: Label with odds badge like "Big 2X", "Big\n2X", "Small 1.96x"
    const oddsMatches = candidates.filter(e => {
      const t = (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
      return t.length <= 18 && withOddsRe.test(t);
    });
    const oppOdds = candidates.filter(e => {
      const t = (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
      return t.length <= 18 && oppOddsRe.test(t);
    });
    if (oddsMatches.length > 0) {
      return pickBestSizeTile(oddsMatches, oppOdds);
    }

    // Strategy 3: Attribute / CSS class match (covers Betting__C-foot-b / Betting__C-foot-s)
    const clsRegex = isBig ? /(btn-big|bet-big|bet_big|foot-b|\bbig\b)/i : /(btn-small|bet-small|bet_small|foot-s|\bsmall\b)/i;
    const attrMatches = candidates.filter(e => {
      const db = (e.getAttribute('data-bet') || e.getAttribute('data-type') || e.getAttribute('data-value') || '').toUpperCase();
      if (db === target) return true;
      return typeof e.className === 'string' && clsRegex.test(e.className) && (e.offsetWidth >= 35 || (e.getBoundingClientRect && e.getBoundingClientRect().width >= 35));
    });
    if (attrMatches.length > 0) return pickBestSizeTile(attrMatches, []);

    return null;
  }

  function verifyPopupSelection(popup, targetVal) {
    if (!popup) return false;
    const target = targetVal.toUpperCase();

    // Look for the white header pill or element displaying "Select <Option>"
    const allEls = Array.from(popup.querySelectorAll('div, span, b, p, h1, h2, h3, h4, uni-view')).filter(e => !e.closest('#jash-hud'));
    for (const el of allEls) {
      const t = (el.innerText || el.textContent || '').trim();
      if (/^Select\s+Big$/i.test(t)) return target === 'BIG';
      if (/^Select\s+Small$/i.test(t)) return target === 'SMALL';
      if (new RegExp(`^Select\\s+${target}$`, 'i').test(t)) return true;
      if (/^Select\s*$/i.test(t)) return false;
    }

    // Check active class on matching option
    const activeEls = popup.querySelectorAll('.active, .selected, [class*="active" i], [class*="selected" i]');
    for (const a of activeEls) {
      const at = (a.innerText || a.textContent || '').trim().toUpperCase();
      if (at === target) return true;
    }

    return false;
  }

  function findConfirmButton(popup) {
    if (!popup) return null;
    const allPopupEls = Array.from(popup.querySelectorAll('*')).filter(e => !e.closest('#jash-hud') && isElVisible(e));

    // Priority 1: Elements containing "Total amount" (prefer footer submit button over static summary labels)
    const totalEls = allPopupEls.filter(e => {
      const t = (e.textContent || '').replace(/\s+/g, ' ').trim();
      return /Total\s*amount/i.test(t) && !/Cancel/i.test(t) && t.length <= 45;
    });
    if (totalEls.length > 0) {
      const isFooterBtn = (e) => e.tagName === 'BUTTON' || e.classList.contains('van-button') || e.getAttribute('role') === 'button'
        || /(foot-s|submit|confirm|bet-btn|btn-bet)/i.test(typeof e.className === 'string' ? e.className : '');
      const btnLike = totalEls.filter(isFooterBtn);
      if (btnLike.length > 0) return btnLike[btnLike.length - 1];
      const wideBottom = totalEls.filter(e => (e.getBoundingClientRect ? e.getBoundingClientRect().width : e.offsetWidth) >= 60);
      if (wideBottom.length > 0) return wideBottom[wideBottom.length - 1];
    }

    // Priority 2: Explicit popup footer / Vant buttons
    const classBtn = Array.from(popup.querySelectorAll('.Betting__Popup-foot-s, [class*="foot-s" i], .van-button--warning, .van-button--danger, .van-button--primary, button[class*="submit" i], button[class*="confirm" i], [class*="btn-confirm" i], [class*="btn-submit" i]')).find(isElVisible);
    if (classBtn) return classBtn;

    // Priority 3: Keyword match
    const kwBtn = allPopupEls.find(e => {
      const t = (e.textContent || '').trim();
      return /^(Confirm|Submit|Order|Buy|Bet|Presale|Pre-sale|立即投注)$/i.test(t) && !/Cancel/i.test(t);
    });
    if (kwBtn) return kwBtn;

    return totalEls.length > 0 ? totalEls[totalEls.length - 1] : null;
  }

  async function setModalQuantity(popup, targetAmount) {
    const intAmount = Math.max(1, Math.round(Number(targetAmount)) || 1);

    // 1. Ensure 1X Balance Chip is active
    try {
      const balanceChips = Array.from(popup.querySelectorAll('div, span, button, uni-view')).filter(e => {
        const t = (e.textContent || '').trim();
        return ['1', '10', '100', '1000'].includes(t) && e.children.length === 0 && e.offsetHeight > 15;
      });
      const chip1 = balanceChips.find(e => (e.textContent || '').trim() === '1');
      if (chip1) {
        dispatchClick(chip1);
        await sleep(60);
      }
    } catch (e) { }

    // 2. Set Stepper Input value
    const inp = popup.querySelector('.van-stepper__input, input[type="tel"], input[type="number"], input');
    if (inp) {
      try {
        inp.focus();
        inp.value = '';
        const proto = window.HTMLInputElement.prototype;
        const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (nativeSetter) nativeSetter.call(inp, String(intAmount));
        else inp.value = String(intAmount);

        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(50);
        inp.blur();
      } catch (e) { }
    }
    await sleep(60);
  }

  // ── 10. BULLETPROOF BET EXECUTION (CALM 1S CADENCE) ──────────
  async function executeSingleBet(type, targetVal, amount) {
    lastConfirmAttempted = false;
    if (!amount || amount < 1) return false;

    // 0. Ensure no stray popup is open
    await dismissPopups();
    await sleep(250);

    // 1. Locate Big or Small button
    let targetBtn = (type === 'SIZE') ? findSizeButton(targetVal) : findNumberButton(targetVal);
    if (!targetBtn) {
      await sleep(300);
      targetBtn = (type === 'SIZE') ? findSizeButton(targetVal) : findNumberButton(targetVal);
    }

    if (!targetBtn) {
      console.warn(`[👑 JASH VIP] ❌ Could not find ${type} button for [${targetVal}]!`);
      return false;
    }

    // STEP 1: Click Big/Small button and poll for the visible bet popup modal (never double-clicks if popup opens)
    console.log(`[👑 JASH VIP] 🎯 STEP 1: Clicking ${type} [${targetVal}] button...`, targetBtn);
    dispatchClick(targetBtn);

    let popup = null;
    for (let i = 0; i < 6; i++) {
      await sleep(140);
      popup = findVisibleBetPopup();
      if (popup) break;
    }

    if (!popup) {
      const parentClickable = targetBtn.closest('button, [role="button"], uni-button, uni-view, .van-button, div') || targetBtn;
      console.log(`[👑 JASH VIP] 🔄 Popup not visible yet, dispatching full pointer/mouse click on [${targetVal}] container...`);
      dispatchFullPointerClick(parentClickable);
      for (let i = 0; i < 6; i++) {
        await sleep(140);
        popup = findVisibleBetPopup();
        if (popup) break;
      }
      if (!popup) {
        dispatchTouchTap(parentClickable);
        await sleep(300);
        popup = findVisibleBetPopup();
      }
    }

    if (!popup) {
      console.warn(`[👑 JASH VIP] ❌ Bet popup modal did not open!`);
      return false;
    }

    // STEP 3: Select the amount (chip 1 + stepper/input to amount)
    console.log(`[👑 JASH VIP] 💰 STEP 3: Selecting amount ₹${amount}...`);
    await setModalQuantity(popup, amount);

    // STEP 4: Wait 1 full second after setting amount
    console.log(`[👑 JASH VIP] ⏳ STEP 4: Waiting 1 second before pressing Total amount / Bet...`);
    await sleep(1000);

    // Locate the Total amount / Bet button
    const confirmBtn = findConfirmButton(popup);
    if (!confirmBtn) {
      console.warn(`[👑 JASH VIP] ❌ Total amount / Confirm button not found!`);
      await dismissPopups();
      return false;
    }

    // STEP 5: Press the Total amount or Bet button ONCE
    lastConfirmAttempted = true;
    console.log(`[👑 JASH VIP] 🚀 STEP 5: Pressing Total amount / Bet button!`, confirmBtn);
    dispatchClick(confirmBtn);

    // STEP 6: Wait 1 full second for submission to complete
    await sleep(1000);

    // Check if error toast appeared
    const toast = document.querySelector('.van-toast, [class*="toast"], .van-notify');
    if (toast && /invalid\s*parameter/i.test(toast.textContent || '')) {
      console.error(`[👑 JASH VIP] ❌ Platform rejected with: "${toast.textContent.trim()}"`);
      await dismissPopups();
      return false;
    }

    await dismissPopups();
    return true;
  }

  // 3-BET SEQUENTIAL ROUTINE: MAIN (BIG/SMALL) -> 3S -> OPP NUM 1 -> 3S -> OPP NUM 2
  async function executeBetSequence(predObj, activePeriod, currentBucket) {
    isBettingInProgress = true;
    lastBetTime = Date.now();

    const stake = getStakeForStep(martingaleStep);
    const targetPeriodStr = activePeriod || String(currentBucket);

    lastBetPeriod = targetPeriodStr;
    safeSet('JASH_LAST_BET_P', lastBetPeriod);

    console.log(`%c[👑 JASH VIP TRIGGER] #${targetPeriodStr} | Step ${martingaleStep} | ${predObj.prediction} ₹${stake}`,
      'background:#0b0c1e;color:#00ffff;font-size:13px;font-weight:bold;padding:4px 8px;border:1px solid #00ffff');

    pendingBet = {
      period: targetPeriodStr,
      prediction: predObj.prediction,
      stake: stake,
      placedAt: Date.now()
    };

    try {
      bettingStatusText = `BETTING ${predObj.prediction} (₹${stake})...`;
      updateHud();

      const ok = await executeSingleBet('SIZE', predObj.prediction, stake);

      await sleep(200);
      await dismissPopups();

      if (ok) {
        const rKey = activePeriod ? ('P_' + activePeriod) : ('B_' + currentBucket);
        PLACED_PERIODS.add(rKey);
        if (activePeriod) PLACED_PERIODS.add(activePeriod);
        else LOCKED_TIME_BUCKETS.add(currentBucket);
        FAILED_RETRY_MAP.delete(rKey);

        // Continuous play until a placed bet settles as LOSS
        cooldownSkipCount = 0;
        cooldownArmedPeriod = null;
        nextAllowedPeriod = null;
        safeRemove('JASH_NEXT_ALLOWED_P');
        safeRemove('JASH_SKIP_ROUNDS');
        safeRemove('JASH_COOLDOWN_FROM');
        bettingStatusText = `BET PLACED ✅ ${predObj.prediction} (₹${stake}) · PLAY UNTIL LOSS`;

        // Upsert into RECORDED_BETS ONLY when bet was successfully placed on the platform!
        const existingIdx = RECORDED_BETS.findIndex(b => String(b.period).trim() === targetPeriodStr.trim());
        const newEntry = {
          period: targetPeriodStr,
          prediction: predObj.prediction,
          targetNum: predObj.targetNum ?? null,
          confidence: predObj.confidence || null,
          stake: stake,
          pattern: predObj.patternLabel || 'ALINE VIP',
          won: null,
          isPending: true,
          time: new Date().toLocaleTimeString()
        };
        if (existingIdx !== -1) {
          RECORDED_BETS[existingIdx] = newEntry;
        } else {
          RECORDED_BETS.unshift(newEntry);
        }
        persistAll();
        pushToLiveDashboard({
          period:       targetPeriodStr,
          mode:         GAME_MODE || '30S',
          prediction:   predObj.prediction || '?',
          stake:        stake,
          status:       'PENDING',
          actualNumber: null,
          actualSize:   null,
          isExact:      false,
          confidence:   predObj.confidence || null
        });
      } else {
        const rKey = activePeriod ? ('P_' + activePeriod) : ('B_' + currentBucket);
        const prevFail = FAILED_RETRY_MAP.get(rKey) || { count: 0 };
        const nextCount = prevFail.count + 1;
        FAILED_RETRY_MAP.set(rKey, { count: nextCount, lastFailAt: Date.now(), confirmAttempted: lastConfirmAttempted });
        if (lastConfirmAttempted || nextCount >= 2) {
          PLACED_PERIODS.add(rKey);
          if (activePeriod) PLACED_PERIODS.add(activePeriod);
          else LOCKED_TIME_BUCKETS.add(currentBucket);
        } else {
          lastBetPeriod = null;
        }
        bettingStatusText = lastConfirmAttempted
          ? `BET UNCERTAIN ⚠️ ${predObj.prediction} [#${targetPeriodStr.slice(-4)}]`
          : `BET FAILED ❌ ${predObj.prediction} [#${targetPeriodStr.slice(-4)}] (${nextCount < 2 ? 'RETRYING' : 'SKIP RND'})`;
        pendingBet = null;
        // Do NOT alter active streak or Martingale on a failed bet!
        console.warn(`[👑 JASH VIP] ⚠️ Bet on #${targetPeriodStr} failed/aborted (attempt ${nextCount}, confirm=${lastConfirmAttempted}). Martingale held at Step ${martingaleStep + 1} (₹${stake}).`);
      }
    } catch (err) {
      console.error(`[👑 JASH VIP] Error in bet sequence:`, err);
    } finally {
      isBettingInProgress = false;
      updateHud();
    }
  }

  // ── 11. TIME UTILITIES (ADAPTIVE 1M & 30S) ─────────────────
  function parseCountdownText(text, maxAllowedSec, allowBareDigits) {
    const clean = (text || '').replace(/\s+/g, '');
    if (!clean || clean.length > 18) return null;
    const m = clean.match(/(\d{1,2}):(\d{2})/);
    if (m) {
      const sec = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
      if (!isNaN(sec) && sec >= 0 && sec <= maxAllowedSec) return sec;
    }
    if (allowBareDigits) {
      const dm = clean.match(/^(\d{2})(\d{2})$/);
      if (dm) {
        const sec = parseInt(dm[1], 10) * 60 + parseInt(dm[2], 10);
        if (!isNaN(sec) && sec >= 0 && sec <= maxAllowedSec) return sec;
      }
    }
    return null;
  }

  function getTimerSeconds() {
    const maxAllowedSec = (GAME_MODE === '30S') ? 31 : 61;
    const selectorGroups = [
      { sel: '.van-count-down, [class*="countdown" i], [class*="count-down" i], [class*="TimeLeft" i], [class*="time_box" i], [class*="timeBox" i], [class*="time-box" i], [class*="clock" i]', bare: true },
      { sel: '[class*="time" i]', bare: false }
    ];
    try {
      for (const group of selectorGroups) {
        const cdEls = document.querySelectorAll(group.sel);
        for (const el of cdEls) {
          if (el.closest('#jash-hud')) continue;
          if (el.closest('.game-history, .my-history, [class*="history" i], [class*="record" i], table, [class*="GameRecord" i]')) continue;
          if (!isElVisible(el)) continue;
          const sec = parseCountdownText(el.textContent, maxAllowedSec, group.bare);
          if (sec !== null) return sec;
        }
      }
    } catch (e) { }

    // Fallback: Clock-based modulo
    const iv = (GAME_MODE === '30S') ? 30 : 60;
    return iv - (Math.floor(Date.now() / 1000) % iv);
  }

  function getCurrentTimeBucket() {
    const ivMs = (GAME_MODE === '30S') ? 30000 : 60000;
    return Math.floor(Date.now() / ivMs);
  }

  // ── 11B. GAME MODE AUTO-SYNC & UI BINDING SYSTEM ──────────
  function updateModeButtonUI() {
    const modeBtn = document.getElementById('j-mode-btn');
    const modeTxt = document.getElementById('j-mode-text');
    if (!modeBtn || !modeTxt) return;
    if (GAME_MODE === '30S') {
      modeBtn.style.background = 'rgba(255,51,102,0.18)';
      modeBtn.style.borderColor = 'rgba(255,51,102,0.45)';
      modeBtn.style.color = '#ff3366';
      modeTxt.textContent = '🔥 WINGO 30S';
    } else {
      modeBtn.style.background = 'rgba(0,245,160,0.12)';
      modeBtn.style.borderColor = 'rgba(0,245,160,0.35)';
      modeBtn.style.color = '#00f5a0';
      modeTxt.textContent = '⚡ WINGO 1M';
    }
  }

  function detectActualGameMode() {
    // 1. Check current URL query, hash, and path
    try {
      const href = (window.location.href || '').toLowerCase();
      if (href.includes('wingo_30s') || href.includes('gamecode=wingo_30s') || href.includes('wingo30')) {
        return '30S';
      }
      if (href.includes('wingo_1m') || href.includes('gamecode=wingo_1m') || href.includes('wingo1m') || href.includes('wingo_60s')) {
        return '1M';
      }
    } catch (e) { }

    // 2. Check visible active tab buttons first (avoids hidden keep-alive tab DOM periods hijacking mode)
    try {
      const activeTabs = document.querySelectorAll('.van-tab--active, .active, [class*="tab" i][class*="active" i], [class*="tab" i][class*="selected" i]');
      for (const activeTab of activeTabs) {
        if (activeTab.closest('#jash-hud') || !isElVisible(activeTab)) continue;
        const tText = (activeTab.textContent || '').toLowerCase();
        if (tText.includes('30s') || tText.includes('30 s') || tText.includes('30sec')) return '30S';
        if (tText.includes('1m') || tText.includes('1 min') || tText.includes('1min') || tText.includes('60s')) return '1M';
      }
    } catch (e) { }

    // 3. Check visible DOM period numbers outside history tables
    try {
      const allText = Array.from(document.querySelectorAll('div, span, p, b, h1, h2, h3')).filter(e =>
        !e.closest('#jash-hud')
        && !e.closest('.game-history, .my-history, [class*="history" i], [class*="record" i], table')
        && isElVisible(e)
      );
      for (const el of allText) {
        const txt = (el.textContent || '').trim();
        const m = txt.match(/\b(202\d{11,15})\b/);
        if (m && txt.length < 35) {
          const p = m[1];
          if (p.includes('10005')) return '30S';
          if (p.includes('10001')) return '1M';
        }
      }
    } catch (e) { }

    return null;
  }

  function clearCrossModeState() {
    PLACED_PERIODS.clear();
    LOCKED_TIME_BUCKETS.clear();
    RESOLVED_PERIODS.clear();
    FAILED_RETRY_MAP.clear();
    nextAllowedPeriod = null;
    cooldownArmedPeriod = null;
    cooldownSkipCount = 0;
    activeWinStreak = 0;
    cycleBetCount = 0;
    safeRemove('JASH_NEXT_ALLOWED_P');
    safeRemove('JASH_SKIP_ROUNDS');
    safeRemove('JASH_COOLDOWN_FROM');
    safeRemove('JASH_BURST_COUNT');
    safeSet('JASH_ACTIVE_WIN_STREAK', '0');
    safeSet('JASH_CYCLE_BET_COUNT', '0');
  }

  function syncGameMode(forcedMode = null) {
    const detected = forcedMode || detectActualGameMode();
    if (detected && detected !== GAME_MODE) {
      console.log(`%c[👑 JASH VIP] 🔄 AUTO-SWITCHED GAME MODE: ${GAME_MODE} ➔ ${detected}`, 'background:linear-gradient(90deg,#ff3366,#ff0055);color:#fff;font-weight:900;padding:6px 12px;border-radius:4px;');
      GAME_MODE = detected;
      safeSet('JASH_MODE', GAME_MODE);

      DRAW_HISTORY_MAP.clear();
      LOTTERY_HISTORY = [];
      CURRENT_API_DRAWS = [];
      currentPeriod = null;
      pendingBet = null;
      lastFetchedTime = 0;
      clearCrossModeState();

      updateModeButtonUI();
      updateHud();
      fetchDrawHistory();
    }
  }

  // ── 12. CYBER GLASSMORPHIC VIP HUD (TRUSTED-TYPES & SPA SAFE) ──
  function makeDomEl(tag, css, props, children) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (props) {
      for (const k in props) {
        if (k === 'text') node.textContent = props[k];
        else if (k === 'value') node.value = props[k];
        else node.setAttribute(k, props[k]);
      }
    }
    if (children) {
      for (const c of children) {
        if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return node;
  }

  function createHud() {
    if (isTinySubframeNow()) return;
    const hostTarget = document.body || document.documentElement;
    if (!hostTarget || document.getElementById('jash-hud')) return;

    const hud = makeDomEl('div', `
      position:fixed!important;top:12px;right:12px;width:min(340px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow-y:auto;z-index:2147483647!important;
      display:block!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;
      background:rgba(8,11,20,0.95);
      border:1.5px solid rgba(0,245,160,0.55);border-radius:14px;
      backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);
      box-shadow:0 12px 40px rgba(0,0,0,0.85),0 0 20px rgba(0,245,160,0.22);
      font-family:-apple-system,BlinkMacSystemFont,'Space Grotesk',Segoe UI,Roboto,sans-serif;
      color:#fff;font-size:12px;padding:11px;user-select:none;
      transition:all 0.2s ease;
    `, { id: 'jash-hud' });

    const headerRowEl = makeDomEl('div',
      'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.08);padding-bottom:6px;cursor:move;',
      { id: 'j-header-row' },
      [
        makeDomEl('span', 'font-weight:900;font-size:13px;background:linear-gradient(135deg,#00f5a0,#00d9ff,#ff3366);-webkit-background-clip:text;-webkit-text-fill-color:transparent;', { text: '👑 JASH VIP ULTIMATE 1' }),
        makeDomEl('div', 'display:flex;align-items:center;gap:6px;', null, [
          makeDomEl('span', 'font-weight:900;color:#00f5a0;font-size:13px;font-family:monospace;', { id: 'j-timer', text: '--s' }),
          makeDomEl('button', 'background:rgba(255,255,255,0.1);border:none;color:#fff;border-radius:4px;font-size:10px;cursor:pointer;padding:2px 6px;', { id: 'j-min-btn', text: '−' })
        ])
      ]
    );

    const modeBtn = makeDomEl('button',
      'flex:1.4;padding:6px 0;background:rgba(0,245,160,0.12);border:1px solid rgba(0,245,160,0.35);border-radius:6px;color:#00f5a0;font-weight:900;font-size:10px;text-align:center;cursor:pointer;transition:all 0.2s;',
      { id: 'j-mode-btn', title: 'Click to toggle between 1M and 30S' },
      [
        makeDomEl('span', '', { id: 'j-mode-text', text: GAME_MODE === '30S' ? '🔥 WINGO 30S' : '⚡ WINGO 1M' }),
        ' ',
        makeDomEl('span', 'font-size:8px;opacity:0.75;', { text: '(TOGGLE)' })
      ]
    );

    const topBtnRow = makeDomEl('div', 'display:flex;gap:5px;margin-bottom:8px;', null, [
      modeBtn,
      makeDomEl('button', 'flex:1.6;padding:6px 0;background:linear-gradient(90deg,#00b040,#00ff6a);border:none;border-radius:6px;color:#000;font-weight:900;font-size:10.5px;cursor:pointer;box-shadow:0 0 10px rgba(0,255,106,0.3);', { id: 'j-start-btn', text: '▶ START AUTOBET' })
    ]);

    const statusPill = makeDomEl('div',
      'background:rgba(0,245,160,0.08);border:1px solid rgba(0,245,160,0.25);border-radius:6px;padding:5px 8px;font-size:10px;color:#00f5a0;font-weight:bold;text-align:center;margin-bottom:8px;font-family:monospace;',
      { id: 'j-status-pill', text: bettingStatusText }
    );

    const predCard = makeDomEl('div',
      'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:12px;text-align:center;margin-bottom:8px;',
      null,
      [
        makeDomEl('div', 'font-size:10px;color:#94a3b8;margin-bottom:4px;', { id: 'j-pattern-lbl', text: 'STRATEGY: SYNCING DRAWS...' }),
        makeDomEl('div', 'font-size:32px;font-weight:900;letter-spacing:2px;color:#E4FF4A;text-shadow:0 0 16px rgba(228,255,74,0.5);', { id: 'j-pred-call', text: '--' }),
        makeDomEl('div', 'display:flex;justify-content:center;gap:12px;font-size:11px;color:#94a3b8;margin-top:6px;', null, [
          makeDomEl('span', '', null, ['CONF: ', makeDomEl('b', 'color:#00f5a0;', { id: 'j-conf-val', text: '88%' })]),
          makeDomEl('span', '', null, ['MARTINGALE: ', makeDomEl('b', 'color:#ffcc00;', { id: 'j-mart-label', text: 'STEP 1 (₹5)' })])
        ])
      ]
    );

    const baseRow = makeDomEl('div',
      'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;background:rgba(255,255,255,0.02);padding:7px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.06);',
      null,
      [
        makeDomEl('div', 'flex:1;', null, [
          makeDomEl('div', 'font-size:9px;color:#94a3b8;', { text: 'BASE BET' }),
          makeDomEl('div', 'display:flex;align-items:center;gap:3px;margin-top:2px;', null, [
            makeDomEl('span', 'color:#00f5a0;font-weight:900;font-size:12px;', { text: '₹' }),
            makeDomEl('input', 'width:52px;background:#111528;border:1px solid rgba(0,245,160,0.4);border-radius:4px;color:#00f5a0;font-weight:900;font-size:12px;padding:2px 5px;outline:none;', { id: 'j-base-input', type: 'number', min: '1', value: String(BASE_MAIN_BET) })
          ])
        ]),
        makeDomEl('div', 'flex:1.2;', null, [
          makeDomEl('div', 'font-size:9px;color:#94a3b8;', { text: 'NEXT STAKE' }),
          makeDomEl('div', 'font-size:11.5px;font-weight:900;color:#ffcc00;font-family:monospace;margin-top:3px;', { id: 'j-next-bet-summary', text: `₹${getStakeForStep(martingaleStep)} (${getProgressionPreview()})` })
        ]),
        makeDomEl('button', 'background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.5);color:#fca5a5;border-radius:6px;font-size:10px;font-weight:900;padding:6px 10px;cursor:pointer;', { id: 'j-reset-step-btn', title: 'Reset Martingale step and clear cooldown', text: 'RESET 🔄' })
      ]
    );

    const tpRow = makeDomEl('div',
      'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px;background:rgba(0,245,160,0.04);padding:7px 9px;border-radius:8px;border:1px solid rgba(0,245,160,0.22);',
      null,
      [
        makeDomEl('button',
          `background:${TP_ENABLED ? 'linear-gradient(90deg,#00b040,#00f5a0)' : 'rgba(148,163,184,0.16)'};border:1px solid ${TP_ENABLED ? 'rgba(0,245,160,0.6)' : 'rgba(148,163,184,0.35)'};color:${TP_ENABLED ? '#000' : '#94a3b8'};border-radius:6px;font-size:10px;font-weight:900;padding:6px 8px;cursor:pointer;white-space:nowrap;`,
          { id: 'j-tp-btn', title: 'Toggle Take Profit Max Win Stop', text: TP_ENABLED ? '🎯 TP: ON' : '🎯 TP: OFF' }
        ),
        makeDomEl('div', 'display:flex;align-items:center;gap:4px;', null, [
          makeDomEl('span', 'font-size:9px;color:#94a3b8;font-weight:700;', { text: 'MAX:' }),
          makeDomEl('input', 'width:48px;background:#111528;border:1px solid rgba(0,245,160,0.4);border-radius:4px;color:#00f5a0;font-weight:900;font-size:12px;padding:2px 5px;outline:none;text-align:center;', { id: 'j-tp-input', type: 'number', min: '1', value: String(TP_TARGET) }),
          makeDomEl('button', 'background:rgba(0,217,255,0.12);border:1px solid rgba(0,217,255,0.35);color:#00d9ff;border-radius:4px;font-size:9.5px;font-weight:900;padding:3px 6px;cursor:pointer;', { id: 'j-tp-unit-btn', title: 'Switch unit between WINS count and ₹ net profit', text: TP_UNIT === 'PROFIT' ? '₹' : 'WINS' })
        ]),
        makeDomEl('div', 'font-size:10px;font-weight:900;font-family:monospace;color:#94a3b8;white-space:nowrap;', {
          id: 'j-tp-progress',
          text: TP_UNIT === 'PROFIT' ? `${tpSessionProfit >= 0 ? '+' : ''}₹${tpSessionProfit.toFixed(0)}/₹${TP_TARGET}` : `${tpSessionWins}/${TP_TARGET}`
        })
      ]
    );

    const cooldownRow = makeDomEl('div',
      'background:rgba(139,92,246,0.1);border:1px dashed rgba(139,92,246,0.35);border-radius:6px;padding:5px 8px;font-size:9.5px;color:#c084fc;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;',
      { id: 'j-cooldown-badge' },
      [
        makeDomEl('span', '', null, ['🎲 ', makeDomEl('b', '', { text: 'CYCLE:' }), ' WIN UNTIL LOSS · 1-15 RNG']),
        makeDomEl('span', 'font-weight:900;font-family:monospace;color:#00f5a0;', { id: 'j-cooldown-timer', text: `PLAY · ${activeWinStreak}W STREAK` })
      ]
    );

    const winRatePct = (wins + losses) > 0 ? Math.round((wins / (wins + losses)) * 100) : 0;
    const statsRow = makeDomEl('div', 'display:flex;gap:4px;margin-bottom:8px;font-size:9.5px;text-align:center;', null, [
      makeDomEl('div', 'flex:1;background:rgba(0,245,160,0.08);padding:5px 0;border-radius:6px;border:1px solid rgba(0,245,160,0.2);', null, [
        makeDomEl('div', 'color:#94a3b8;', { text: 'WINS' }),
        makeDomEl('div', 'color:#00f5a0;font-weight:bold;font-size:13px;', { id: 'j-wins-val', text: String(wins) })
      ]),
      makeDomEl('div', 'flex:1;background:rgba(239,68,68,0.08);padding:5px 0;border-radius:6px;border:1px solid rgba(239,68,68,0.2);', null, [
        makeDomEl('div', 'color:#94a3b8;', { text: 'LOSSES' }),
        makeDomEl('div', 'color:#ef4444;font-weight:bold;font-size:13px;', { id: 'j-loss-val', text: String(losses) })
      ]),
      makeDomEl('div', 'flex:1;background:rgba(228,255,74,0.08);padding:5px 0;border-radius:6px;border:1px solid rgba(228,255,74,0.2);', null, [
        makeDomEl('div', 'color:#94a3b8;', { text: 'WIN RATE' }),
        makeDomEl('div', 'color:#E4FF4A;font-weight:bold;font-size:13px;', { id: 'j-rate-val', text: `${winRatePct}%` })
      ])
    ]);

    const historyBox = makeDomEl('div',
      'background:rgba(0,0,0,0.2);padding:6px;border-radius:8px;border:1px solid rgba(255,255,255,0.05);max-height:120px;overflow-y:auto;',
      { id: 'j-history-box' },
      [
        makeDomEl('div', 'font-size:9px;color:#94a3b8;margin-bottom:4px;font-weight:bold;', { text: 'RECENT BETS & HEDGE RESULTS' }),
        makeDomEl('div', 'display:flex;flex-direction:column;gap:3px;font-size:9.5px;font-family:monospace;', { id: 'j-bets-list' })
      ]
    );

    const mainBodyEl = makeDomEl('div', '', { id: 'j-main-body' }, [
      topBtnRow, statusPill, predCard, baseRow, tpRow, cooldownRow, statsRow, historyBox
    ]);

    hud.appendChild(headerRowEl);
    hud.appendChild(mainBodyEl);
    (document.body || document.documentElement).appendChild(hud);

    // Draggable HUD functionality (mouse + touch)
    let isDragging = false, startX, startY, origLeft, origTop;
    const headerRow = hud.querySelector('#j-header-row');
    const beginDrag = (cx, cy, target) => {
      if (target && target.tagName === 'BUTTON') return;
      isDragging = true;
      startX = cx;
      startY = cy;
      const rect = hud.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
      hud.style.right = 'auto';
      hud.style.bottom = 'auto';
      hud.style.left = origLeft + 'px';
      hud.style.top = origTop + 'px';
    };
    const moveDrag = (cx, cy) => {
      if (!isDragging) return;
      hud.style.left = (origLeft + (cx - startX)) + 'px';
      hud.style.top = (origTop + (cy - startY)) + 'px';
    };
    headerRow.addEventListener('mousedown', (e) => beginDrag(e.clientX, e.clientY, e.target));
    window.addEventListener('mousemove', (e) => moveDrag(e.clientX, e.clientY));
    window.addEventListener('mouseup', () => { isDragging = false; });
    headerRow.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) beginDrag(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
      if (isDragging && e.touches && e.touches[0]) moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener('touchend', () => { isDragging = false; });

    // Minimize Toggle
    hud.querySelector('#j-min-btn').onclick = () => {
      isMinimized = !isMinimized;
      hud.querySelector('#j-main-body').style.display = isMinimized ? 'none' : 'block';
      hud.querySelector('#j-min-btn').textContent = isMinimized ? '+' : '−';
    };

    // Mode Toggle
    hud.querySelector('#j-mode-btn').onclick = () => {
      syncGameMode(GAME_MODE === '30S' ? '1M' : '30S');
    };

    // Start / Stop Autobet Button (Unfreezes and clears locks instantly)
    const startBtn = hud.querySelector('#j-start-btn');
    startBtn.onclick = () => {
      running = !running;
      isBettingInProgress = false;
      PLACED_PERIODS.clear();
      LOCKED_TIME_BUCKETS.clear();
      FAILED_RETRY_MAP.clear();
      if (running && (tpTriggered || isTakeProfitReached())) {
        tpSessionWins = 0;
        tpSessionProfit = 0;
        tpTriggered = false;
      }
      bettingStatusText = running ? 'RUNNING · SCANNING ROUND' : 'STOPPED';
      persistAll();
      updateHud();
    };

    // Take Profit (Max Win Stop) Controls
    const tpBtn = hud.querySelector('#j-tp-btn');
    if (tpBtn) {
      tpBtn.onclick = () => {
        TP_ENABLED = !TP_ENABLED;
        if (TP_ENABLED && isTakeProfitReached()) {
          tpSessionWins = 0;
          tpSessionProfit = 0;
          tpTriggered = false;
        }
        persistAll();
        updateHud();
      };
    }

    const tpInp = hud.querySelector('#j-tp-input');
    if (tpInp) {
      const handleTpChange = (e) => {
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 1) {
          TP_TARGET = val;
          TP_ENABLED = true;
          tpTriggered = false;
          persistAll();
          updateHud();
        }
      };
      tpInp.addEventListener('input', handleTpChange);
      tpInp.addEventListener('change', handleTpChange);
    }

    const tpUnitBtn = hud.querySelector('#j-tp-unit-btn');
    if (tpUnitBtn) {
      tpUnitBtn.onclick = () => {
        TP_UNIT = (TP_UNIT === 'WINS') ? 'PROFIT' : 'WINS';
        tpTriggered = false;
        persistAll();
        updateHud();
      };
    }

    // Base Bet Input Listener (Dynamic Multiplier & Progression)
    const baseInp = hud.querySelector('#j-base-input');
    if (baseInp) {
      const handleBaseChange = (e) => {
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 1) {
          BASE_MAIN_BET = val;
          safeSet('JASH_BASE_MAIN', val.toString());
          updateHud();
        }
      };
      baseInp.addEventListener('input', handleBaseChange);
      baseInp.addEventListener('change', handleBaseChange);
    }

    // Reset Step & History & Cooldown Button
    const resetStepBtn = hud.querySelector('#j-reset-step-btn');
    if (resetStepBtn) {
      resetStepBtn.onclick = () => {
        martingaleStep = 0;
        LOSS_STREAK = 0;
        currentEngineLevel = 1;
        wins = 0;
        losses = 0;
        tpSessionWins = 0;
        tpSessionProfit = 0;
        tpTriggered = false;
        activeWinStreak = 0;
        cycleBetCount = 0;
        RECORDED_BETS = [];
        PLACED_PERIODS.clear();
        RESOLVED_PERIODS.clear();
        LOCKED_TIME_BUCKETS.clear();
        FAILED_RETRY_MAP.clear();
        nextAllowedPeriod = null;
        cooldownArmedPeriod = null;
        cooldownSkipCount = 0;
        pendingBet = null;
        lastBetPeriod = null;
        safeRemove('JASH_BETS');
        safeRemove('JASH_WINS');
        safeRemove('JASH_LOSSES');
        safeRemove('JASH_STEP');
        safeRemove('JASH_LOSS_STREAK');
        safeRemove('JASH_NEXT_ALLOWED_P');
        safeRemove('JASH_SKIP_ROUNDS');
        safeRemove('JASH_COOLDOWN_FROM');
        safeRemove('JASH_BURST_COUNT');
        safeRemove('JASH_ACTIVE_WIN_STREAK');
        safeRemove('JASH_LAST_BET_P');
        safeRemove('JASH_TP_SESS_WINS');
        safeRemove('JASH_TP_SESS_PROFIT');
        bettingStatusText = `HISTORY & STATS RESET · READY`;
        persistAll();
        updateHud();
      };
    }

    // Optional legacy inputs safeguard
    const inpMain = hud.querySelector('#j-base-main-input');
    if (inpMain) {
      inpMain.onchange = () => {
        BASE_MAIN_BET = Math.max(1, parseInt(inpMain.value, 10) || 5);
        inpMain.value = BASE_MAIN_BET;
        persistAll();
        updateHud();
      };
    }
    const inpOpp = hud.querySelector('#j-base-opp-input');
    if (inpOpp) {
      inpOpp.onchange = () => {
        BASE_OPP_BET = Math.max(1, parseInt(inpOpp.value, 10) || 2);
        inpOpp.value = BASE_OPP_BET;
        persistAll();
        updateHud();
      };
    }
    const martSelect = hud.querySelector('#j-mart-select');
    if (martSelect) {
      martSelect.onchange = () => {
        MARTINGALE_MODE = martSelect.value;
        persistAll();
        updateHud();
      };
    }
    const hedgeToggle = hud.querySelector('#j-hedge-toggle');
    if (hedgeToggle) {
      hedgeToggle.onclick = () => {
        HEDGE_MULTIPLIES = !HEDGE_MULTIPLIES;
        hedgeToggle.textContent = HEDGE_MULTIPLIES ? 'ON' : 'OFF';
        persistAll();
        updateHud();
      };
    }
  }

  function updateHud() {
    const hud = document.getElementById('jash-hud');
    if (!hud) return;

    // Sync Start / Stop Button with running state
    const startBtnEl = hud.querySelector('#j-start-btn');
    if (startBtnEl) {
      startBtnEl.textContent = running ? '■ STOP AUTOBET' : '▶ START AUTOBET';
      startBtnEl.style.background = running ? 'linear-gradient(90deg,#ff3366,#ff0055)' : 'linear-gradient(90deg,#00b040,#00ff6a)';
      startBtnEl.style.color = running ? '#fff' : '#000';
    }

    // Sync Take Profit Controls & Progress
    const tpBtnEl = hud.querySelector('#j-tp-btn');
    if (tpBtnEl) {
      tpBtnEl.textContent = TP_ENABLED ? '🎯 TP: ON' : '🎯 TP: OFF';
      tpBtnEl.style.background = TP_ENABLED ? 'linear-gradient(90deg,#00b040,#00f5a0)' : 'rgba(148,163,184,0.16)';
      tpBtnEl.style.borderColor = TP_ENABLED ? 'rgba(0,245,160,0.6)' : 'rgba(148,163,184,0.35)';
      tpBtnEl.style.color = TP_ENABLED ? '#000' : '#94a3b8';
    }
    const tpUnitEl = hud.querySelector('#j-tp-unit-btn');
    if (tpUnitEl) {
      tpUnitEl.textContent = TP_UNIT === 'PROFIT' ? '₹' : 'WINS';
    }
    const tpProgEl = hud.querySelector('#j-tp-progress');
    if (tpProgEl) {
      tpProgEl.textContent = TP_UNIT === 'PROFIT'
        ? `${tpSessionProfit >= 0 ? '+' : ''}₹${tpSessionProfit.toFixed(0)}/₹${TP_TARGET}`
        : `${tpSessionWins}/${TP_TARGET}`;
      tpProgEl.style.color = isTakeProfitReached() ? '#ffcc00' : (TP_ENABLED ? '#00f5a0' : '#94a3b8');
    }

    // Status Pill with Dynamic Glow
    const statusPill = hud.querySelector('#j-status-pill');
    if (statusPill) {
      statusPill.textContent = bettingStatusText;
      if (bettingStatusText.includes('TAKE PROFIT')) {
        statusPill.style.background = 'rgba(245,158,11,0.22)';
        statusPill.style.borderColor = 'rgba(251,191,36,0.75)';
        statusPill.style.color = '#fde047';
        statusPill.style.boxShadow = '0 0 14px rgba(251,191,36,0.35)';
      } else if (bettingStatusText.includes('RNG') || bettingStatusText.includes('WAIT ') || bettingStatusText.includes('LOSS WAIT') || bettingStatusText.includes('ROUND')) {
        statusPill.style.background = 'rgba(139,92,246,0.18)';
        statusPill.style.borderColor = 'rgba(139,92,246,0.55)';
        statusPill.style.color = '#c084fc';
        statusPill.style.boxShadow = '0 0 12px rgba(139,92,246,0.3)';
      } else if (bettingStatusText.includes('WAITING 7S')) {
        statusPill.style.background = 'rgba(234,179,8,0.15)';
        statusPill.style.borderColor = 'rgba(234,179,8,0.45)';
        statusPill.style.color = '#fde047';
        statusPill.style.boxShadow = 'none';
      } else if (bettingStatusText.includes('PLACED') || bettingStatusText.includes('RUNNING')) {
        statusPill.style.background = 'rgba(0,245,160,0.1)';
        statusPill.style.borderColor = 'rgba(0,245,160,0.35)';
        statusPill.style.color = '#00f5a0';
        statusPill.style.boxShadow = 'none';
      } else if (bettingStatusText.includes('FAILED') || bettingStatusText.includes('STOPPED')) {
        statusPill.style.background = 'rgba(239,68,68,0.12)';
        statusPill.style.borderColor = 'rgba(239,68,68,0.4)';
        statusPill.style.color = '#f87171';
        statusPill.style.boxShadow = 'none';
      }
    }

    const pred = computePrediction();

    // Cycle / Wait Timer Display in HUD
    const cdTimer = hud.querySelector('#j-cooldown-timer');
    if (cdTimer) {
      if (nextAllowedPeriod && currentPeriod) {
        try {
          const curP = BigInt(currentPeriod);
          const targetP = BigInt(nextAllowedPeriod);
          if (curP < targetP) {
            const armedP = (cooldownArmedPeriod && /^\d+$/.test(String(cooldownArmedPeriod))) ? BigInt(String(cooldownArmedPeriod)) : null;
            const left = armedP !== null && curP <= armedP
              ? Math.max(1, Number(targetP - curP - 1n))
              : Number(targetP - curP);
            cdTimer.textContent = `WAIT ${left} RND · RNG`;
            cdTimer.style.color = '#c084fc';
          } else {
            cdTimer.textContent = `PLAY · ${activeWinStreak}W STREAK · BET ${cycleBetCount + 1}`;
            cdTimer.style.color = '#00f5a0';
          }
        } catch (e) {
          cdTimer.textContent = `PLAY · ${activeWinStreak}W STREAK · BET ${cycleBetCount + 1}`;
          cdTimer.style.color = '#00f5a0';
        }
      } else {
        cdTimer.textContent = `PLAY · ${activeWinStreak}W STREAK · BET ${cycleBetCount + 1}`;
        cdTimer.style.color = '#00f5a0';
      }
    }

    // Mode
    const modeText = hud.querySelector('#j-mode-text');
    if (modeText) modeText.textContent = GAME_MODE === '30S' ? '🔥 WINGO 30S' : '⚡ WINGO 1M';

    // Prediction & Opposite Numbers
    const predCall = hud.querySelector('#j-pred-call');
    const oppNumsEl = hud.querySelector('#j-opp-nums');
    const patLbl = hud.querySelector('#j-pattern-lbl');
    const confVal = hud.querySelector('#j-conf-val');

    if (pred && !pred.noData) {
      if (predCall) {
        predCall.textContent = pred.prediction;
        predCall.style.color = (pred.prediction === 'BIG') ? '#ffaa00' : '#00d9ff';
      }
      if (oppNumsEl) {
        oppNumsEl.textContent = `[${pred.oppNums.join(', ')}]`;
      }
      if (patLbl) patLbl.textContent = pred.patternLabel || 'ALINE VIP';
      if (confVal) confVal.textContent = (pred.confidence || 96) + '%';
    }

    // Martingale Label & Next Bet Summary
    const martLabel = hud.querySelector('#j-mart-label');
    const curStake = getStakeForStep(martingaleStep);
    if (martLabel) {
      martLabel.textContent = `STEP ${martingaleStep + 1} (₹${curStake})`;
    }

    const nextSummary = hud.querySelector('#j-next-bet-summary');
    if (nextSummary) {
      nextSummary.textContent = `Next: ₹${curStake} (${getProgressionPreview()})`;
    }

    // Stats
    const wEl = hud.querySelector('#j-wins-val');
    const lEl = hud.querySelector('#j-loss-val');
    const rEl = hud.querySelector('#j-rate-val');
    if (wEl) wEl.textContent = wins;
    if (lEl) lEl.textContent = losses;
    if (rEl) {
      const total = wins + losses;
      rEl.textContent = total > 0 ? (Math.round((wins / total) * 100) + '%') : '0%';
    }

    // History List (TrustedHTML-safe DOM rendering)
    const listEl = hud.querySelector('#j-bets-list');
    if (listEl) {
      while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
      if (!RECORDED_BETS || RECORDED_BETS.length === 0) {
        listEl.appendChild(makeDomEl('div', 'color:#64748b;text-align:center;padding:10px 0;font-size:9.5px;font-style:italic;', { text: 'No recorded bets yet' }));
      } else {
        RECORDED_BETS.forEach(b => {
          const wonColor = (b.won && b.won.includes('WIN')) ? '#00f5a0' : ((b.won && b.won.includes('LOSS')) ? '#ef4444' : '#ffaa00');
          const pShort = String(b.period || '').slice(-4);
          listEl.appendChild(makeDomEl('div',
            'display:flex;justify-content:space-between;padding:3px 4px;border-bottom:1px solid rgba(255,255,255,0.03);color:#cbd5e1;',
            null,
            [
              makeDomEl('span', '', null, [`#${pShort} `, makeDomEl('b', '', { text: String(b.prediction || '--') }), ` (₹${b.stake || 5})`]),
              makeDomEl('span', `color:${wonColor};font-weight:bold;`, { text: b.won || 'PENDING...' })
            ]
          ));
        });
      }
    }
  }

  // ── 13. AUTOBET CYCLE (ADAPTIVE 1M & 30S) ─────────────────
  async function botCycle() {
    try {
      syncGameMode();

      const secondsLeft = getTimerSeconds();
      const currentBucket = getCurrentTimeBucket();

      const tEl = document.getElementById('j-timer');
      if (tEl) {
        tEl.textContent = secondsLeft + 's';
        tEl.style.color = (secondsLeft <= 5) ? '#ff3366' : '#00f5a0';
      }

      // Faster poll near boundary
      const isBoundary = (GAME_MODE === '30S')
        ? (secondsLeft <= 3 || secondsLeft >= 28)
        : (secondsLeft <= 4 || secondsLeft >= 58);
      if (isBoundary) fetchDrawHistory();

      // Watchdog: If betting is stuck for > 15s, unfreeze
      if (isBettingInProgress && (Date.now() - lastBetTime > 15000)) {
        console.warn('[👑 JASH VIP] ⚠️ Watchdog: resetting stuck betting lock.');
        isBettingInProgress = false;
      }

      let activePeriod = null;
      let maxFound = 0n;
      const allText = Array.from(document.querySelectorAll('div, span, p, b')).filter(e => !e.closest('#jash-hud'));
      for (const el of allText) {
        const txt = (el.textContent || '').trim();
        const m = txt.match(/\b(202[6-9]\d{10,14}|02[6-9]\d{10,14})\b/);
        if (m && txt.length < 35) {
          try {
            let pStr = m[1];
            if (pStr.startsWith('02')) pStr = '2' + pStr;
            const pVal = BigInt(pStr);
            if (pVal > maxFound) {
              maxFound = pVal;
              activePeriod = pStr;
            }
          } catch (e) { }
        }
      }

      if (CURRENT_API_DRAWS.length > 0) {
        try {
          const apiTopIssue = CURRENT_API_DRAWS[0].issueNumber;
          const domSeries = getPeriodSeriesTag(activePeriod);
          const apiSeries = getPeriodSeriesTag(apiTopIssue);
          if (domSeries && apiSeries && domSeries !== apiSeries) {
            console.warn(`[👑 JASH VIP] 🔄 Mode desync (${domSeries} DOM vs ${apiSeries} API) -> syncing to ${domSeries}`);
            syncGameMode(domSeries);
            return;
          }
          const apiNextBig = BigInt(apiTopIssue) + 1n;
          const apiNext = apiNextBig.toString();
          // Trust API period over any far-off DOM number (> apiNext + 2) to prevent false cooldown resets
          if (!activePeriod || maxFound <= apiNextBig || maxFound > apiNextBig + 2n) {
            activePeriod = apiNext;
          }
        } catch (e) { }
      }

      currentPeriod = activePeriod;
      checkAllPendingBets();
      const pred = computePrediction();
      updateHud();

      // Prune sets
      if (PLACED_PERIODS.size > 50) PLACED_PERIODS = new Set(Array.from(PLACED_PERIODS).slice(-20));
      if (LOCKED_TIME_BUCKETS.size > 50) LOCKED_TIME_BUCKETS = new Set(Array.from(LOCKED_TIME_BUCKETS).slice(-20));
      if (RESOLVED_PERIODS.size > 50) RESOLVED_PERIODS = new Set(Array.from(RESOLVED_PERIODS).slice(-20));
      if (FAILED_RETRY_MAP.size > 30) {
        Array.from(FAILED_RETRY_MAP.keys()).slice(0, FAILED_RETRY_MAP.size - 15).forEach(k => FAILED_RETRY_MAP.delete(k));
      }

      // Guard conditions
      if (running && checkTakeProfitStop()) return;
      if (!running || isBettingInProgress) return;
      if (pred.noData) return;

      // 🔄 NORMAL 1-15 RNG WAIT AFTER LOSS (STRICT WAIT — NO 3-LVL LOSS OVERRIDE)
      const cycleRefStr = activePeriod || String(currentBucket);
      if (nextAllowedPeriod && cycleRefStr) {
        try {
          const curP = BigInt(cycleRefStr);
          const targetP = BigInt(nextAllowedPeriod);
          const curSeries = getPeriodSeriesTag(cycleRefStr);
          const targetSeries = getPeriodSeriesTag(nextAllowedPeriod);
          const isStaleTarget = (curSeries && targetSeries && curSeries !== targetSeries) || (targetP - curP > 30n);
          if (curP < targetP && !isStaleTarget) {
            const armedBig = (cooldownArmedPeriod && /^\d+$/.test(String(cooldownArmedPeriod))) ? BigInt(String(cooldownArmedPeriod)) : null;
            const targetShort = String(targetP).slice(-4);
            if (armedBig !== null && curP <= armedBig) {
              const nextSkip = Math.max(1, Number(targetP - curP - 1n));
              bettingStatusText = `💔 LOSS WAIT · NEXT ${nextSkip} RND${nextSkip > 1 ? 'S' : ''} (PLAY #${targetShort})`;
            } else {
              const roundsLeft = Number(targetP - curP);
              bettingStatusText = `⏳ RNG WAIT ${roundsLeft} ROUND${roundsLeft > 1 ? 'S' : ''} (PLAY #${targetShort})`;
            }
            updateHud();
            return; // STRICT 1-15 RNG SKIP UNTIL targetP REACHED
          } else {
            nextAllowedPeriod = null;
            cooldownArmedPeriod = null;
            cooldownSkipCount = 0;
            cycleBetCount = 0; // fresh cycle starts — reset min-2-bets counter
            safeRemove('JASH_NEXT_ALLOWED_P');
            safeRemove('JASH_SKIP_ROUNDS');
            safeRemove('JASH_COOLDOWN_FROM');
          }
        } catch (e) {
          nextAllowedPeriod = null;
        }
      }

      const roundKey = activePeriod ? ('P_' + activePeriod) : ('B_' + currentBucket);
      if (PLACED_PERIODS.has(roundKey)) return;
      if (!activePeriod && LOCKED_TIME_BUCKETS.has(currentBucket)) return;
      if (activePeriod && (lastBetPeriod === activePeriod || RECORDED_BETS.some(b => String(b.period).trim() === String(activePeriod).trim()))) {
        PLACED_PERIODS.add(roundKey);
        return;
      }

      const retryInfo = FAILED_RETRY_MAP.get(roundKey);
      if (retryInfo) {
        if (retryInfo.confirmAttempted || retryInfo.count >= 2) {
          PLACED_PERIODS.add(roundKey);
          return;
        }
        if (Date.now() - retryInfo.lastFailAt < 1400) return;
      }

      // 🛑 MARTINGALE SAFETY SYNC: If prior placed bet hasn't settled yet, poll aggressively & hold until secondsLeft <= 12
      if (activePeriod && /^\d+$/.test(activePeriod)) {
        const curSeries = getPeriodSeriesTag(activePeriod);
        const hasOlderPending = RECORDED_BETS.some(b => {
          try {
            const bSeries = getPeriodSeriesTag(b.period);
            if (curSeries && bSeries && curSeries !== bSeries) return false;
            return b.isPending && b.period && /^\d+$/.test(String(b.period)) && BigInt(b.period) < BigInt(activePeriod);
          } catch (e) { return false; }
        });
        if (hasOlderPending) {
          fetchDrawHistory(true);
          if (secondsLeft > 12) {
            bettingStatusText = `⏳ SYNCING PREV BET RESULT FOR MARTINGALE...`;
            updateHud();
            return;
          }
        }
      }

      // 7 Seconds after round start:
      // In 30S mode: Round starts at 30s -> 23s down to 6s (allows late API draws)
      // In 1M mode: Round starts at 60s -> 53s down to 8s
      const minBetSec = (GAME_MODE === '30S') ? 6 : 8;
      const maxBetSec = (GAME_MODE === '30S') ? 23 : 53;
      const canBet = secondsLeft <= maxBetSec && secondsLeft >= minBetSec;

      if (canBet) {
        await executeBetSequence(pred, activePeriod, currentBucket);
      } else if (running && !isBettingInProgress && !PLACED_PERIODS.has(roundKey)) {
        if (secondsLeft > maxBetSec) {
          bettingStatusText = `⏳ WAITING 7S AFTER START (${secondsLeft - maxBetSec}s)...`;
        } else {
          bettingStatusText = `⏳ ROUND CLOSING (${secondsLeft}s) · WAIT NEXT`;
        }
        updateHud();
      }
    } catch (e) {
      isBettingInProgress = false;
    }
  }

  // ── 14. INITIALIZATION & DYNAMIC LISTENERS ────────────────
  window.addEventListener('hashchange', () => syncGameMode());
  window.addEventListener('popstate', () => syncGameMode());
  setInterval(syncGameMode, 600);

  document.addEventListener("click", (e) => {
    try {
      const el = e.target;
      if (!el || el.closest("#jash-hud")) return;
      const txt = (el.textContent || "").trim().toLowerCase();
      if (/(30s|30sec|30\s*sec|30\s*second|30秒|wingo\s*30)/i.test(txt)) {
        syncGameMode('30S');
      } else if (/(1m|1min|1\s*min|1\s*minute|60s|1分|wingo\s*1)/i.test(txt)) {
        syncGameMode('1M');
      }
    } catch (err) { }
  }, true);

  let botTimersStarted = false;
  function ensureHud() {
    try {
      if (isTinySubframeNow()) return;
      const hostTarget = document.body || document.documentElement;
      if (!hostTarget) return;
      const existing = document.getElementById('jash-hud');
      if (!existing) {
        createHud();
      } else if (document.body && existing.parentElement !== document.body) {
        document.body.appendChild(existing);
      }
    } catch (e) {
      console.error('[👑 JASH VIP] ensureHud error:', e);
    }
  }

  function initBot() {
    try { syncGameMode(); } catch (e) { }
    ensureHud();
    try { fetchDrawHistory(); } catch (e) { }

    if (!botTimersStarted) {
      botTimersStarted = true;
      window.addEventListener('resize', ensureHud);
      setInterval(ensureHud, 500);
      setInterval(botCycle, 400);
      setInterval(fetchDrawHistory, 2000);
      setTimeout(ensureHud, 150);
      setTimeout(ensureHud, 600);
      setTimeout(ensureHud, 1500);

      try {
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
          const obs = new MutationObserver(() => {
            if (document.body && !document.getElementById('jash-hud')) ensureHud();
          });
          obs.observe(document.documentElement, { childList: true, subtree: true });
        }
      } catch (e) { }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBot);
    window.addEventListener('load', initBot);
    setTimeout(initBot, 350);
  } else {
    initBot();
  }

})();
