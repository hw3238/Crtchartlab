// CRT 차트랩 터미널 — 지표 · CRT(Candle Range Theory) 구조 탐지
// BTC-OBSERVER(Matros777) analysis.js 의 EMA 시드/재귀 구현을 참고하고,
// CRT 3캔들(C1 기준봉 → C2 스윕 → C3 확장) 판독 규칙을 이 프로젝트용으로 추가했다.

/** 지수이동평균 — 첫 period 개는 SMA로 시드, 이후 k = 2/(period+1) */
export function ema(values, period) {
  const out = new Array(values.length).fill(null);
  if (!(period > 0) || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  out[period - 1] = sum / period;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) out[i] = values[i] * k + out[i - 1] * (1 - k);
  return out;
}

/** 단순이동평균 */
export function sma(values, period) {
  const out = new Array(values.length).fill(null);
  if (!(period > 0) || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/**
 * C1(기준봉) · C2(스윕) 쌍 판정.
 * - 저점 스윕(bullish → 롱 편향): C2 저가 < C1 저가  AND  C2 종가가 C1 범위 안(C1.low < close ≤ C1.high)
 * - 고점 스윕(bearish → 숏 편향): C2 고가 > C1 고가  AND  C2 종가가 C1 범위 안(C1.low ≤ close < C1.high)
 * 종가가 범위 밖으로 나가면 스윕이 아니라 돌파(확장)이므로 신호가 아니다.
 */
export function evaluateSweep(c1, c2) {
  if (!c1 || !c2) return null;
  const range = c1.high - c1.low;
  if (!(range > 0)) return null;

  if (c2.low < c1.low && c2.close > c1.low && c2.close <= c1.high) {
    const sweepBy = c1.low - c2.low;
    return {
      dir: 'bullish',
      bias: 'long',
      c1, c2,
      range,
      rangePct: (range / c1.low) * 100,
      sweptLevel: c1.low,
      oppositeLevel: c1.high,
      sweepBy,
      sweepPct: (sweepBy / c1.low) * 100,
      closePos: (c2.close - c1.low) / range,        // 0 = C1 저점, 1 = C1 고점
      rejection: Math.min(c2.open, c2.close) > c2.low, // 꼬리에서 되돌려 종가가 위로 올라옴
    };
  }

  if (c2.high > c1.high && c2.close < c1.high && c2.close >= c1.low) {
    const sweepBy = c2.high - c1.high;
    return {
      dir: 'bearish',
      bias: 'short',
      c1, c2,
      range,
      rangePct: (range / c1.high) * 100,
      sweptLevel: c1.high,
      oppositeLevel: c1.low,
      sweepBy,
      sweepPct: (sweepBy / c1.high) * 100,
      closePos: (c1.high - c2.close) / range,       // 0 = C1 고점, 1 = C1 저점
      rejection: Math.max(c2.open, c2.close) < c2.high,
    };
  }

  return null;
}

/**
 * 캔들 배열(마지막 봉은 진행 중)에서 CRT 구조를 판독한다.
 * 반환: { kind: 'forming' | 'confirmed' | 'none', sweep, candidate, liveTime, lastClosedTime }
 */
export function detectCrt(candles, { lookback = 48 } = {}) {
  if (!Array.isArray(candles) || candles.length < 3) return null;
  const n = candles.length;
  const live = candles[n - 1];
  const closed = candles.slice(0, n - 1);
  const lastClosed = closed[closed.length - 1];

  // 1) 진행 중인 봉이 직전 마감봉(C1)을 스윕하고 있는지
  const forming = evaluateSweep(lastClosed, live);
  if (forming) {
    forming.c1Index = closed.length - 1;
    forming.c2Index = n - 1;
    forming.c3 = null;
    forming.after = [];
    forming.barsSince = 0;
    forming.expanded = false;
    forming.invalidated = false;
  }

  // 2) 마감된 봉 중 가장 최근의 확정 스윕
  let found = null;
  const start = Math.max(1, closed.length - lookback);
  for (let j = closed.length - 1; j >= start; j--) {
    const ev = evaluateSweep(closed[j - 1], closed[j]);
    if (ev) {
      const after = closed.slice(j + 1);
      const c3 = after[0] || null;
      found = { ...ev, c1Index: j - 1, c2Index: j, c3, after, barsSince: closed.length - 1 - j };
      break;
    }
  }
  if (found) {
    found.expanded = found.after.some((c) =>
      found.dir === 'bullish' ? c.close > found.c1.high : c.close < found.c1.low);
    found.invalidated = found.after.some((c) =>
      found.dir === 'bullish' ? c.close < found.c1.low : c.close > found.c1.high);
  }

  if (forming) {
    return { kind: 'forming', sweep: forming, confirmed: found, candidate: null, liveTime: live.time, lastClosedTime: lastClosed.time };
  }
  if (found) {
    return { kind: 'confirmed', sweep: found, confirmed: found, candidate: null, liveTime: live.time, lastClosedTime: lastClosed.time };
  }
  return {
    kind: 'none',
    sweep: null,
    confirmed: null,
    candidate: { time: lastClosed.time, high: lastClosed.high, low: lastClosed.low },
    liveTime: live.time,
    lastClosedTime: lastClosed.time,
  };
}
