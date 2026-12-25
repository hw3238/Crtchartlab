// CRT 차트랩 터미널 — 앱 진입점: 라우팅, 실시간 차트, 오버레이, CRT 패널, PWA
import {
  $, $$, fmtPrice, fmtSignedPct, pctClass, fmtCompactUsd, fmtKstShort, priceDecimals,
  kstParts, storageGet, storageSet, STORAGE_KEYS, toast, loadScript,
} from './utils.js';
import { fetchCandles, fetchLiveCandles, fetchTicker } from './api.js';
import { ChartController } from './chart.js';
import { initMarket } from './market.js';
import { initMacro } from './macro.js';
import { initSession } from './session.js';
import { initTools } from './tools.js';

const VIEWS = ['chart', 'market', 'macro', 'session', 'tools'];
const LIVE_MS = 4000;
const pad2 = (n) => String(n).padStart(2, '0');

const state = {
  view: 'chart',
  symbol: 'BTCUSDT',
  tf: '4H',
  overlays: { crt: true, ema: true, volume: true },
};

let chartCtrl = null;
let market = null;
let macro = null;
let session = null;
let tools = null;
let loadSeq = 0;
let liveFails = 0;
let liveTickCount = 0;
let lastTicker = null;
let deferredPrompt = null;

/* ── 연결 상태 pill ─────────────────────────────────────────────── */
function setConn(name) {
  const el = $('#connStatus');
  if (!el) return;
  const labels = { live: 'LIVE', stale: 'STALE', offline: 'OFFLINE' };
  el.dataset.state = name;
  const span = el.querySelector('span');
  if (span) span.textContent = labels[name] || String(name).toUpperCase();
}

/* ── 차트 로딩 상태 ──────────────────────────────────────────────── */
function setChartState(mode, text) {
  const el = $('#chartState');
  const txt = $('#chartStateText');
  const btn = $('#chartRetryBtn');
  const spinner = el.querySelector('.spinner');
  if (mode === 'hidden') { el.hidden = true; return; }
  el.hidden = false;
  txt.textContent = text;
  btn.hidden = mode !== 'error';
  if (spinner) spinner.style.display = mode === 'error' ? 'none' : '';
}

/* ── 숫자 표기 ──────────────────────────────────────────────────── */
function fmtVol(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(2)}K`;
  return n.toFixed(2);
}

/* ── OHLCV 바 ────────────────────────────────────────────────────── */
function updateOhlcv(candle, isHover) {
  if (!candle) return;
  const d = priceDecimals(candle.close);
  $('#oOpen').textContent = fmtPrice(candle.open, d);
  $('#oHigh').textContent = fmtPrice(candle.high, d);
  $('#oLow').textContent = fmtPrice(candle.low, d);
  $('#oClose').textContent = fmtPrice(candle.close, d);
  $('#oVol').textContent = fmtVol(candle.volume);
  const last = chartCtrl?.getLastCandle();
  const suffix = isHover ? ' · 크로스헤어' : (last && candle.time === last.time ? ' · 진행 중' : '');
  $('#oTime').textContent = `${fmtKstShort(candle.time * 1000)}${suffix}`;
}

function updateEmaLegend() {
  if (!chartCtrl) return;
  const last = chartCtrl.getLastCandle();
  const d = last ? priceDecimals(last.close) : 2;
  const e = chartCtrl.getEmaLast();
  $('#ema20Val').textContent = e.ema20 != null ? fmtPrice(e.ema20, d) : '데이터 부족';
  $('#ema50Val').textContent = e.ema50 != null ? fmtPrice(e.ema50, d) : '데이터 부족';
  $('#ema200Val').textContent = e.ema200 != null ? fmtPrice(e.ema200, d) : '데이터 부족(200봉 필요)';
}

/* ── CRT 패널 ────────────────────────────────────────────────────── */
function renderCrtPanel() {
  const crt = chartCtrl?.getCrt();
  const candles = chartCtrl?.candles || [];
  const last = candles[candles.length - 1];
  const badge = $('#crtBadge');
  const title = $('#crtTitle');
  const meta = $('#crtMeta');
  const desc = $('#crtDesc');
  const levels = $('#crtLevels');

  if (!crt || !last) {
    badge.textContent = 'CRT';
    badge.className = 'badge';
    title.textContent = 'CRT 구조 분석 중…';
    meta.textContent = '';
    desc.textContent = '불러온 캔들에서 C1 기준봉과 C2 스윕을 찾고 있습니다.';
    levels.innerHTML = '';
    return;
  }

  const d = priceDecimals(last.close);
  const f = (v) => fmtPrice(v, d);
  const tf = state.tf;
  const tKst = (sec) => fmtKstShort(sec * 1000);

  if (crt.kind === 'forming') {
    const s = crt.sweep;
    const isBull = s.dir === 'bullish';
    badge.textContent = 'SWEEP FORMING';
    badge.className = 'badge badge--warn';
    title.textContent = isBull ? 'C2 저점 스윕 진행 중 — 롱 셋업 대기' : 'C2 고점 스윕 진행 중 — 숏 셋업 대기';
    meta.textContent = `${tf} 진행 봉 · ${tKst(s.c2.time)} 시작`;
    desc.innerHTML = `현재 ${tf} 봉이 C1 ${isBull ? '저점' : '고점'} <b>${f(s.sweptLevel)}</b> 을(를) 꼬리로 <b>${f(s.sweepBy)} (${s.sweepPct.toFixed(2)}%)</b> 뚫고 C1 범위(${f(s.c1.low)}–${f(s.c1.high)}) 안에 머물고 있습니다. <b>봉 마감까지 이 위치를 지키면 스윕 확정</b> → 다음 봉(C3) 확장 방향의 ${isBull ? '롱' : '숏'} 진입을 준비하세요.`;
    levels.innerHTML = `
      <span class="crt-level crt-level--hi">C1 고점 <b>${f(s.c1.high)}</b></span>
      <span class="crt-level crt-level--lo">C1 저점 <b>${f(s.c1.low)}</b></span>
      <span class="crt-level">C1 범위 <b>${s.rangePct.toFixed(2)}%</b></span>
      <span class="crt-level">스윕 꼬리 <b>${f(s.sweepBy)}</b> (${s.sweepPct.toFixed(2)}%)</span>
      <span class="crt-level">C1 범위 내 종가 위치 <b>${Math.round(s.closePos * 100)}%</b></span>`;
    return;
  }

  if (crt.kind === 'confirmed') {
    const s = crt.sweep;
    const isBull = s.dir === 'bullish';
    badge.textContent = 'SWEEP DETECTED';
    badge.className = 'badge badge--lime';
    title.textContent = isBull ? 'C2 저점 스윕 확정 — 롱 셋업 대기' : 'C2 고점 스윕 확정 — 숏 셋업 대기';
    meta.textContent = `${s.barsSince}봉 전 · ${tKst(s.c2.time)} 마감`;
    let stateLine;
    if (s.barsSince === 0) stateLine = `C2 스윕이 방금 마감됐습니다 — 다음 ${tf} 봉(C3)의 확장을 기다리세요.`;
    else if (s.invalidated) stateLine = `스윕 이후 가격이 C1 ${isBull ? '저점' : '고점'} 을(를) 다시 이탈했습니다 — 셋업 무효, 다음 C1을 기다리세요.`;
    else if (s.expanded) stateLine = `C3 확장 확인 — 종가가 C1 ${isBull ? '고점' : '저점'} ${f(s.oppositeLevel)} 을(를) 넘어섰습니다 (${s.barsSince}봉 경과).`;
    else stateLine = `C3 진행 중 — 스윕 후 ${s.barsSince}봉 경과, 아직 C1 ${isBull ? '고점' : '저점'} 돌파 전입니다.`;
    desc.innerHTML = `C2가 C1 ${isBull ? '저점' : '고점'} <b>${f(s.sweptLevel)}</b> 을(를) 꼬리로 <b>${f(s.sweepBy)} (${s.sweepPct.toFixed(2)}%)</b> 뚫고 C1 범위(${f(s.c1.low)}–${f(s.c1.high)}) 안에 종가를 형성했습니다. ${stateLine}`;
    levels.innerHTML = `
      <span class="crt-level crt-level--hi">C1 고점 <b>${f(s.c1.high)}</b></span>
      <span class="crt-level crt-level--lo">C1 저점 <b>${f(s.c1.low)}</b></span>
      <span class="crt-level">C1 범위 <b>${s.rangePct.toFixed(2)}%</b></span>
      <span class="crt-level">스윕 꼬리 <b>${f(s.sweepBy)}</b> (${s.sweepPct.toFixed(2)}%)</span>
      <span class="crt-level">C1 범위 내 종가 위치 <b>${Math.round(s.closePos * 100)}%</b></span>`;
    return;
  }

  // kind === 'none'
  const c = crt.candidate;
  badge.textContent = 'C1 WATCH';
  badge.className = 'badge badge--subtle';
  title.textContent = '스윕 대기 — 다음 C1 기준봉 관찰';
  meta.textContent = `${tf} · 마감봉 ${tKst(c.time)}`;
  desc.innerHTML = `최근 48봉 안에 확정된 스윕이 없습니다. 직전 마감봉의 고점 <b>${f(c.high)}</b> · 저점 <b>${f(c.low)}</b> 을(를) <b>C1 후보</b>로 표시 중입니다. 이 범위를 꼬리로 뚫고 종가가 다시 안으로 들어오는 C2 스윕을 기다리세요.`;
  levels.innerHTML = `
    <span class="crt-level crt-level--hi">C1 후보 고점 <b>${f(c.high)}</b></span>
    <span class="crt-level crt-level--lo">C1 후보 저점 <b>${f(c.low)}</b></span>
    <span class="crt-level">범위 <b>${(((c.high - c.low) / c.low) * 100).toFixed(2)}%</b></span>`;
}

/* ── 활성 티커 통계 ──────────────────────────────────────────────── */
function applyTickerReadout(t) {
  const d = priceDecimals(t.price);
  $('#chartPrice').textContent = fmtPrice(t.price, d);
  const chg = $('#chartChange');
  chg.textContent = fmtSignedPct(t.change24hPct);
  chg.className = `chg num ${pctClass(t.change24hPct)}`;
  const fund = $('#statFunding');
  fund.textContent = Number.isFinite(t.fundingPct) ? fmtSignedPct(t.fundingPct, 4) : '–';
  fund.className = `v num ${Number.isFinite(t.fundingPct) ? pctClass(t.fundingPct) : ''}`;
  $('#statOi').textContent = fmtCompactUsd(t.openInterestUsd);
  $('#statVol').textContent = fmtCompactUsd(t.volume24h);
  $('#statHigh24').textContent = fmtPrice(t.high24h, d);
  $('#statLow24').textContent = fmtPrice(t.low24h, d);
  $('#statMark').textContent = fmtPrice(t.markPrice, d);
}

async function refreshActiveTicker(seq = loadSeq) {
  const sym = state.symbol;
  try {
    const t = await fetchTicker(sym);
    if (seq !== loadSeq) return;
    lastTicker = t;
    applyTickerReadout(t);
  } catch { /* 16초 뒤 재시도 */ }
}

/* ── 차트 로드/실시간 갱신 ───────────────────────────────────────── */
async function loadChart() {
  if (!chartCtrl) return;
  const seq = ++loadSeq;
  const { symbol, tf } = state;
  $('#chartSymbol').textContent = symbol;
  $('#chartTfBadge').textContent = tf;
  lastTicker = null;
  setChartState('loading', `${symbol} · ${tf} 캔들 불러오는 중…`);
  try {
    const res = await fetchCandles(symbol, tf);
    if (seq !== loadSeq) return;
    chartCtrl.setData({ symbol, tf, candles: res.candles });
    chartCtrl.setOverlay('crt', state.overlays.crt);
    chartCtrl.setOverlay('ema', state.overlays.ema);
    chartCtrl.setOverlay('volume', state.overlays.volume);
    $('#chartSrcBadge').textContent = res.stale ? `${res.source} · 캐시` : res.source;
    setChartState('hidden');
    const last = chartCtrl.getLastCandle();
    const d = priceDecimals(last.close);
    $('#chartPrice').textContent = fmtPrice(last.close, d);
    $('#chartChange').textContent = '–';
    $('#chartChange').className = 'chg num';
    $('#chartUpdated').textContent = `마지막 갱신 ${fmtKstShort(Date.now())} KST · ${LIVE_MS / 1000}초마다 자동${res.stale ? ' · 캐시 데이터' : ''}`;
    updateEmaLegend();
    updateOhlcv(last, false);
    renderCrtPanel();
    setConn(res.stale ? 'stale' : 'live');
    liveFails = 0;
    refreshActiveTicker(seq);
  } catch (e) {
    if (seq !== loadSeq) return;
    setChartState('error', '시세를 불러오지 못했습니다 — 네트워크 또는 거래소 API 상태를 확인한 뒤 다시 시도하세요.');
    $('#chartUpdated').textContent = '데이터 없음';
    setConn('stale');
  }
}

async function liveTick() {
  if (document.hidden || !chartCtrl || !chartCtrl.candles.length) return;
  const seq = loadSeq;
  const { symbol, tf } = state;
  try {
    const list = await fetchLiveCandles(symbol, tf);
    if (seq !== loadSeq) return;
    const r = chartCtrl.mergeLive(list);
    liveFails = 0;
    setConn('live');
    if (r.changed) {
      const last = chartCtrl.getLastCandle();
      const d = priceDecimals(last.close);
      $('#chartPrice').textContent = fmtPrice(last.close, d);
      updateOhlcv(last, false);
      updateEmaLegend();
      renderCrtPanel();
      $('#chartUpdated').textContent = `마지막 갱신 ${fmtKstShort(Date.now())} KST · ${LIVE_MS / 1000}초마다 자동`;
    }
    if (r.appended || liveTickCount % 4 === 0) refreshActiveTicker(seq);
    liveTickCount++;
  } catch (e) {
    liveFails++;
    if (liveFails >= 3) setConn('stale');
  }
}

/* ── 티커 칩 · 타임프레임 · 오버레이 ─────────────────────────────── */
function ensureChip(sym) {
  const row = $('#tickerChips');
  if (!row || row.querySelector(`.chip[data-symbol="${sym}"]`)) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip';
  btn.dataset.symbol = sym;
  btn.innerHTML = `${sym.replace(/USDT$/, '')}<span>레이더</span>`;
  row.appendChild(btn);
}

function updateActiveChips() {
  $$('#tickerChips .chip').forEach((c) => c.classList.toggle('is-active', c.dataset.symbol === state.symbol));
}

function selectSymbol(sym) {
  if (!sym) return;
  state.symbol = sym;
  ensureChip(sym);
  updateActiveChips();
  loadChart();
  market?.setActiveSymbol(sym);
}

function selectSymbolFromAnywhere(sym) {
  selectSymbol(sym);
  setView('chart');
}

function initOverlays() {
  const saved = storageGet(STORAGE_KEYS.overlays, null);
  if (saved && typeof saved === 'object') {
    for (const k of ['crt', 'ema', 'volume']) if (typeof saved[k] === 'boolean') state.overlays[k] = saved[k];
  }
  $$('.toggle[data-overlay]').forEach((btn) => {
    const key = btn.dataset.overlay;
    const on = !!state.overlays[key];
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/* ── 뷰 라우팅 ──────────────────────────────────────────────────── */
let appReady = false;
function setView(view, { updateHash = true } = {}) {
  if (!VIEWS.includes(view)) view = 'chart';
  state.view = view;
  $$('.view').forEach((sec) => {
    const on = sec.dataset.view === view;
    sec.classList.toggle('is-active', on);
    sec.hidden = !on;
  });
  $$('#sideNav .nav-item, #bottomNav .bnav-item').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  if (updateHash && location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  window.scrollTo(0, 0);
  if (appReady) {
    if (view === 'market') market?.refresh(false);
    if (view === 'macro') macro?.reload();
  }
}

/* ── PWA ─────────────────────────────────────────────────────────── */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const doReg = () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { /* http(s) 밖이면 등록 불가 */ });
  };
  if (document.readyState === 'complete') doReg();
  else window.addEventListener('load', doReg);
}

function initInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = $('#installBtn');
    if (btn) btn.hidden = false;
  });
  $('#installBtn')?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch { /* noop */ }
    deferredPrompt = null;
    $('#installBtn').hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    const btn = $('#installBtn');
    if (btn) btn.hidden = true;
    toast('CRT 차트랩 터미널을 홈 화면에 설치했습니다');
  });
}

/* ── 부트스트랩 ─────────────────────────────────────────────────── */
async function ensureLwc() {
  if (window.LightweightCharts) return true;
  try {
    await loadScript('https://cdn.jsdelivr.net/npm/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js');
  } catch { return false; }
  return !!window.LightweightCharts;
}

async function init() {
  initOverlays();

  // 내비게이션
  $('#sideNav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) setView(btn.dataset.view);
  });
  $('#bottomNav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) setView(btn.dataset.view);
  });
  window.addEventListener('hashchange', () => setView((location.hash || '').replace('#', '') || 'chart', { updateHash: false }));

  // 티커 칩 / 타임프레임 / 오버레이
  $('#tickerChips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (chip?.dataset.symbol) selectSymbol(chip.dataset.symbol);
  });
  $('#tfSeg')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tf]');
    if (!btn || btn.dataset.tf === state.tf) return;
    state.tf = btn.dataset.tf;
    $$('#tfSeg button').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    loadChart();
  });
  $$('.toggle[data-overlay]').forEach((btn) => btn.addEventListener('click', () => {
    const key = btn.dataset.overlay;
    const on = !state.overlays[key];
    state.overlays[key] = on;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    chartCtrl?.setOverlay(key, on);
    storageSet(STORAGE_KEYS.overlays, state.overlays);
  }));
  $('#chartRetryBtn')?.addEventListener('click', () => loadChart());

  // 세션·시계 (동기 시작 — 바로 화면 채움)
  session = initSession();
  session.start();

  // 차트
  const lwcOk = await ensureLwc();
  if (lwcOk) {
    try {
      chartCtrl = new ChartController($('#chartContainer'));
      chartCtrl.onHover((c) => {
        if (c) updateOhlcv(c, true);
        else updateOhlcv(chartCtrl.getLastCandle(), false);
      });
      await loadChart();
      setInterval(liveTick, LIVE_MS);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) liveTick(); });
    } catch (err) {
      setChartState('error', '차트를 초기화하지 못했습니다 — 새로고침해 주세요.');
    }
  } else {
    setChartState('error', '차트 라이브러리(Lightweight Charts)를 불러오지 못했습니다 — 네트워크 확인 후 다시 시도하세요.');
  }

  // 시장 현황
  market = initMarket({ onSelectSymbol: selectSymbolFromAnywhere });
  market.setActiveSymbol(state.symbol);
  market.startTimers();
  market.refresh(true);

  // 거시 캘린더
  macro = initMacro();
  macro.start();

  // 트레이더 도구
  tools = initTools({
    getActiveMarket: () => {
      const last = chartCtrl?.getLastCandle();
      const price = lastTicker?.price ?? last?.close ?? NaN;
      return { symbol: state.symbol, price };
    },
  });

  // PWA + 연결 상태
  registerSW();
  initInstallPrompt();
  window.addEventListener('offline', () => {
    setConn('offline');
    toast('오프라인 상태 — 저장된 화면과 마지막 데이터만 보입니다', 'warn');
  });
  window.addEventListener('online', () => {
    setConn('live');
    liveTick();
  });

  appReady = true;
  // 디버그/검증용 훅 (읽기 전용 용도)
  window.__CRT_APP__ = { state, getChart: () => chartCtrl, loadChart, liveTick };
  const initial = (location.hash || '').replace('#', '');
  setView(VIEWS.includes(initial) ? initial : 'chart', { updateHash: false });
  updateActiveChips();
}

init().catch((e) => {
  console.error('[crt] init failed', e);
  setChartState('error', '앱을 초기화하지 못했습니다 — 새로고침해 주세요.');
});
