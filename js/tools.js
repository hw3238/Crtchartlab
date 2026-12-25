// CRT 차트랩 터미널 — 트레이더 도구함: 손익비·포지션 사이즈·추정 청산가 계산기 + 매매 복기 일지(CSV)
import {
  $, $$, fmtUsd, fmtSignedUsd, fmtPrice, fmtQty, fmtSigned, fmtKstShort, priceDecimals,
  storageGet, storageSet, STORAGE_KEYS, toast, uid, escapeHtml, kstParts,
} from './utils.js';

const MMR = 0.005; // 유지증거금률 가정 (0.5%)

const CALC_FIELDS = ['calcSeed', 'calcRisk', 'calcLev', 'calcFee', 'calcEntry', 'calcSl', 'calcTp'];
const RESULT_IDS = ['resRR', 'resRiskUsd', 'resSlPct', 'resTpPct', 'resQty', 'resNotional', 'resMargin', 'resLiq', 'resProfit', 'resLoss', 'resFees', 'resRRNet'];

export function initTools({ getActiveMarket }) {
  /* ════════ 1. 손익비 · 포지션 사이즈 · 추정 청산가 계산기 ════════ */
  const calcForm = $('#calcForm');

  function restoreCalc() {
    const saved = storageGet(STORAGE_KEYS.calc, null);
    if (!saved) return;
    for (const id of CALC_FIELDS) {
      const el = document.getElementById(id);
      if (el && saved[id] !== undefined && saved[id] !== null) el.value = saved[id];
    }
  }
  function persistCalc() {
    const data = {};
    for (const id of CALC_FIELDS) data[id] = document.getElementById(id).value;
    storageSet(STORAGE_KEYS.calc, data);
  }

  function clearCalc() {
    for (const id of RESULT_IDS) document.getElementById(id).textContent = '–';
    document.getElementById('resRR').style.color = '';
    const badge = $('#calcDirection');
    badge.textContent = '–';
    badge.className = 'badge badge--lime';
    const warn = $('#calcWarning');
    warn.hidden = true;
    warn.innerHTML = '';
  }

  function runCalc() {
    const seed = parseFloat($('#calcSeed').value);
    const riskPct = parseFloat($('#calcRisk').value);
    const lev = parseFloat($('#calcLev').value);
    const feePct = parseFloat($('#calcFee').value);
    const entry = parseFloat($('#calcEntry').value);
    const sl = parseFloat($('#calcSl').value);
    const tp = parseFloat($('#calcTp').value);

    const valid = [seed, riskPct, lev, feePct, entry, sl, tp].every(Number.isFinite)
      && seed > 0 && riskPct > 0 && lev >= 1 && feePct >= 0 && entry > 0 && sl > 0 && tp > 0 && entry !== sl;

    if (!valid) {
      clearCalc();
      $('#calcHint').textContent = '진입가·손절가·목표가를 숫자로 입력하세요 · SL < Entry → LONG, SL > Entry → SHORT 자동 판별';
      return;
    }

    const dir = sl < entry ? 'LONG' : 'SHORT';
    const badge = $('#calcDirection');
    badge.textContent = dir;
    badge.className = `badge ${dir === 'LONG' ? 'badge--up' : 'badge--down'}`;

    const slDist = Math.abs(entry - sl);
    const tpDist = Math.abs(tp - entry);
    const slPct = (slDist / entry) * 100;
    const tpPct = (tpDist / entry) * 100;
    const riskUsd = (seed * riskPct) / 100;
    const qty = riskUsd / slDist;
    const notional = qty * entry;
    const margin = notional / lev;
    const fees = notional * (feePct / 100) * 2; // 진입 + 청산 테이커
    const rr = tpDist / slDist;
    const tpAligned = dir === 'LONG' ? tp > entry : tp < entry;

    const profitGross = qty * tpDist;
    const lossGross = riskUsd;
    const netProfit = profitGross - fees;
    const netLoss = lossGross + fees;

    const d = priceDecimals(entry);
    const liq = dir === 'LONG'
      ? entry * (1 - 1 / lev + MMR)
      : entry * (1 + 1 / lev - MMR);

    $('#resRR').textContent = tpAligned ? `1 : ${rr.toFixed(2)}` : '—';
    $('#resRR').style.color = tpAligned ? (rr >= 2 ? '#C8FF3E' : rr >= 1 ? '#F1F5F9' : '#FF5A5F') : '#FF5A5F';
    $('#resRiskUsd').textContent = fmtUsd(riskUsd);
    $('#resSlPct').textContent = `${slPct.toFixed(2)}%`;
    $('#resTpPct').textContent = tpAligned ? `${tpPct.toFixed(2)}%` : `−${tpPct.toFixed(2)}%`;
    $('#resQty').textContent = fmtQty(qty);
    $('#resNotional').textContent = fmtUsd(notional);
    $('#resMargin').textContent = fmtUsd(margin);
    $('#resLiq').textContent = fmtPrice(Math.max(liq, 0), d);
    $('#resProfit').textContent = tpAligned ? fmtSignedUsd(profitGross) : fmtSignedUsd(-profitGross);
    $('#resLoss').textContent = fmtSignedUsd(-lossGross);
    $('#resFees').textContent = fmtUsd(fees);
    $('#resRRNet').textContent = tpAligned && netLoss > 0 ? `1 : ${(netProfit / netLoss).toFixed(2)}` : '—';
    $('#resProfit').className = `num ${tpAligned ? 'is-up' : 'is-down'}`;
    $('#resLoss').className = 'num is-down';

    // 경고/주의 (alpaca backtest 스킬: 가정과 가정 위반을 숨기지 않고 드러낸다)
    const warnings = [];
    if (!tpAligned) {
      warnings.push({ level: 'err', msg: `목표가(TP)가 ${dir} 방향과 반대입니다 — ${dir === 'LONG' ? '진입가 위' : '진입가 아래'}로 목표가를 다시 잡으세요.` });
    }
    const liqBad = dir === 'LONG' ? liq >= sl : liq <= sl;
    const slRatio = slDist / entry;
    const maxSafeLev = 1 / (slRatio + MMR);
    if (liqBad) {
      warnings.push({
        level: 'err',
        msg: `추정 청산가(${fmtPrice(liq, d)})가 손절가(${fmtPrice(sl, d)})보다 먼저 청산됩니다 — 레버리지를 ${Math.floor(maxSafeLev * 10) / 10}x 이하로 낮추세요.`,
      });
    }
    if (margin > seed) {
      warnings.push({ level: 'err', msg: `필요 증거금(${fmtUsd(margin)})이 시드(${fmtUsd(seed)})보다 큽니다 — 레버리지나 리스크 비중을 조정하세요.` });
    }
    if (tpAligned && rr < 1) {
      warnings.push({ level: 'warn', msg: '손익비가 1 미만입니다 — 1:2 이상을 권장합니다.' });
    }

    const warnEl = $('#calcWarning');
    if (warnings.length) {
      warnEl.hidden = false;
      warnEl.className = `calc-warning${warnings.every((w) => w.level === 'warn') ? ' is-warn' : ''}`;
      warnEl.innerHTML = warnings.map((w) => `<div>${w.level === 'err' ? '⛔ ' : '⚠️ '}${escapeHtml(w.msg)}</div>`).join('');
    } else {
      warnEl.hidden = true;
      warnEl.innerHTML = '';
    }

    $('#calcHint').textContent = `${dir} · 손절 ${fmtPrice(slDist, d)} 거리(${slPct.toFixed(2)}%) · 목표 ${fmtPrice(tpDist, d)} 거리 · 리스크 ${fmtUsd(riskUsd)}`;
    persistCalc();
  }

  calcForm?.addEventListener('input', runCalc);
  calcForm?.addEventListener('submit', (e) => { e.preventDefault(); runCalc(); });

  $('#calcUsePriceBtn')?.addEventListener('click', () => {
    const m = getActiveMarket?.();
    if (!m || !Number.isFinite(m.price) || m.price <= 0) {
      toast('차트 현재가를 아직 불러오지 못했습니다', 'warn');
      return;
    }
    $('#calcEntry').value = Number(m.price.toFixed(priceDecimals(m.price)));
    runCalc();
    toast(`${m.symbol} 현재가 ${fmtPrice(m.price)} 를 진입가에 넣었습니다`);
  });

  restoreCalc();
  runCalc();

  /* ════════ 2. 간편 매매 복기 일지 ═══════════════════════════════ */
  let journal = storageGet(STORAGE_KEYS.journal, []);
  if (!Array.isArray(journal)) journal = [];

  const saveJournal = () => storageSet(STORAGE_KEYS.journal, journal);

  function renderJournal() {
    const rows = journal.slice().sort((a, b) => b.ts - a.ts);
    const body = $('#journalBody');

    // 요약 통계
    const count = journal.length;
    const wins = journal.filter((j) => j.r > 0).length;
    const totalPnl = journal.reduce((s, j) => s + (Number(j.pnl) || 0), 0);
    const avgR = count ? journal.reduce((s, j) => s + (Number(j.r) || 0), 0) / count : NaN;
    const bestR = count ? Math.max(...journal.map((j) => Number(j.r) || 0)) : NaN;

    $('#jsCount').textContent = String(count);
    $('#jsWinRate').textContent = count ? `${((wins / count) * 100).toFixed(1)}%` : '–';
    const pnlEl = $('#jsPnl');
    pnlEl.textContent = count ? fmtSignedUsd(totalPnl) : '0.00';
    pnlEl.className = `num ${count ? (totalPnl > 0 ? 'is-up' : totalPnl < 0 ? 'is-down' : 'is-flat') : ''}`;
    const avgEl = $('#jsAvgR');
    avgEl.textContent = count ? `${fmtSigned(avgR, 2)}R` : '–';
    avgEl.className = `num ${count ? (avgR > 0 ? 'is-up' : avgR < 0 ? 'is-down' : 'is-flat') : ''}`;
    const bestEl = $('#jsBestR');
    bestEl.textContent = count ? `${fmtSigned(bestR, 2)}R` : '–';
    bestEl.className = `num ${count ? (bestR > 0 ? 'is-up' : bestR < 0 ? 'is-down' : 'is-flat') : ''}`;

    if (!count) {
      body.innerHTML = '<tr><td colspan="7" class="empty-cell">아직 기록이 없습니다 — 첫 매매를 남겨 보세요.</td></tr>';
      return;
    }
    body.innerHTML = rows.map((j) => {
      const rCls = j.r > 0 ? 'is-up' : j.r < 0 ? 'is-down' : 'is-flat';
      const pCls = j.pnl > 0 ? 'is-up' : j.pnl < 0 ? 'is-down' : 'is-flat';
      return `<tr>
        <td class="time-cell">${fmtKstShort(j.ts)}</td>
        <td><b class="num">${escapeHtml(j.ticker)}</b></td>
        <td><span class="badge ${j.side === 'LONG' ? 'badge--up' : 'badge--down'}">${j.side}</span></td>
        <td class="num ${rCls}">${fmtSigned(j.r, 2)}R</td>
        <td class="num ${pCls}">${fmtSignedUsd(j.pnl)}</td>
        <td class="memo-cell" title="${escapeHtml(j.memo || '')}">${escapeHtml(j.memo || '—')}</td>
        <td><button type="button" class="del-btn" data-del="${escapeHtml(j.id)}" aria-label="${escapeHtml(j.ticker)} 기록 삭제">✕</button></td>
      </tr>`;
    }).join('');
  }

  $('#journalForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const tickerEl = $('#jTicker');
    const ticker = tickerEl.value.trim().toUpperCase();
    const r = parseFloat($('#jR').value);
    const pnl = parseFloat($('#jPnl').value);
    if (!ticker) { toast('종목을 입력하세요 (예: BTCUSDT)', 'warn'); tickerEl.focus(); return; }
    if (!Number.isFinite(r) || !Number.isFinite(pnl)) { toast('R 결과와 손익(USDT)을 숫자로 입력하세요', 'warn'); return; }
    journal.push({
      id: uid(),
      ts: Date.now(),
      ticker,
      side: $('#jSide').value === 'SHORT' ? 'SHORT' : 'LONG',
      r,
      pnl,
      memo: $('#jMemo').value.trim().slice(0, 80),
    });
    saveJournal();
    renderJournal();
    $('#journalForm').reset();
    toast(`${ticker} 매매 기록을 추가했습니다`);
  });

  $('#journalBody')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del]');
    if (!btn) return;
    journal = journal.filter((j) => j.id !== btn.dataset.del);
    saveJournal();
    renderJournal();
    toast('기록을 삭제했습니다');
  });

  function csvCell(v) {
    return `"${String(v ?? '').replace(/"/g, '""')}"`;
  }

  $('#journalExportBtn')?.addEventListener('click', () => {
    if (!journal.length) { toast('내보낼 기록이 없습니다', 'warn'); return; }
    const rows = journal.slice().sort((a, b) => a.ts - b.ts);
    const header = ['시각(KST)', '종목', '방향', 'R', '손익(USDT)', '메모'];
    const lines = [header.map(csvCell).join(',')];
    for (const j of rows) {
      lines.push([fmtKstShort(j.ts), j.ticker, j.side, j.r, j.pnl, j.memo || ''].map(csvCell).join(','));
    }
    const csv = `\uFEFF${lines.join('\r\n')}\r\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const p = kstParts(new Date());
    const fname = `crt-journal-${p.y}${String(p.mo).padStart(2, '0')}${String(p.d).padStart(2, '0')}-${String(p.h).padStart(2, '0')}${String(p.mi).padStart(2, '0')}.csv`;
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast(`${rows.length}건을 CSV로 내보냈습니다 (${fname})`);
  });

  let clearArmed = false;
  let clearTimer = null;
  $('#journalClearBtn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (!journal.length) { toast('삭제할 기록이 없습니다', 'warn'); return; }
    if (!clearArmed) {
      clearArmed = true;
      btn.textContent = '한 번 더 누르면 전체 삭제';
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => { clearArmed = false; btn.textContent = '전체 삭제'; }, 3200);
      return;
    }
    clearArmed = false;
    clearTimeout(clearTimer);
    btn.textContent = '전체 삭제';
    journal = [];
    saveJournal();
    renderJournal();
    toast('복기 일지를 모두 삭제했습니다');
  });

  renderJournal();

  return { runCalc, renderJournal };
}
