// CRT 차트랩 터미널 — 공용 설정/상수
export const APP = { name: 'CRT 차트랩 터미널', version: '1.0.0' };

export const WATCHLIST = [
  { symbol: 'BTCUSDT', base: 'BTC', ko: '비트코인' },
  { symbol: 'ETHUSDT', base: 'ETH', ko: '이더리움' },
  { symbol: 'SOLUSDT', base: 'SOL', ko: '솔라나' },
  { symbol: 'XRPUSDT', base: 'XRP', ko: '리플' },
  { symbol: 'BNBUSDT', base: 'BNB', ko: '바이낸스' },
  { symbol: 'DOGEUSDT', base: 'DOGE', ko: '도지코인' },
  { symbol: 'SUIUSDT', base: 'SUI', ko: '수이' },
  { symbol: 'AVAXUSDT', base: 'AVAX', ko: '아발란체' },
  { symbol: 'PAXGUSDT', base: 'PAXG', ko: '금 대용(토큰)' },
  { symbol: 'LINKUSDT', base: 'LINK', ko: '체인링크' },
];

// 시장 현황 '주요 무기한 선물' 10종
export const FUTURES_LIST = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT', 'DOGEUSDT', 'SUIUSDT', 'AVAXUSDT', 'PAXGUSDT', 'LINKUSDT'];

export const TIMEFRAMES = ['15m', '1H', '4H', '1D'];

// @crt_chart_lab_bot 하루 6회 알림 (KST 기준 표기)
export const BOT_SCHEDULE_KST = ['09:00', '17:00', '21:00', '22:00', '00:30', '01:00'];

export const CHECKLIST_KEYS = ['trend', 'c1', 'sweep', 'entry', 'risk', 'size'];

export const LINKS = {
  telegram: 'https://t.me/+SGGSUTniDCs0YWFl',
  threads: 'https://www.threads.com/@crt_chart_lab',
  bot: 'https://t.me/crt_chart_lab_bot',
};

// ── 펀딩비 과열 레이더: 코인 무기한 선물만 남기기 위한 필터 ─────────────
// Bitget USDT-M 에는 주식·ETF·원자재·상장 전(pre-IPO)·스테이블 페어가 섞여 있다.
export const TRADFI_BLOCKLIST = new Set((
  'XAU XAG XAUT PAXG CL BZ NATGAS COPPER XPT ' +
  'SOXL SOXS SOXX QQQ TQQQ SQQQ SPY SP500 NDX100 IWM VOO IVV TLT TMF BITO GDX UVXY BWET EWY KORU ARKK ' +
  'NVDA NVD NVDL MSTU MSTR STRC SNDK MU MUU SKHYNIX SKHY SAMSUNG OPENAI SPCX CRCL SNXX NBIS AMD TSLA INTC ' +
  'GOOGL AAPL GPRO BMNR MRVL DRAM MSFT AVGO HOOD META AMZN TSM CRWV ORCL PLTR IREN AXTI COHR AAOI ASTS LITE ' +
  'BE MP ARM MRNA RKLB IONQ PANW BABA WDC DELL APP CBRS COIN ' +
  'ZHIPU ZHIPUHKD MINIMAX MINIMAXHKD ZHONGJI UNITREE HYUNDAI CXMT KIOXIA NANYA WALSIN TWASX SKDD ZCSH CRML ONDS ' +
  'USDC FDUSD USDE DAI TUSD USDP EUR EURC PYUSD USDS BUSD RLUSD USDT'
).split(/\s+/).filter(Boolean));

export const FUNDING_MIN_VOLUME_USD = 3_000_000; // 24h 거래대금 하한
export const FUNDING_HOT_PCT = 0.05;              // |펀딩비| ≥ 0.05% → 과열 배지

export const STORAGE_KEYS = {
  checklist: 'crt.checklist.v1',
  journal: 'crt.journal.v1',
  calc: 'crt.calc.v1',
  overlays: 'crt.overlays.v1',
  lastGood: (k) => `crt.cache.${k}`,
};
