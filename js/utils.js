// CRT 차트랩 터미널 — 공용 유틸 (포맷 · 시간 · 저장소 · 토스트)
import { STORAGE_KEYS } from './config.js';
export { STORAGE_KEYS };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

// 스킬(nice/mono) 규칙: 숫자는 tabular monospace, 가격 자릿수는 통화 규모에 맞게 고정
export function priceDecimals(p) {
  const v = Math.abs(Number(p));
  if (!Number.isFinite(v) || v === 0) return 2;
  if (v >= 100) return 2;
  if (v >= 10) return 3;
  if (v >= 1) return 4;
  if (v >= 0.1) return 4;
  if (v >= 0.01) return 5;
  if (v >= 0.001) return 6;
  return 7;
}

export function fmtPrice(p, decimals) {
  const n = Number(p);
  if (!Number.isFinite(n)) return '–';
  const d = decimals ?? priceDecimals(n);
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
}

export function fmtNum(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function fmtUsd(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(abs);
  return `${sign}$${s}`;
}

export function fmtSignedUsd(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(n));
  return `${sign}$${s}`;
}

export function fmtKrw(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  return `₩${new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 }).format(n)}`;
}

export function fmtCompactUsd(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function fmtSignedPct(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${Math.abs(n).toFixed(digits)}%`;
}

export function fmtSigned(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${Math.abs(n).toFixed(digits)}`;
}

export function fmtQty(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '–';
  const abs = Math.abs(n);
  let d = 4;
  if (abs >= 1000) d = 2;
  else if (abs >= 1) d = 4;
  else if (abs >= 0.0001) d = 6;
  else d = 8;
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(n);
}

export function pctClass(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return 'is-flat';
  return n > 0 ? 'is-up' : 'is-down';
}

// ── 시간 ────────────────────────────────────────────────────────────
export function partsInTz(tz, date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    weekday: 'short',
  });
  const out = {};
  for (const p of fmt.formatToParts(date)) out[p.type] = p.value;
  return {
    y: Number(out.year), mo: Number(out.month), d: Number(out.day),
    h: Number(out.hour) % 24, mi: Number(out.minute), s: Number(out.second),
    weekday: out.weekday,
  };
}

export const KST = 'Asia/Seoul';
export const NY_TZ = 'America/New_York';
export const UTC = 'UTC';

export const kstParts = (date = new Date()) => partsInTz(KST, date);
export const nyParts = (date = new Date()) => partsInTz(NY_TZ, date);
export const utcParts = (date = new Date()) => partsInTz(UTC, date);

const pad2 = (n) => String(n).padStart(2, '0');

export function hms({ h, mi, s }) {
  return `${pad2(h)}:${pad2(mi)}:${pad2(s)}`;
}

// ms epoch → KST 'MM-DD HH:mm'
export function fmtKstShort(ms) {
  const p = kstParts(new Date(ms));
  return `${pad2(p.mo)}-${pad2(p.d)} ${pad2(p.h)}:${pad2(p.mi)}`;
}

// ms epoch → KST 'YYYY-MM-DD HH:mm'
export function fmtKstDateTime(ms) {
  const p = kstParts(new Date(ms));
  return `${p.y}-${pad2(p.mo)}-${pad2(p.d)} ${pad2(p.h)}:${pad2(p.mi)}`;
}

// ms epoch → KST 'MM.DD (요일)'
const WD_KO = { Mon: '월', Tue: '화', Wed: '수', Thu: '목', Fri: '금', Sat: '토', Sun: '일' };
export function fmtKstDayLabel(ms) {
  const p = kstParts(new Date(ms));
  const wd = { Mon: '월', Tue: '화', Wed: '수', Thu: '목', Fri: '금', Sat: '토', Sun: '일' }[p.weekday] || '';
  return `${pad2(p.mo)}.${pad2(p.d)} (${wd})`;
}
export function kstDayKey(ms) {
  const p = kstParts(new Date(ms));
  return `${p.y}-${pad2(p.mo)}-${pad2(p.d)}`;
}
export function weekdayKo(short) { return WD_KO[short] || ''; }

// 초 → 'HH:MM:SS' (24h 이상이면 'N일 HH:MM:SS')
export function fmtCountdown(totalSec) {
  if (!Number.isFinite(totalSec)) return '--:--:--';
  let s = Math.max(0, Math.floor(totalSec));
  const days = Math.floor(s / 86400);
  s -= days * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const base = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  return days > 0 ? `${days}일 ${base}` : base;
}

export function ticksFrom(ms) { return Math.round(ms / 1000); }

// ── 저장소 ──────────────────────────────────────────────────────────
export function storageGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
export function storageSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export function storageRemove(key) {
  try { localStorage.removeItem(key); } catch { /* noop */ }
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, ms = 150) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => reject(new Error('script load failed'));
    document.head.appendChild(s);
  });
}

// ── 토스트 ──────────────────────────────────────────────────────────
export function toast(message, type = 'ok', ms = 3200) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.setAttribute('role', type === 'err' ? 'alert' : 'status');
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .2s'; }, Math.max(600, ms - 220));
  setTimeout(() => el.remove(), ms);
}
