// CRT 차트랩 터미널 — 거시경제 캘린더 (ForexFactory FF 주간 스냅샷 · KST 변환 · 고중요 카운트다운)
import { fetchCalendarSnapshot, fetchCalendarLive, fetchGlobal, fetchUsdKrw } from './api.js';
import {
  $, $$, escapeHtml, fmtCompactUsd, fmtNum, fmtCountdown, fmtKstShort, kstParts, kstDayKey,
  fmtKstDayLabel, toast, fmtSignedPct, pctClass,
} from './utils.js';

const IMPACT_META = {
  High: { label: 'HIGH', cls: 'impact--high', rank: 3 },
  Medium: { label: 'MED', cls: 'impact--medium', rank: 2 },
  Low: { label: 'LOW', cls: 'impact--low', rank: 1 },
  Holiday: { label: '휴장', cls: 'impact--holiday', rank: 0 },
};

const pad2 = (n) => String(n).padStart(2, '0');

function normalize(events) {
  return events
    .map((e) => ({
      title: String(e.title || '').trim(),
      country: String(e.country || '').trim().toUpperCase(),
      impact: String(e.impact || 'Low'),
      ts: new Date(e.date).getTime(),
      forecast: String(e.forecast ?? '').trim(),
      previous: String(e.previous ?? '').trim(),
      actual: String(e.actual ?? '').trim(),
    }))
    .filter((e) => e.title && Number.isFinite(e.ts))
    .sort((a, b) => a.ts - b.ts);
}

function fmtEta(ms) {
  const diff = ms - Date.now();
  if (diff <= 0) return '지남';
  const m = Math.round(diff / 60000);
  if (m < 60) return `${Math.max(1, m)}분 후`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 ${m % 60}분 후`;
  return `${Math.floor(h / 24)}일 후`;
}

export function initMacro() {
  let events = [];
  let filter = 'all';
  let meta = null;
  let mode = 'snapshot';
  let nextHigh = null;
  let listTimer = null;
  let inited = false;

  function filtered() {
    if (filter === 'high') return events.filter((e) => e.impact === 'High');
    if (filter === 'usd') return events.filter((e) => e.country === 'USD' && e.impact !== 'Holiday');
    return events;
  }

  function findNextHigh() {
    const now = Date.now();
    return events.find((e) => e.impact === 'High' && e.ts > now) || null;
  }

  function renderNext() {
    nextHigh = findNextHigh();
    const cd = $('#nextEventCountdown');
    const title = $('#nextEventTitle');
    const time = $('#nextEventTime');
    if (nextHigh) {
      const left = (nextHigh.ts - Date.now()) / 1000;
      cd.textContent = fmtCountdown(left);
      title.textContent = `${nextHigh.country} · ${nextHigh.title}`;
      const vals = [nextHigh.forecast ? `예상 ${nextHigh.forecast}` : '', nextHigh.previous ? `이전 ${nextHigh.previous}` : ''].filter(Boolean).join(' · ');
      time.textContent = `${fmtKstDayLabel(nextHigh.ts)} ${kstHm(nextHigh.ts)} KST${vals ? ' · ' + vals : ''}`;
    } else {
      cd.textContent = '—';
      title.textContent = '이번 주 남은 고중요 일정이 없습니다';
      const lastHigh = [...events].reverse().find((e) => e.impact === 'High');
      time.textContent = lastHigh
        ? `마지막 고중요: ${fmtKstDayLabel(lastHigh.ts)} ${kstHm(lastHigh.ts)} KST · ${lastHigh.country} ${lastHigh.title} — 다음 주 일정은 주간 피드 갱신 후 자동 반영됩니다`
        : '주간 피드 갱신 후 자동 반영됩니다';
    }

    // 이번 주 고중요 일정 목록
    const hl = $('#highList');
    if (hl) {
      const highs = events.filter((e) => e.impact === 'High');
      const now = Date.now();
      hl.innerHTML = highs.length
        ? highs.map((e) => `<li class="nh-item${e.ts <= now ? ' is-past' : ''}${nextHigh && e.ts === nextHigh.ts ? ' is-next' : ''}">
            <span class="nh-time num">${fmtKstDayLabel(e.ts)} ${kstHm(e.ts)}</span>
            <span class="nh-title"><span class="ccy ccy--${e.country}">${escapeHtml(e.country)}</span>${escapeHtml(e.title)}</span>
          </li>`).join('')
        : '<li class="empty-cell">이번 주 고중요 일정이 없습니다</li>';
    }
  }

  function kstHm(ms) {
    const p = kstParts(new Date(ms));
    return `${pad2(p.h)}:${pad2(p.mi)}`;
  }

  function renderList() {
    const list = $('#macroList');
    const rows = filtered();
    $('#macroCountBadge').textContent = `${rows.length}개`;
    if (!rows.length) {
      list.innerHTML = '<div class="empty-cell">조건에 맞는 일정이 없습니다 — 필터를 바꿔 보세요</div>';
      return;
    }
    const now = Date.now();
    const todayKey = kstDayKey(now);
    const tomorrowKey = kstDayKey(now + 86400_000);
    const nextTs = nextHigh ? nextHigh.ts : null;

    let html = '';
    let currentKey = null;
    for (const e of rows) {
      const key = kstDayKey(e.ts);
      if (key !== currentKey) {
        currentKey = key;
        const dayEvents = rows.filter((r) => kstDayKey(r.ts) === key);
        const rel = key === todayKey ? '오늘' : key === tomorrowKey ? '내일' : '';
        html += `<div class="macro-day-head"><span>${fmtKstDayLabel(e.ts)}${rel ? ` · ${rel}` : ''}</span><span>${dayEvents.length}개</span></div>`;
      }
      const im = IMPACT_META[e.impact] || IMPACT_META.Low;
      const past = e.ts <= now;
      const isNext = nextTs !== null && e.ts === nextTs;
      const vals = [
        e.actual ? `실제 <b>${escapeHtml(e.actual)}</b>` : '',
        e.forecast ? `예상 <b>${escapeHtml(e.forecast)}</b>` : '',
        e.previous ? `이전 <b>${escapeHtml(e.previous)}</b>` : '',
      ].filter(Boolean).join('<span>·</span>');
      html += `<div class="macro-event${past ? ' is-past' : ''}${isNext ? ' is-next' : ''}" data-ts="${e.ts}">
        <span class="me-time num">${kstHm(e.ts)}</span>
        <div class="me-main">
          <div class="me-top">
            <span class="impact ${im.cls}">${im.label}</span>
            <span class="ccy ccy--${e.country}">${escapeHtml(e.country)}</span>
            <span class="me-title">${escapeHtml(e.title)}</span>
          </div>
          ${vals ? `<span class="me-values">${vals}</span>` : ''}
        </div>
        <span class="me-eta num">${fmtEta(e.ts)}</span>
      </div>`;
    }
    list.innerHTML = html;
  }

  function renderSource() {
    const pill = $('#macroSourcePill');
    const note = $('#macroNote');
    if (mode === 'live') {
      pill.textContent = 'FF 라이브 ✓';
      note.innerHTML = 'ForexFactory FF 주간 피드 원본을 직접 불러왔습니다. · KST(Asia/Seoul) 변환 표시 · <button type="button" class="btn btn--ghost btn--sm" id="macroLiveBtn">다시 시도</button>';
      return;
    }
    const fetched = meta?.fetched_at_kst || '시각 미상';
    pill.textContent = `FF 스냅샷 · ${fetched}`;
    note.innerHTML = `ForexFactory 원본 피드(nfs.faireconomy.media)는 <b>CORS 헤더가 없어 브라우저 직접 호출이 차단</b>됩니다 → GitHub Actions가 서버에서 내려받아 저장한 스냅샷을 표시합니다 (<b>${escapeHtml(fetched)}</b> 기준, ${events.length}개). · <button type="button" class="btn btn--ghost btn--sm" id="macroLiveBtn">FF 라이브 직접 시도</button>`;
  }

  function renderAll() {
    renderNext();
    renderList();
    renderSource();
  }

  async function loadSnapshot(showToast = false) {
    try {
      const res = await fetchCalendarSnapshot();
      events = normalize(res.events);
      meta = res.meta;
      mode = 'snapshot';
      renderAll();
      if (showToast) toast('캘린더 스냅샷을 새로 불러왔습니다');
    } catch (e) {
      $('#macroList').innerHTML = '<div class="empty-cell">캘린더 데이터를 불러오지 못했습니다 — 새로고침을 눌러 주세요</div>';
      $('#macroSourcePill').textContent = '캘린더 오류';
    }
  }

  async function loadMacroSnapshot() {
    const [g, fx] = await Promise.allSettled([fetchGlobal(), fetchUsdKrw()]);
    if (g.status === 'fulfilled') {
      $('#msMcap').textContent = fmtCompactUsd(g.value.mcap);
      $('#msVol').textContent = fmtCompactUsd(g.value.vol);
      $('#msDom').textContent = g.value.btcDom != null ? `${g.value.btcDom.toFixed(1)}%` : '–';
    }
    if (fx.status === 'fulfilled' && fx.value) $('#msFx').textContent = fmtNum(fx.value, 2);
  }

  function startCountdown() {
    setInterval(() => {
      if (document.hidden || !events.length) return;
      const cd = $('#nextEventCountdown');
      if (nextHigh && nextHigh.ts > Date.now()) {
        cd.textContent = fmtCountdown((nextHigh.ts - Date.now()) / 1000);
      } else if (nextHigh && nextHigh.ts <= Date.now()) {
        renderAll(); // 카운트다운이 0이 되면 다음 일정으로 교체
      }
    }, 1000);
    if (!listTimer) {
      listTimer = setInterval(() => { if (!document.hidden && events.length) { renderNext(); renderList(); } }, 60_000);
    }
  }

  /* ── 이벤트 ────────────────────────────────────────────────────── */
  $('#macroFilter')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn) return;
    filter = btn.dataset.filter;
    $$('#macroFilter button').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderList();
  });

  $('#macroRefreshBtn')?.addEventListener('click', async () => {
    const btn = $('#macroRefreshBtn');
    btn.disabled = true;
    btn.textContent = '갱신 중…';
    await Promise.all([loadSnapshot(false), loadMacroSnapshot()]);
    btn.disabled = false;
    btn.textContent = '새로고침';
    toast('캘린더를 다시 불러왔습니다');
  });

  // FF 라이브 직접 시도 (사용자 클릭 시에만 — CORS 차단이면 안내만)
  $('#macroNote')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('#macroLiveBtn');
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = '시도 중…';
    try {
      const res = await fetchCalendarLive();
      events = normalize(res.events);
      meta = null;
      mode = 'live';
      renderAll();
      toast('ForexFactory 라이브 피드를 불러왔습니다', 'ok');
    } catch (err) {
      mode = 'snapshot';
      renderSource();
      toast('브라우저 CORS로 FF 원본 피드가 차단되었습니다 — 자동 갱신 스냅샷을 유지합니다', 'warn', 4200);
    }
  });

  async function start() {
    if (inited) return;
    inited = true;
    await Promise.all([loadSnapshot(false), loadMacroSnapshot()]);
    startCountdown();
  }

  return { start, reload: () => Promise.all([loadSnapshot(false), loadMacroSnapshot()]) };
}
