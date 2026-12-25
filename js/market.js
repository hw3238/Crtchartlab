// CRT 차트랩 터미널 — 시장 현황: 공포·탐욕, 김치프리미엄, 도미넌스, 무기한 선물, 펀딩비 과열 레이더
import { fetchFearGreed, fetchKimchi, fetchGlobal, fetchAllTickers, fetchFundingRadar } from './api.js';
import { FUTURES_LIST, WATCHLIST, FUNDING_HOT_PCT } from './config.js';
import {
  $, $$, escapeHtml, fmtPrice, fmtSignedPct, pctClass, fmtCompactUsd, fmtKrw, fmtUsd,
  fmtKstShort, fmtNum, priceDecimals, toast,
} from './utils.js';

const FNG_KO = {
  'Extreme Fear': '극단적 공포',
  'Fear': '공포',
  'Neutral': '중립',
  'Greed': '탐욕',
  'Extreme Greed': '극단적 탐욕',
};
const FNG_COLOR = (v) => (v <= 25 ? '#FF5A5F' : v <= 45 ? '#F5B94B' : v <= 55 ? '#9FB0C3' : v <= 75 ? '#C8FF3E' : '#2CE09B');

function sparklineSvg(values) {
  const W = 300, H = 46, P = 6;
  if (!values.length) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? (W - 2 * P) / (values.length - 1) : 0;
  const pts = values.map((v, i) => [P + i * step, P + (1 - (v - min) / span) * (H - 2 * P)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${H - P} L${pts[0][0].toFixed(1)},${H - P} Z`;
  const last = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="7일 추이">
    <defs><linearGradient id="fngFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#C8FF3E" stop-opacity=".30"/><stop offset="100%" stop-color="#C8FF3E" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${area}" fill="url(#fngFill)"/>
    <path d="${line}" fill="none" stroke="#C8FF3E" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3" fill="#C8FF3E"/>
  </svg>`;
}

export function initMarket({ onSelectSymbol }) {
  let sortMode = 'default';
  const expanded = new Set();
  let tickerMap = null;
  let activeSymbol = '';
  let timersStarted = false;

  /* ── 공포·탐욕 ─────────────────────────────────────────────────── */
  function renderFearGreed(d) {
    const valEl = $('#fngValue');
    valEl.textContent = d.value;
    valEl.style.color = FNG_COLOR(d.value);
    const label = $('#fngLabel');
    label.textContent = FNG_KO[d.label] || d.label;
    label.className = `badge ${d.value <= 25 ? 'badge--down' : d.value <= 45 ? 'badge--warn' : d.value >= 56 ? 'badge--up' : ''}`;
    const hist = d.history || [];
    const prev = hist.length > 1 ? hist[hist.length - 2].value : null;
    const delta = prev == null ? null : d.value - prev;
    $('#fngDelta').textContent = delta == null ? '전일 값 없음' : `어제 대비 ${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta)}`;
    $('#fngSpark').innerHTML = sparklineSvg(hist.map((h) => h.value));
    $('#fngMeter').style.left = `${Math.max(0, Math.min(100, d.value))}%`;
  }

  /* ── 김치프리미엄 ──────────────────────────────────────────────── */
  function renderKimchi(d) {
    const el = $('#kimchiValue');
    el.textContent = fmtSignedPct(d.premiumPct);
    el.className = `kimchi-value num ${pctClass(d.premiumPct)}`;
    const state = $('#kimchiState');
    state.textContent = d.premiumPct >= 0 ? '프리미엄' : '역프리미엄';
    state.className = `badge ${d.premiumPct >= 0 ? 'badge--up' : 'badge--cyan'}`;
    $('#kimchiBithumb').textContent = fmtKrw(d.bithumb);
    $('#kimchiGlobal').textContent = fmtUsd(d.usd);
    $('#kimchiFx').textContent = fmtNum(d.fx, 2);
    $('#kimchiConverted').textContent = fmtKrw(d.converted);
  }

  /* ── 도미넌스 & 글로벌 ─────────────────────────────────────────── */
  function renderGlobal(d) {
    $('#domBtc').textContent = d.btcDom != null ? `${d.btcDom.toFixed(1)}%` : '–';
    $('#domBtcBar').style.width = `${Math.max(0, Math.min(100, d.btcDom || 0))}%`;
    $('#domEth').textContent = d.ethDom != null ? `${d.ethDom.toFixed(1)}%` : '–';
    $('#domEthBar').style.width = `${Math.max(0, Math.min(100, d.ethDom || 0))}%`;
    $('#globalMcap').textContent = fmtCompactUsd(d.mcap);
    $('#globalVol').textContent = fmtCompactUsd(d.vol);
    const chg = $('#globalChg');
    chg.textContent = d.chg24 != null ? fmtSignedPct(d.chg24) : '–';
    chg.className = `num ${pctClass(d.chg24)}`;
    $('#globalCoins').textContent = d.coins != null ? fmtNum(d.coins, 0) : '–';
    $('#globalSource').textContent = (d.source || 'COINLORE').toUpperCase();
    $('#globalFootnote').textContent = d.source === 'CoinGecko'
      ? 'CoinGecko /global (폴백 경로) · 1차 CoinLore'
      : d.source === 'CoinPaprika'
        ? 'CoinPaprika /v1/global (폴백 경로) — ETH 도미넌스는 제공되지 않음'
        : 'CoinLore /global · 폴백 CoinGecko → CoinPaprika · 1분마다 갱신';
  }

  /* ── 주요 무기한 선물 테이블 ────────────────────────────────────── */
  function sortRows(rows) {
    const arr = rows.slice();
    if (sortMode === 'change') arr.sort((a, b) => (b.change24hPct ?? -Infinity) - (a.change24hPct ?? -Infinity));
    else if (sortMode === 'volume') arr.sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0));
    return arr;
  }

  function renderFutures() {
    const body = $('#futuresBody');
    if (!tickerMap) return;
    const rows = FUTURES_LIST.map((sym) => {
      const meta = WATCHLIST.find((w) => w.symbol === sym) || { symbol: sym, base: sym.replace('USDT', ''), ko: '' };
      const t = tickerMap.get(sym);
      return { ...meta, ...(t || {}) };
    });
    const sorted = sortRows(rows);
    body.innerHTML = sorted.map((r) => {
      if (r.price === undefined) {
        return `<tr class="row-main" data-symbol="${r.symbol}"><td><div class="sym-cell"><b>${r.base}</b><span>${escapeHtml(r.ko)}</span></div></td><td colspan="5" class="empty-cell">시세 없음</td></tr>`;
      }
      const d = priceDecimals(r.price);
      const isActive = activeSymbol === r.symbol;
      const isOpen = expanded.has(r.symbol);
      const fundCls = Number.isFinite(r.fundingPct) ? pctClass(r.fundingPct) : 'is-flat';
      const main = `<tr class="row-main${isActive ? ' is-active' : ''}" data-symbol="${r.symbol}" tabindex="0" aria-label="${r.symbol} 차트 보기">
        <td><div class="sym-cell"><b>${r.base}</b><span>${escapeHtml(r.ko)}</span></div></td>
        <td class="price-cell">${fmtPrice(r.price, d)}</td>
        <td class="num ${pctClass(r.change24hPct)}">${fmtSignedPct(r.change24hPct)}</td>
        <td class="num ${fundCls}">${Number.isFinite(r.fundingPct) ? fmtSignedPct(r.fundingPct, 4) : '–'}</td>
        <td class="num">${fmtCompactUsd(r.volume24h)}</td>
        <td><button type="button" class="expand-btn" data-expand="${r.symbol}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-label="${r.symbol} 상세 ${isOpen ? '접기' : '펼치기'}">${isOpen ? '−' : '+'}</button></td>
      </tr>`;
      const detail = isOpen ? `<tr class="row-detail" data-detail="${r.symbol}">
        <td colspan="6">
          <div class="detail-grid">
            <div><span class="k">24h 고가</span><span class="v">${fmtPrice(r.high24h, d)}</span></div>
            <div><span class="k">24h 저가</span><span class="v">${fmtPrice(r.low24h, d)}</span></div>
            <div><span class="k">24h 시가</span><span class="v">${fmtPrice(r.open24h, d)}</span></div>
            <div><span class="k">펀딩비</span><span class="v ${fundCls}">${Number.isFinite(r.fundingPct) ? fmtSignedPct(r.fundingPct, 4) : '–'}</span></div>
            <div><span class="k">미결제약정 (OI)</span><span class="v">${fmtCompactUsd(r.openInterestUsd)}</span></div>
            <div><span class="k">OI 수량</span><span class="v">${fmtNum(r.holdingAmount, 0)} ${r.base}</span></div>
            <div><span class="k">마크가</span><span class="v">${fmtPrice(r.markPrice, d)}</span></div>
            <div><span class="k">인덱스가</span><span class="v">${r.indexPrice != null ? fmtPrice(r.indexPrice, d) : '–'}</span></div>
          </div>
        </td>
      </tr>` : '';
      return main + detail;
    }).join('');
  }

  /* ── 펀딩비 과열 레이더 ────────────────────────────────────────── */
  function fundingItem(r, side) {
    const hot = Math.abs(r.fundingPct) >= FUNDING_HOT_PCT;
    return `<li><button type="button" class="funding-item" data-symbol="${r.symbol}" aria-label="${r.base} 차트 보기">
      <span class="f-sym"><b>${escapeHtml(r.base)}</b><em>${fmtCompactUsd(r.volume24h)} · <span class="${pctClass(r.change24hPct)}">${fmtSignedPct(r.change24hPct)}</span></em></span>
      <span class="f-val">
        <span class="f-fr ${side === 'long' ? 'is-down' : 'is-up'}">${fmtSignedPct(r.fundingPct, 4)}</span>
        ${hot ? '<span class="badge badge--warn">과열</span>' : ''}
      </span>
    </button></li>`;
  }

  function renderFunding(radar) {
    $('#fundingLong').innerHTML = radar.longs.length
      ? radar.longs.map((r) => fundingItem(r, 'long')).join('')
      : '<li class="empty-cell">조건에 맞는 코인 무기한 종목이 없습니다</li>';
    $('#fundingShort').innerHTML = radar.shorts.length
      ? radar.shorts.map((r) => fundingItem(r, 'short')).join('')
      : '<li class="empty-cell">조건에 맞는 코인 무기한 종목이 없습니다</li>';
  }

  /* ── 상단 바 미니 시세 ─────────────────────────────────────────── */
  function renderStrip(map) {
    for (const el of $$('#tickerStrip [data-strip]')) {
      const t = map.get(el.dataset.strip);
      if (!t) continue;
      $('[data-strip-price]', el).textContent = fmtPrice(t.price, priceDecimals(t.price));
      const chg = $('[data-strip-chg]', el);
      chg.textContent = fmtSignedPct(t.change24hPct);
      chg.className = `num ${pctClass(t.change24hPct)}`;
    }
  }

  /* ── 새로고침 ──────────────────────────────────────────────────── */
  async function refreshSnapshot(force = false) {
    const pills = [];
    const [fng, kimchi, global] = await Promise.allSettled([fetchFearGreed(), fetchKimchi(), fetchGlobal(force)]);
    if (fng.status === 'fulfilled') { renderFearGreed(fng.value); if (fng.value.stale) pills.push('공탐 캐시'); }
    if (kimchi.status === 'fulfilled') { renderKimchi(kimchi.value); if (kimchi.value.stale) pills.push('김프 캐시'); }
    if (global.status === 'fulfilled') { renderGlobal(global.value); if (global.value.stale) pills.push('글로벌 캐시'); }
    $('#marketUpdated').textContent = `갱신 ${fmtKstShort(Date.now())} KST${pills.length ? ' · ' + pills.join(', ') : ''}`;
  }

  async function refreshTickers(force = false) {
    try {
      const { map, stale } = await fetchAllTickers(force);
      tickerMap = map;
      renderFutures();
      renderStrip(map);
      if (stale) $('#marketUpdated').textContent = `갱신 ${fmtKstShort(Date.now())} KST · 티커 캐시`;
    } catch (e) {
      $('#futuresBody').innerHTML = '<tr><td colspan="6" class="empty-cell">선물 시세를 불러오지 못했습니다 — 잠시 후 새로고침해 주세요</td></tr>';
    }
    try {
      const radar = await fetchFundingRadar();
      renderFunding(radar);
    } catch (e) {
      $('#fundingLong').innerHTML = '<li class="empty-cell">펀딩비 데이터를 불러오지 못했습니다</li>';
      $('#fundingShort').innerHTML = '<li class="empty-cell">—</li>';
    }
  }

  async function refresh(force = false) {
    await Promise.all([refreshSnapshot(force), refreshTickers(force)]);
  }

  /* ── 이벤트 ────────────────────────────────────────────────────── */
  $('#futuresSort')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-sort]');
    if (!btn) return;
    sortMode = btn.dataset.sort;
    $$('#futuresSort button').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderFutures();
  });

  $('#futuresBody')?.addEventListener('click', (e) => {
    const exp = e.target.closest('[data-expand]');
    if (exp) {
      e.stopPropagation();
      const sym = exp.dataset.expand;
      if (expanded.has(sym)) expanded.delete(sym); else expanded.add(sym);
      renderFutures();
      return;
    }
    const row = e.target.closest('tr.row-main');
    if (row?.dataset.symbol) onSelectSymbol(row.dataset.symbol);
  });

  $('#futuresBody')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('tr.row-main');
    if (row && e.target === row) {
      e.preventDefault();
      onSelectSymbol(row.dataset.symbol);
    }
  });

  $('#fundingCard')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.funding-item');
    if (btn?.dataset.symbol) onSelectSymbol(btn.dataset.symbol);
  });

  $('#marketRefreshBtn')?.addEventListener('click', async () => {
    const btn = $('#marketRefreshBtn');
    btn.disabled = true;
    btn.textContent = '갱신 중…';
    await refresh(true);
    btn.disabled = false;
    btn.textContent = '새로고침';
    toast('시장 현황을 새로 불러왔습니다');
  });

  function setActiveSymbol(sym) {
    activeSymbol = sym;
    if (tickerMap) renderFutures();
  }

  function startTimers() {
    if (timersStarted) return;
    timersStarted = true;
    setInterval(() => { if (!document.hidden) refreshTickers(false); }, 30_000);
    setInterval(() => { if (!document.hidden) refreshSnapshot(false); }, 60_000);
  }

  return { refresh, refreshSnapshot, refreshTickers, setActiveSymbol, startTimers };
}
