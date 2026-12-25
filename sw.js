/* CRT 차트랩 터미널 — 서비스 워커 (오프라인 셸 캐시)
 * 규칙
 *  - 동일 출처(./) 정적 셸(HTML·CSS·JS·아이콘·vendor)만 캐시한다.
 *  - 외부 API(거래소·시세)는 절대 가로채거나 캐시하지 않는다 → 항상 라이브.
 *  - 페이지 내비게이션: network-first, 오프라인이면 캐시된 index.html.
 *  - ./data/*.json: network-first(스냅샷이 매일 갱신되므로), 실패 시 캐시.
 *  - 나머지 정적 자산: stale-while-revalidate (캐시 즉시 반환 + 백그라운드 갱신).
 */
const CACHE_NAME = 'crt-chartlab-shell-v1.0.0';

const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './js/app.js',
  './js/api.js',
  './js/chart.js',
  './js/config.js',
  './js/indicators.js',
  './js/macro.js',
  './js/market.js',
  './js/session.js',
  './js/tools.js',
  './js/utils.js',
  './vendor/lightweight-charts.standalone.production.js',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './data/ff_calendar_thisweek.json',
  './data/ff_calendar_meta.json',
  './data/crypto_bases.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 외부 출처(거래소·시세 API, 폰트 CDN 등)는 서비스 워커가 개입하지 않는다 → 라이브 데이터가 절대 캐시되지 않음
  if (url.origin !== self.location.origin) return;

  // 1) 페이지 내비게이션: network-first → 오프라인 fallback
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put('./index.html', fresh.clone());
        return fresh;
      } catch {
        return (await cache.match('./index.html')) || (await cache.match('./')) ||
          new Response('오프라인 상태입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  const isData = url.pathname.includes('/data/');

  // 2) data 스냅샷: network-first (자주 바뀌는 데이터) → 실패 시 캐시
  if (isData) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const key = new Request(url.origin + url.pathname);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(key, fresh.clone());
        return fresh;
      } catch {
        const cached = await cache.match(key);
        return cached || new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  // 3) 정적 셸: stale-while-revalidate (쿼리스트링은 무시하고 pathname 기준으로 캐시)
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const key = new Request(url.origin + url.pathname);
    const cached = (await cache.match(key)) || (await cache.match(req));
    const revalidate = fetch(req).then((res) => {
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (cached) {
      event.waitUntil(revalidate);
      return cached;
    }
    const fresh = await revalidate;
    if (fresh) return fresh;
    return new Response('', { status: 504, statusText: 'Offline' });
  })());
});
