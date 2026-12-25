// CRT 차트랩 터미널 — 세션/시간: 세계 시계, UTC 4H 마감, 뉴욕 킬존·런던 세션(DST 자동), 봇 알림표, 6단계 체크리스트
import {
  $, $$, hms, kstParts, nyParts, utcParts, fmtCountdown, storageGet, storageSet, STORAGE_KEYS, toast,
} from './utils.js';

const pad2 = (n) => String(n).padStart(2, '0');
const fmtMin = (m) => `${pad2(Math.floor(m / 60) % 24)}:${pad2(Math.floor(m % 60))}`;

const ZONES = [
  { key: 'ny', startMin: 8 * 60 + 15, endMin: 10 * 60 + 30, label: '뉴욕 킬존', cdEl: 'nyKzCountdown', stateEl: 'nyKzState', noteEl: 'nyKzNote', barEl: 'nyKzProgress', kstEl: 'nyKzRangeKst' },
  { key: 'ldn', startMin: 2 * 60, endMin: 5 * 60, label: '런던 세션', cdEl: 'ldnCountdown', stateEl: 'ldnState', noteEl: 'ldnNote', barEl: 'ldnProgress', kstEl: 'ldnRangeKst' },
];

function zoneCalc(nySec, startMin, endMin) {
  const startSec = startMin * 60;
  const endSec = endMin * 60;
  if (nySec >= startSec && nySec < endSec) {
    return { active: true, leftSec: endSec - nySec, progress: ((nySec - startSec) / (endSec - startSec)) * 100 };
  }
  let diff = startSec - nySec;
  if (diff <= 0) diff += 86400;
  return { active: false, leftSec: diff, progress: 0 };
}

export function initSession() {
  /* ── 세계 시계 ─────────────────────────────────────────────────── */
  function tickClocks(now) {
    $('#clockKst').textContent = hms(kstParts(now));
    $('#clockUtc').textContent = hms(utcParts(now));
    $('#clockNy').textContent = hms(nyParts(now));
  }

  /* ── UTC 4H 캔들 마감 ──────────────────────────────────────────── */
  function tick4h(now) {
    const ms = now.getTime();
    const blockMs = 4 * 3600 * 1000;
    const startMs = Math.floor(ms / blockMs) * blockMs;
    const endMs = startMs + blockMs;
    const left = (endMs - ms) / 1000;
    const progress = ((ms - startMs) / blockMs) * 100;

    const cd = $('#close4hCountdown');
    if (cd) cd.textContent = fmtCountdown(left);
    const bar = $('#close4hProgress');
    if (bar) bar.style.width = `${progress}%`;

    const kstEnd = kstParts(new Date(endMs));
    const utcEnd = utcParts(new Date(endMs));
    const kstStart = kstParts(new Date(startMs));
    $('#close4hNextKst').textContent = `${pad2(kstEnd.mo)}-${pad2(kstEnd.d)} ${pad2(kstEnd.h)}:${pad2(kstEnd.mi)}`;
    $('#close4hNextUtc').textContent = `${pad2(utcEnd.mo)}-${pad2(utcEnd.d)} ${pad2(utcEnd.h)}:${pad2(utcEnd.mi)} UTC`;
    $('#close4hWindow').textContent = `${pad2(kstStart.h)}:${pad2(kstStart.mi)} → ${pad2(kstEnd.h)}:${pad2(kstEnd.mi)} KST`;

    const pill = $('#chartClosePill');
    if (pill) pill.textContent = `4H 마감 ${fmtCountdown(left)}`;
  }

  /* ── 뉴욕 킬존 · 런던 세션 (America/New_York 기준 → DST 자동) ───── */
  function tickZones(now) {
    const ny = nyParts(now);
    const nySec = ny.h * 3600 + ny.mi * 60 + ny.s;
    // NY 벽시계를 UTC로 간주한 값 − 실제 UTC 시각 = NY 오프셋(분). EST −300 / EDT −240 (서머타임 자동)
    const nyAsUtc = Date.UTC(ny.y, ny.mo - 1, ny.d, ny.h, ny.mi, ny.s);
    const nyOffsetMin = Math.round((nyAsUtc - now.getTime()) / 60000);
    const toKstMin = (m) => ((((m - nyOffsetMin + 540) % 1440) + 1440) % 1440);

    const pill = $('#sessionTzPill');
    if (pill) {
      const offH = Math.abs(nyOffsetMin) / 60;
      pill.textContent = `NY UTC${nyOffsetMin < 0 ? '−' : '+'}${offH % 1 === 0 ? offH.toFixed(0) : offH.toFixed(1)}h · KST UTC+9h`;
    }

    for (const z of ZONES) {
      const st = zoneCalc(nySec, z.startMin, z.endMin);
      const cd = document.getElementById(z.cdEl);
      const badge = document.getElementById(z.stateEl);
      const note = document.getElementById(z.noteEl);
      const bar = document.getElementById(z.barEl);
      const kstEl = document.getElementById(z.kstEl);
      if (cd) cd.textContent = fmtCountdown(st.leftSec);
      if (bar) bar.style.width = `${st.progress}%`;
      if (badge) {
        badge.textContent = st.active ? '진행 중' : '대기';
        badge.className = `badge ${st.active ? 'badge--lime' : ''}`;
      }
      if (note) note.textContent = st.active ? `${z.label} 진행 중 · 종료까지` : `다음 시작까지`;
      if (kstEl) kstEl.textContent = `${fmtMin(toKstMin(z.startMin))} – ${fmtMin(toKstMin(z.endMin))} KST`;
    }
  }

  /* ── @crt_chart_lab_bot 알림 시간표 ────────────────────────────── */
  function tickSchedule(now) {
    const items = $$('#botSchedule li');
    if (!items.length) return;
    const kp = kstParts(now);
    const nowMin = kp.h * 60 + kp.mi + kp.s / 60;
    let bestIdx = 0;
    let bestDiff = Infinity;
    items.forEach((li, i) => {
      const [hh, mm] = li.dataset.hm.split(':').map(Number);
      let diff = hh * 60 + mm - nowMin;
      if (diff <= 0) diff += 1440;
      if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
    });
    items.forEach((li, i) => {
      const badge = li.querySelector('.badge');
      if (!badge) return;
      if (!badge.dataset.orig) {
        badge.dataset.orig = badge.textContent;
        badge.dataset.origClass = badge.className;
      }
      if (i === bestIdx) {
        li.classList.add('is-next');
        badge.textContent = '다음';
        badge.className = 'badge badge--lime';
      } else {
        li.classList.remove('is-next');
        badge.textContent = badge.dataset.orig;
        badge.className = badge.dataset.origClass;
      }
    });
  }

  /* ── 6단계 체크리스트 (localStorage) ───────────────────────────── */
  function initChecklist() {
    const inputs = $$('#checklist input[type="checkbox"]');
    const saved = storageGet(STORAGE_KEYS.checklist, {}) || {};
    inputs.forEach((inp) => { inp.checked = !!saved[inp.dataset.check]; });

    const update = () => {
      const checked = inputs.filter((i) => i.checked).length;
      $('#checkProgressText').textContent = `${checked} / ${inputs.length}`;
      $('#checkProgressBar').style.width = `${(checked / inputs.length) * 100}%`;
    };

    inputs.forEach((inp) => inp.addEventListener('change', () => {
      const state = {};
      inputs.forEach((i) => { state[i.dataset.check] = i.checked; });
      storageSet(STORAGE_KEYS.checklist, state);
      update();
      if (inputs.every((i) => i.checked)) toast('6단계 체크 완료 — 원칙대로만 진입합니다', 'ok');
    }));

    $('#checkResetBtn')?.addEventListener('click', () => {
      inputs.forEach((i) => { i.checked = false; });
      storageSet(STORAGE_KEYS.checklist, {});
      update();
      toast('체크리스트를 초기화했습니다');
    });

    update();
  }

  function tick() {
    const now = new Date();
    tickClocks(now);
    tick4h(now);
    tickZones(now);
    tickSchedule(now);
  }

  function start() {
    initChecklist();
    tick();
    setInterval(tick, 1000);
  }

  return { start };
}
