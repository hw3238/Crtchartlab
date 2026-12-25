# CRT 차트랩 터미널 (CRT ChartLab Terminal)

> 4H CRT(Candle Range Theory) 구조·킬존·김프·펀딩비·손익비 도구를 한 화면에 담은 **트레이더용 정적 웹·앱(PWA)**.
> 빌드 없는 순수 HTML/CSS/ES 모듈 + GitHub Pages 배포.

**라이브:** https://hw3238.github.io/Crtchartlab/ (HTTP 200 확인 · GitHub Pages, `gh-pages` 브랜치 서빙)
**저장소:** https://github.com/hw3238/Crtchartlab

![데스크톱 프리뷰](./preview-desktop.png)
![모바일 프리뷰](./preview-mobile.png)

---

## 기능

### 1. 실시간 프로 차트 (`#chart`)
- **TradingView Lightweight Charts v4.2.3** (저장소에 vendored, 오프라인에서도 캐시로 동작)
- 티커 9종: `BTCUSDT` `ETHUSDT` `SOLUSDT` `XRPUSDT` `BNBUSDT` `DOGEUSDT` `SUIUSDT` `AVAXUSDT` `PAXGUSDT`(금 대용) + 레이더에서 진입한 종목은 임시 칩으로 추가
- 타임프레임 `15m / 1H / 4H / 1D`, 4초마다 진행 중인 봉 자동 갱신(크로스헤어로 봉별 OHLCV 확인)
- 차트 위 토글 3종
  - **CRT 기준봉·스윕**: 최근 48봉에서 C1(기준봉) → C2(스윕)를 자동 판독해 C1 고점·저점 가격선과 `C1`·`SWEEP↑/SWEEP↓`·`C3` 마커 표시. 없으면 직전 마감봉을 `C1?` 후보선으로 표시
  - **EMA 20 / 50 / 200** (라임·시안·앰버, 범례에 실시간 값)
  - **거래량** 히스토그램
- 차트 바로 아래 **CRT 패널**: 스윕 방향·꼬리 크기(가격/%)·C1 범위 %·범위 내 종가 위치 %·경과 봉·확장/무효화 상태
- 상단 OHLCV + 24h 변동률, 하단 통계 스트립(펀딩비·OI·24h 거래대금·24h 고가/저가·마크가)

### 2. 시장 현황 & 김프 (`#market`)
- **공포·탐욕 지수** (`api.alternative.me/fng/?limit=7`) + 7일 SVG 스파크라인·게이지
- **김치프리미엄(BTC)**: 빗썸 원화가 ÷ (Bitget 글로벌 USD × USD/KRW) − 1 (1분 갱신)
- **도미넌스 & 글로벌 시총**: BTC/ETH 도미넌스, 전체 시총, 24h 거래대금, 시총 24h 변동, 활성 코인
- **주요 무기한 선물 10종**: 기본 / 24h 등락 / 거래대금 정렬, 행 클릭 → 차트 전환, `+` → 24h 고저·시가·펀딩비·OI·마크가·인덱스가
- **펀딩비 과열 레이더**: 주식·ETF·원자재·프리IPO·스테이블 제외(블록리스트 + CoinGecko 코인 심볼 허용목록), 24h 거래대금 $3M 이상 코인 무기한만 → 롱 과열 6 / 숏 과열 6, |펀딩비| ≥ 0.05% 는 `과열` 배지

### 3. 거시경제 캘린더 (`#macro`)
- **ForexFactory FF 주간 캘린더**를 KST로 변환, 날짜별 그룹, `전체 / 고중요 / USD` 필터, 다음 고중요 지표 카운트다운, 이번 주 고중요 일정 목록
- 글로벌 스냅샷 카드(전체 시총·24h 거래대금·USD/KRW·BTC 도미넌스)
- **CORS 대응**: ForexFactory 원본 피드(`nfs.faireconomy.media`)는 `Access-Control-Allow-Origin` 헤더가 없어 브라우저 직접 호출이 차단됩니다. 그래서 서버 측에서 내려받아 `data/ff_calendar_thisweek.json` 스냅샷으로 저장하고(자동화: `docs/github-workflows/refresh-data.yml`, 수동: `scripts/refresh_calendar.py`), 사이트는 같은 출처의 그 파일을 읽습니다. 화면에는 `FF 스냅샷 · 시각` 배지와 "FF 라이브 직접 시도" 버튼이 있고, 라이브 시도가 CORS로 막히면 스냅샷을 유지합니다(프록시 미사용).

### 4. CRT 세션 & 실전 체크 (`#session`)
- UTC 4H 캔들 마감 카운트다운 + 진행 바 + KST/UTC 마감 시각
- **뉴욕 킬존 08:15–10:30 NY**, **런던 세션 02:00–05:00 NY** — `America/New_York` 기준(서머타임 자동), 한국 시각 환산 표시
- **@crt_chart_lab_bot 알림 시간표 6회**(KST `09:00` `17:00` `21:00` `22:00` `00:30` `01:00`) 중 다음 알림 하이라이트
- **CRT 6단계 진입 체크리스트** — localStorage 저장·진행률·초기화

### 5. 트레이더 도구함 (`#tools`)
- **손익비·포지션 사이즈·추정 청산가 계산기**: LONG/SHORT 자동 판별, 시드·리스크 %·레버리지·테이커 수수료 %·진입/SL/TP →
  리스크 금액, SL/TP 폭 %, R:R(수수료 후 R:R 포함), 추천 수량, 명목가, 필요 증거금, 추정 청산가, 예상 손익, 왕복 수수료 + 경고(청산가가 손절보다 먼저 닿음 → 안전 최대 레버리지 안내, 증거금 부족, 목표가 방향 오류)
- **간편 매매 복기 일지**: 종목·방향·R·손익·메모 기록(localStorage), 승률·누적 손익·평균 R·최고 R 요약, 행 삭제, **CSV 내보내기**(BOM 포함), 전체 삭제(2단계 확인)
- **채널 허브**: 텔레그램 공부방 · 스레드 `@crt_chart_lab` · 봇 `@crt_chart_lab_bot`

### PWA
- `manifest.json`(이름 `CRT 차트랩 터미널`, short `CRT 차트랩`, theme `#07090B`, standalone, `start_url: "./"`, `scope: "./"`), 192/512/마스커블/애플터치 아이콘(옵시디언 + 3캔들 CRT 로고)
- `sw.js`: 동일 출처 정적 셸만 캐시(HTML network-first, data network-first, 나머지 stale-while-revalidate) — **외부 API는 절대 캐시하지 않아 시세는 항상 라이브**
- `beforeinstallprompt` 시 상단 바에 "앱 설치" 버튼

---

## 데이터 소스 (모두 API 키 불필요·공개)

| 용도 | 1차 | 폴백 |
|---|---|---|
| 캔들 (15m/1H/4H/1D) | Bitget USDT-M `api.bitget.com/api/v2/mix/market/candles` (CORS `*`) | Binance `api.binance.com/api/v3/klines` → localStorage last-good 캐시 |
| 실시간 봉 갱신 | Bitget `candles?limit=2` (4초 폴링) | Binance klines limit=2 |
| 티커·펀딩비·OI | Bitget `api.bitget.com/api/v2/mix/market/tickers` / `ticker` (CORS `*`) | last-good 캐시 |
| 공포·탐욕 | `api.alternative.me/fng/?limit=7` (CORS `*`) | last-good 캐시 |
| 김치프리미엄 | `api.bithumb.com/public/ticker/BTC_KRW` (CORS `*`) + `open.er-api.com/v6/latest/USD` (CORS `*`) + Bitget BTCUSDT | last-good 캐시 |
| 글로벌 시총·도미넌스 | `api.coinlore.net/api/global/` (CORS `*`, BTC·ETH 도미넌스 모두 제공) | `api.coingecko.com/api/v3/global` → `api.coinpaprika.com/v1/global` → 캐시 |
| 거시 캘린더 | 동일 출처 `data/ff_calendar_thisweek.json` (`scripts/refresh_calendar.py` 또는 Actions 템플릿이 `nfs.faireconomy.media/ff_calendar_thisweek.json` 에서 갱신) | "FF 라이브 직접 시도" 버튼(브라우저 CORS로 차단되면 스냅샷 유지) |
| 코인 심볼 허용목록 | `data/crypto_bases.json` (CoinGecko `/coins/list` 심볼 스냅샷, 빌드 시 번들) | — |

> **참고**: 개발 중 공유 IP에서 CoinGecko `/api/v3/global` 이 간헐적으로 429를 반환해, 응답 필드가 동일한 CoinLore를 1차 소스로 두고 CoinGecko를 폴백 체인에 그대로 포함했습니다(`js/api.js` `fetchGlobal`). CoinGecko가 정상이면 폴백 경로에서 그대로 사용됩니다.

브라우저 콘솔 에러 0건, 실패 요청 0건 (헤드리스 Chromium E2E 검증).

---

## GitHub 스킬 적용

`.skills/` 에 실제 `SKILL.md` 원문을 내려받아 보관하고 규칙을 코드에 반영했습니다. 자세한 대응표는 **[APPLIED_SKILLS.md](./APPLIED_SKILLS.md)** 참고.

- **`bergside/awesome-design-skills`** — `neon`(고대비 네온 토큰·상태), `mono`(tabular 모노 수치·컴팩트 밀도), `impeccable`(타이포/라벨 스케일), `bento`(12열 모듈 그리드), `professional`(모바일 우선·신뢰 위계)
- **`alpacahq/alpaca-skills`** — `rate-limits-resilience`(타임아웃+지수 백오프+지터, 4xx 재시도 금지), `market-data`(bar 정규화·폴백), `money-precision`(표시 경계 1회 반올림), `backtest`(면책·가정 노출)
- **`MantaDigital/stingray-agent-skills`** — `signal-definitions`(신호 가정·임계값·단위 노출, 없으면 needs_input)
- **`Matros777/BTC-OBSERVER`** — EMA 시드/재귀 구현, 다크 네온 Lightweight Charts 레이아웃, 보안 헤더 사고방식

---

## 저장소 구조

```
crt-chartlab-web/  (repo: hw3238/Crtchartlab)
├─ index.html                  # 5개 뷰 SPA 셸 (차트·시장·캘린더·세션·도구)
├─ css/style.css               # 옵시디언 + 네온 라임 프로 터미널 스타일
├─ js/
│  ├─ app.js                   # 라우팅, 차트 로딩/실시간 폴링, CRT 패널, PWA
│  ├─ api.js                   # 공개 API 클라이언트 (타임아웃·백오프·폴백·캐시)
│  ├─ indicators.js            # EMA · CRT(C1/C2 스윕) 판독
│  ├─ chart.js                 # Lightweight Charts v4 컨트롤러 (EMA·거래량·CRT 마커)
│  ├─ market.js                # 공탐·김프·도미넌스·선물 테이블·펀딩 레이더
│  ├─ macro.js                 # FF 캘린더 KST 변환·필터·카운트다운
│  ├─ session.js               # 시계·4H 마감·킬존·알림표·체크리스트
│  ├─ tools.js                 # R:R·청산가 계산기, 복기 일지, CSV
│  ├─ config.js / utils.js     # 상수(워치리스트·블록리스트) / 포맷·시간·토스트
├─ vendor/lightweight-charts.standalone.production.js   # v4.2.3 (Apache-2.0)
├─ data/ff_calendar_thisweek.json + ff_calendar_meta.json  # FF 주간 스냅샷 (Actions 갱신)
├─ data/crypto_bases.json      # 코인 심볼 허용목록
├─ icons/                      # icon-192/512, maskable, apple-touch, favicon.svg
├─ manifest.json · sw.js · .nojekyll
├─ docs/github-workflows/       # Actions 워크플로 템플릿(deploy.yml, refresh-data.yml) + 사용법
├─ scripts/gen_icons.py · scripts/refresh_calendar.py
├─ .skills/                    # 내려받은 GitHub 스킬 원문
├─ APPLIED_SKILLS.md · README.md
└─ preview-desktop.png · preview-mobile.png
```

---

## 로컬 실행

```bash
cd crt-chartlab-web
python3 -m http.server 8000
# → http://localhost:8000  (서비스 워커·PWA는 http(s) 또는 localhost에서만 동작)
```

아이콘 재생성: `python3 scripts/gen_icons.py` (Pillow)
캘린더 스냅샷 수동 갱신: `python3 scripts/refresh_calendar.py`

## 배포 (현재 설정)

- **라이브 서빙**: GitHub Pages 가 **`gh-pages` 브랜치(`/`)** 를 GitHub의 레거시 정적 빌드로 직접 서빙합니다. (`main` 푸시만으로는 갱신되지 않으므로 `git push origin main && git push origin main:gh-pages` 로 둘 다 올립니다.) `.nojekyll` 이 있어 Jekyll 처리를 건너뜁니다.
- **왜 Actions 워크플로가 아닌가**: 이 환경의 GitHub 연결(GitHub App)에는 `Workflows`·`Pages` 권한이 없어 `.github/workflows/*.yml` 푸시와 Pages API 호출이 403으로 막혔습니다. 워크플로 파일 원본은 [docs/github-workflows/](./docs/github-workflows/)에 그대로 보관해 두었습니다(권한이 생기면 복사해 넣으면 `deploy.yml` 로 Actions 배포, `refresh-data.yml` 로 캘린더 자동 갱신이 동작).
- **캘린더 스냅샷 갱신**: 지금은 `python3 scripts/refresh_calendar.py` 로 수동 갱신합니다(현재 스냅샷 `2026-12-25 09:00 KST` 기준, 51개 일정). 주간 피드가 새 주로 넘어가면 이 스크립트를 한 번 돌려 `data/` 를 커밋하면 됩니다.
- 모든 경로는 상대 경로(`./`)라 `https://hw3238.github.io/Crtchartlab/` 하위 경로에서 그대로 동작합니다.

## 계산기 가정 & 면책

- 격리(Isolated) 마진 기준, 유지증거금률 **0.5%** 가정, 수수료는 진입·청산 각각 **테이커** 기준. 추정 청산가는 거래소 티어·펀딩비·증거금 모드에 따라 달라집니다.
- 일지·체크리스트·계산기 입력은 이 브라우저의 `localStorage`에만 저장됩니다(서버 전송 없음).
- **본 페이지는 공부·시간 체크용 참고 자료이며 투자 권유·리딩이 아닙니다.** 모든 투자 판단과 손익의 책임은 본인에게 있습니다.

## 라이선스 / 출처

- TradingView Lightweight Charts™ v4.2.3 — Apache License 2.0 (Copyright TradingView, Inc.)
- Pretendard (OFL) · JetBrains Mono (OFL) — CDN 폰트
- 시세: Bitget · Bithumb · CoinLore · CoinGecko · CoinPaprika · Alternative.me · ExchangeRate-API · ForexFactory
- `.skills/` 원문은 각 저장소의 라이선스(MIT / Apache-2.0 등)를 따릅니다.
