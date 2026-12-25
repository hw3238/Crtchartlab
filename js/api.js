// CRT 차트랩 터미널 — 공개 API 클라이언트 (API 키 불필요)
// 적용 스킬(alpaca-skills):
//  - rate-limits-resilience: 짧은 타임아웃 + 지수 백오프 + 지터, 4xx는 재시도하지 않음
//  - market-data: 마지막 정상 응답(last-good)을 캐시해 피드 장애 시에도 화면 유지
//  - money-precision: 시세는 표시용 부동소수, 계산기 금액은 표시 경계에서 한 번만 반올림
import { sleep, storageGet, storageSet, STORAGE_KEYS } from './utils.js';
import { TRADFI_BLOCKLIST, FUNDING_MIN_VOLUME_USD } from './config.js';

const BG = 'https://api.bitget.com/api/v2/mix/market';
const BINANCE = 'https://api.binance.com/api/v3';
const TF_BG = { '15m': '15m', '1H': '1H', '4H': '4H', '1D': '1D' };
const TF_BN = { '15m': '15m', '1H': '1h', '4H': '4h', '1D': '1d' };

/* ── 범용 fetch: 타임아웃 + 지수 백오프 + 지터 ───────────────────────── */
export async function fetchJson(url, { timeout = 9000, retries = 1 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        err.retryable = res.status === 429 || res.status >= 500;
        throw err;
      }
      return await res.json();
    } catch (e) {
      lastErr = e;
      const retryable = e.retryable === true || e.name === 'TypeError' || e.name === 'AbortError';
      if (!retryable || attempt >= retries) break;
      await sleep(350 * 2 ** attempt + Math.random() * 200);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

/* ── 캔들 ────────────────────────────────────────────────────────────── */
function parseBitgetCandles(rows) {
  return rows
    .map((r) => ({
      time: Math.floor(Number(r[0]) / 1000),
      open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]),
      volume: Number(r[5]), quoteVolume: Number(r[6]),
    }))
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close) && c.high >= c.low && c.close > 0)
    .sort((a, b) => a.time - b.time);
}
function parseBinanceKlines(rows) {
  return rows
    .map((r) => ({
      time: Math.floor(Number(r[0]) / 1000),
      open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4]),
      volume: Number(r[5]), quoteVolume: Number(r[7]),
    }))
    .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close) && c.high >= c.low && c.close > 0)
    .sort((a, b) => a.time - b.time);
}

/** Bitget → Binance → localStorage 마지막 정상 캐시 순서로 캔들을 구한다. */
export async function fetchCandles(symbol, tf, limit = 300) {
  const cacheKey = `candles.${symbol}.${tf}`;
  try {
    const j = await fetchJson(`${BG}/candles?symbol=${symbol}&granularity=${TF_BG[tf]}&productType=usdt-futures&limit=${limit}`, { timeout: 9000, retries: 1 });
    if (j?.code === '00000' && Array.isArray(j.data) && j.data.length > 2) {
      const candles = parseBitgetCandles(j.data);
      if (candles.length > 2) {
        storageSet(STORAGE_KEYS.lastGood(cacheKey), { source: 'Bitget', candles, savedAt: Date.now() });
        return { source: 'Bitget', candles, stale: false };
      }
    }
    throw new Error('Bitget candles empty');
  } catch (e1) {
    try {
      const j = await fetchJson(`${BINANCE}/klines?symbol=${symbol}&interval=${TF_BN[tf]}&limit=${limit}`, { timeout: 8000, retries: 1 });
      if (Array.isArray(j) && j.length > 2) {
        const candles = parseBinanceKlines(j);
        storageSet(STORAGE_KEYS.lastGood(cacheKey), { source: 'Binance', candles, savedAt: Date.now() });
        return { source: 'Binance', candles, stale: false };
      }
      throw new Error('Binance klines empty');
    } catch (e2) {
      const cached = storageGet(STORAGE_KEYS.lastGood(cacheKey));
      if (cached?.candles?.length > 2) {
        return { source: cached.source || '캐시', candles: cached.candles, stale: true, savedAt: cached.savedAt };
      }
      throw new Error('시세 데이터를 불러오지 못했습니다');
    }
  }
}

/** 진행 중인 봉 + 직전 봉 2개만 가볍게 가져와 실시간 갱신에 사용 (캐시 없음) */
export async function fetchLiveCandles(symbol, tf) {
  try {
    const j = await fetchJson(`${BG}/candles?symbol=${symbol}&granularity=${TF_BG[tf]}&productType=usdt-futures&limit=2`, { timeout: 5000, retries: 0 });
    if (j?.code === '00000' && Array.isArray(j.data) && j.data.length) return parseBitgetCandles(j.data);
    throw new Error('Bitget live empty');
  } catch (e) {
    const j = await fetchJson(`${BINANCE}/klines?symbol=${symbol}&interval=${TF_BN[tf]}&limit=2`, { timeout: 5000, retries: 0 });
    if (Array.isArray(j) && j.length) return parseBinanceKlines(j);
    throw new Error('live candles unavailable');
  }
}

/* ── 티커 ────────────────────────────────────────────────────────────── */
function reduceTicker(t) {
  const price = Number(t.lastPr);
  const holding = Number(t.holdingAmount) || 0;
  return {
    symbol: t.symbol,
    price,
    high24h: Number(t.high24h),
    low24h: Number(t.low24h),
    open24h: Number(t.open24h),
    change24hPct: Number(t.change24h) * 100,
    volume24h: Number(t.usdtVolume) || 0,
    fundingPct: Number.isFinite(Number(t.fundingRate)) ? Number(t.fundingRate) * 100 : NaN,
    holdingAmount: holding,
    openInterestUsd: holding * price,
    markPrice: Number(t.markPrice) || price,
    indexPrice: Number(t.indexPrice) || null,
  };
}

let tickersCache = { at: 0, map: null };

/** Bitget USDT-M 전체 티커 (25초 메모리 캐시 + last-good 폴백) */
export async function fetchAllTickers(force = false) {
  const TTL = 25_000;
  if (!force && tickersCache.map && Date.now() - tickersCache.at < TTL) return { map: tickersCache.map, stale: false };
  try {
    const j = await fetchJson(`${BG}/tickers?productType=usdt-futures`, { timeout: 10000, retries: 1 });
    if (j?.code === '00000' && Array.isArray(j.data) && j.data.length) {
      const map = new Map();
      for (const t of j.data) map.set(t.symbol, reduceTicker(t));
      tickersCache = { at: Date.now(), map };
      storageSet(STORAGE_KEYS.lastGood('tickers'), { savedAt: Date.now(), list: Array.from(map.values()) });
      return { map, stale: false };
    }
    throw new Error('tickers empty');
  } catch (e) {
    if (tickersCache.map) return { map: tickersCache.map, stale: true };
    const cached = storageGet(STORAGE_KEYS.lastGood('tickers'));
    if (cached?.list?.length) {
      const map = new Map(cached.list.map((t) => [t.symbol, t]));
      tickersCache = { at: 0, map };
      return { map, stale: true };
    }
    throw e;
  }
}

/** 단일 심볼 티커 (24h 통계·펀딩비·OI) */
export async function fetchTicker(symbol) {
  const j = await fetchJson(`${BG}/ticker?symbol=${symbol}&productType=usdt-futures`, { timeout: 6000, retries: 0 });
  if (j?.code === '00000' && Array.isArray(j.data) && j.data[0]) return reduceTicker(j.data[0]);
  throw new Error('ticker empty');
}

/* ── 글로벌 시총·도미넌스 ────────────────────────────────────────────
 * 1차 CoinLore /api/global (BTC·ETH 도미넌스 모두 제공, CORS *, 안정적)
 * 폴백 CoinGecko /api/v3/global → CoinPaprika /v1/global → last-good 캐시
 * (개발 중 공유 IP에서 CoinGecko가 간헐적으로 429를 반환해 안정적인 CoinLore를 1차로 두었다.
 *  CoinGecko는 폴백 체인에 그대로 포함되며 응답 필드도 동일하게 매핑된다.) */
let globalCache = { at: 0, data: null };
export async function fetchGlobal(force = false) {
  if (!force && globalCache.data && Date.now() - globalCache.at < 60_000) return { ...globalCache.data, stale: false };
  const lastGood = storageGet(STORAGE_KEYS.lastGood('global'));
  if (!force && lastGood?.updatedAt && Date.now() - lastGood.updatedAt < 90_000) {
    return { ...lastGood, stale: false };
  }

  // 1) CoinLore
  try {
    const j = await fetchJson('https://api.coinlore.net/api/global/', { timeout: 8000, retries: 0 });
    const d = Array.isArray(j) ? j[0] : null;
    if (d?.total_mcap) {
      const data = {
        mcap: Number(d.total_mcap),
        vol: Number(d.total_volume),
        btcDom: parseFloat(d.btc_d),
        ethDom: parseFloat(d.eth_d),
        chg24: parseFloat(d.mcap_change),
        coins: Number(d.coins_count) || null,
        source: 'CoinLore',
        updatedAt: Date.now(),
      };
      globalCache = { at: Date.now(), data };
      storageSet(STORAGE_KEYS.lastGood('global'), data);
      return { ...data, stale: false };
    }
    throw new Error('coinlore empty');
  } catch (e1) {
    // 2) CoinGecko
    try {
      const j = await fetchJson('https://api.coingecko.com/api/v3/global', { timeout: 8000, retries: 0 });
      const d = j?.data;
      if (d?.total_market_cap?.usd) {
        const data = {
          mcap: d.total_market_cap.usd,
          vol: d.total_volume.usd,
          btcDom: d.market_cap_percentage?.btc ?? null,
          ethDom: d.market_cap_percentage?.eth ?? null,
          chg24: d.market_cap_change_percentage_24h_usd ?? null,
          coins: d.active_cryptocurrencies ?? null,
          source: 'CoinGecko',
          updatedAt: Date.now(),
        };
        globalCache = { at: Date.now(), data };
        storageSet(STORAGE_KEYS.lastGood('global'), data);
        return { ...data, stale: false };
      }
      throw new Error('coingecko empty');
    } catch (e2) {
      // 3) CoinPaprika
      try {
        const j = await fetchJson('https://api.coinpaprika.com/v1/global', { timeout: 8000, retries: 0 });
        if (j?.market_cap_usd) {
          const data = {
            mcap: j.market_cap_usd,
            vol: j.volume_24h_usd,
            btcDom: j.bitcoin_dominance_percentage ?? null,
            ethDom: null,
            chg24: j.market_cap_change_24h ?? null,
            coins: j.cryptocurrencies_number ?? null,
            source: 'CoinPaprika',
            updatedAt: Date.now(),
          };
          globalCache = { at: Date.now(), data };
          storageSet(STORAGE_KEYS.lastGood('global'), data);
          return { ...data, stale: false };
        }
        throw e1;
      } catch (e3) {
        if (lastGood) return { ...lastGood, stale: true };
        throw e1;
      }
    }
  }
}

/* ── 공포·탐욕 지수 ──────────────────────────────────────────────────── */
export async function fetchFearGreed() {
  try {
    const j = await fetchJson('https://api.alternative.me/fng/?limit=7', { timeout: 8000, retries: 1 });
    const arr = (j?.data || []).map((d) => ({ value: Number(d.value), label: d.value_classification, ts: Number(d.timestamp) * 1000 }));
    if (arr.length) {
      const data = { value: arr[0].value, label: arr[0].label, ts: arr[0].ts, history: arr.slice().reverse(), updatedAt: Date.now() };
      storageSet(STORAGE_KEYS.lastGood('fng'), data);
      return { ...data, stale: false };
    }
    throw new Error('fng empty');
  } catch (e) {
    const cached = storageGet(STORAGE_KEYS.lastGood('fng'));
    if (cached) return { ...cached, stale: true };
    throw e;
  }
}

/* ── 김치프리미엄: 빗썸 원화가 vs (Bitget 글로벌 USD × USD/KRW) ───────── */
export async function fetchKimchi() {
  try {
    const [bithumbJ, fxJ, btcTicker] = await Promise.all([
      fetchJson('https://api.bithumb.com/public/ticker/BTC_KRW', { timeout: 7000, retries: 1 }),
      fetchJson('https://open.er-api.com/v6/latest/USD', { timeout: 7000, retries: 1 }),
      fetchTicker('BTCUSDT').catch(() => null),
    ]);
    const bithumb = Number(bithumbJ?.data?.closing_price);
    const fx = Number(fxJ?.rates?.KRW);
    let usd = btcTicker?.price;
    if (!usd) {
      const all = await fetchAllTickers().catch(() => null);
      usd = all?.map.get('BTCUSDT')?.price;
    }
    if (!(bithumb > 0 && fx > 0 && usd > 0)) throw new Error('kimchi inputs invalid');
    const converted = usd * fx;
    const data = {
      bithumb, fx, usd, converted,
      premiumPct: (bithumb / converted - 1) * 100,
      updatedAt: Date.now(),
    };
    storageSet(STORAGE_KEYS.lastGood('kimchi'), data);
    return { ...data, stale: false };
  } catch (e) {
    const cached = storageGet(STORAGE_KEYS.lastGood('kimchi'));
    if (cached) return { ...cached, stale: true };
    throw e;
  }
}

let fxCache = { at: 0, value: null };
export async function fetchUsdKrw() {
  if (fxCache.value && Date.now() - fxCache.at < 300_000) return fxCache.value;
  try {
    const j = await fetchJson('https://open.er-api.com/v6/latest/USD', { timeout: 7000, retries: 1 });
    const v = Number(j?.rates?.KRW);
    if (v > 0) {
      fxCache = { at: Date.now(), value: v };
      storageSet(STORAGE_KEYS.lastGood('fx'), { value: v, at: Date.now() });
      return v;
    }
  } catch { /* fall through */ }
  const cached = storageGet(STORAGE_KEYS.lastGood('fx'));
  return fxCache.value ?? cached?.value ?? null;
}

/* ── 펀딩비 과열 레이더 (코인 무기한 선물만) ─────────────────────────── */
let cryptoBasesPromise = null;
export function loadCryptoBases() {
  if (!cryptoBasesPromise) {
    cryptoBasesPromise = fetch('./data/crypto_bases.json')
      .then((r) => r.json())
      .then((arr) => new Set(arr))
      .catch(() => new Set());
  }
  return cryptoBasesPromise;
}

export async function fetchFundingRadar() {
  const [{ map, stale }, bases] = await Promise.all([fetchAllTickers(), loadCryptoBases()]);
  const rows = [];
  for (const t of map.values()) {
    const s = t.symbol;
    if (!s.endsWith('USDT')) continue;
    const base = s.slice(0, -4);
    if (TRADFI_BLOCKLIST.has(base)) continue;      // 주식·ETF·원자재·상장 전·스테이블 제외
    if (base.endsWith('HKD')) continue;
    if (bases.size && !bases.has(base)) continue;  // CoinGecko 코인 심볼 목록에 없으면 제외
    if (!(t.volume24h >= FUNDING_MIN_VOLUME_USD)) continue;
    if (!Number.isFinite(t.fundingPct)) continue;
    rows.push({ symbol: s, base, price: t.price, fundingPct: t.fundingPct, change24hPct: t.change24hPct, volume24h: t.volume24h });
  }
  const longs = rows.slice().sort((a, b) => b.fundingPct - a.fundingPct).slice(0, 6);
  const shorts = rows.slice().sort((a, b) => a.fundingPct - b.fundingPct).slice(0, 6);
  return { longs, shorts, universe: rows.length, stale };
}

/* ── 거시 캘린더: ForexFactory 주간 스냅샷(동일 출처) + 라이브 시도 ──── */
// ForexFactory 원본 피드(nfs.faireconomy.media)는 Access-Control-Allow-Origin 헤더가 없어
// 브라우저에서 직접 fetch하면 CORS로 차단된다. 그래서 GitHub Actions(refresh-data.yml)가
// 서버 측에서 내려받아 저장한 data/ff_calendar_thisweek.json 을 기본으로 읽는다.
export async function fetchCalendarSnapshot() {
  const bust = `?t=${Date.now()}`;
  const [events, meta] = await Promise.all([
    fetchJson(`./data/ff_calendar_thisweek.json${bust}`, { timeout: 8000, retries: 0 }),
    fetchJson(`./data/ff_calendar_meta.json${bust}`, { timeout: 8000, retries: 0 }).catch(() => null),
  ]);
  if (!Array.isArray(events)) throw new Error('calendar snapshot invalid');
  return { events, meta, mode: 'snapshot' };
}

/** 사용자가 버튼을 눌렀을 때만 시도 — 브라우저 CORS 차단 시 예외를 던진다. */
export async function fetchCalendarLive() {
  const j = await fetchJson('https://nfs.faireconomy.media/ff_calendar_thisweek.json', { timeout: 6000, retries: 0 });
  if (!Array.isArray(j)) throw new Error('calendar live invalid');
  return { events: j, meta: null, mode: 'live' };
}
