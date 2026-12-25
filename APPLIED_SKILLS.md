# 적용한 GitHub 스킬 (APPLIED SKILLS)

이 프로젝트는 공개 GitHub 저장소에서 실제 `SKILL.md` / 디자인 스킬 원문을 내려받아 `.skills/` 에 보관하고,
그 규칙을 코드에 직접 반영했다. 원문은 수정하지 않고 그대로 저장했다(출처·라이선스 유지).

| 폴더 | 원본 저장소 (기준) | 가져온 파일 |
|---|---|---|
| `.skills/awesome-design-skills/` | `bergside/awesome-design-skills` (★ 4,170, `main`) | `neon`, `impeccable`, `mono`, `professional`, `bento` 의 `SKILL.md` + `DESIGN.md`, 저장소 `README.md` |
| `.skills/trading/alpaca-skills/` | `alpacahq/alpaca-skills` (★ 184, `main`) | `trading-api/backtest/SKILL.md`·`reference.md`, `broker-api/market-data/SKILL.md`, `broker-api/rate-limits-resilience/SKILL.md`, `broker-api/money-precision/SKILL.md` |
| `.skills/trading/stingray-agent-skills/` | `MantaDigital/stingray-agent-skills` (★ 6, `main`) | `skills/stingray/SKILL.md`, `skills/stingray/references/signal-definitions.md` |
| `.skills/trading/btc-observer/` | `Matros777/BTC-OBSERVER` (`main`) | `README.md`, `static/analysis.js`, `static/_headers` |

내려받은 방법: `gh api repos/{owner}/{repo}/contents/{path} --jq .content | base64 -d` (인증된 GitHub 연결 사용).

---

## 1. awesome-design-skills — 디자인 시스템

### 1.1 `neon` — 고대비 네온 포인트 (SKILL.md / DESIGN.md)
- **규칙**: high-contrast 색 대비 · semantic token 우선 · 명시적 인터랙션 상태 · 낮은 대비 텍스트 금지 · 일관된 간격 리듬.
- **적용**
  - `css/style.css` `:root` 토큰: 옵시디언 `--bg #07090B` / `--surface-1..4` 위에 네온 라임 `--lime #C8FF3E`(주 강조), 네온 계열 세컨더리 `--cyan #38C6FF`(EMA50·숏·정보), semantic `--up #2CE09B` / `--down #FF5A5F` / `--warn #F5B94B`. 컴포넌트 CSS에는 원시 hex를 쓰지 않고 전부 `var(--…)` 토큰만 사용.
  - 네온 글로우는 활성 상태에만: `.chip.is-active`, `.toggle.is-on::before`, `.conn-pill[data-state=live] i`, `.nav-item.is-active` (과도한 장식 광택 금지).
  - hover / focus-visible / active / disabled / loading(`.spinner`·`.chart-state`) / empty(`.empty-cell`) / error(`.toast--err`, `.chart-state` 오류) 상태를 모두 명시.
  - 본문 텍스트 `--text-dim #9FB0C3`(대비 ≈ 8:1), 보조 `--text-mute #7C8BA0`(≈ 4.8:1)로 WCAG AA 충족, `:focus-visible` 2px 라임 아웃라인.

### 1.2 `mono` — 모노스페이스·컴팩트 밀도 (SKILL.md / DESIGN.md)
- **규칙**: 숫자·라벨은 모노스페이스, compact density, 빈/로딩/에러 상태 설계, 의미 없는 모션 금지, 터치 영역 확보.
- **적용**
  - 모든 수치에 `.num` 클래스(`font-family: var(--font-mono)` + `font-variant-numeric: tabular-nums`) → 시세가 바뀌어도 자릿수가 흔들리지 않음. 시계(KST/UTC/NY), 카운트다운, 테이블, 계산기, 일지, CRT 패널 수치 전부 동일.
  - 간격 스케일 `4/8/12/16/24/32`(`--sp-1..6`)과 타이포 스케일 `12/14/16/20/24/32`(`--fs-12..32`)만 사용.
  - 컴팩트 밀도: 테이블 행 `9px 8px`, 배지 `2px 7px`, 칩 `7px 13px`, 모바일 하단 내비 62px + `env(safe-area-inset-bottom)`.
  - `@media (prefers-reduced-motion: reduce)` 로 애니메이션 최소화.

### 1.3 `impeccable` — 타이포 스케일·라벨 캡스 (SKILL.md / DESIGN.md)
- **규칙**: 12/14/16/20/24/32 스케일, `label-caps` 는 JetBrains Mono 0.75rem, 4/8/12/16/24/32 간격, 상호작용 상태 명시.
- **적용**
  - `.eyebrow`, `.card-eyebrow`, `.ohlcv-cell .k` 등 모든 캡션 라벨: JetBrains Mono 10–11px + `letter-spacing: .1–.14em` + uppercase.
  - 섹션 헤드 구조 통일: eyebrow(영문 캡스) → h1(24px/800) → 도구(우측) (`section-head`).
  - 표 헤더(`th`) 도 캡스 모노 + 우측 정렬, 숫자 열은 `tabular-nums` 우측 정렬로 시선 스캔 동선 고정.

### 1.4 `bento` — 모듈형 그리드 (SKILL.md / DESIGN.md)
- **규칙**: 다양한 크기의 카드 블록, 명확한 위계, 일관된 간격, 스캔 가능한 인터페이스.
- **적용**
  - `.bento` 12열 그리드 + `.g-4 / .g-5 / .g-6 / .g-7 / .g-12` 블록. 시장 현황: 공탐·김프·도미넌스(4열×3) + 선물 테이블(7열) + 펀딩 레이더(5열). 세션: 4H·뉴욕킬존·런던(4×3) + 알림표(5) + 체크리스트(7). 도구: 계산기(5) + 일지(7) + 채널 허브(12).
  - 1180px 이하에서 모든 블록이 12열로 떨어지고, 카드 내부는 `min-width: 0` + `.table-scroll` 로 가로 스크롤 격리.

### 1.5 `professional` — 신뢰 중심 데이터 UI (SKILL.md / DESIGN.md)
- **규칙**: 모바일 우선 컴팩트 스케일, 구조적 레이아웃, 명확한 라벨, 신뢰할 수 있는 위계.
- **적용**
  - 모바일 우선 CSS(≤1079px: 하단 5탭 + 싱글 컬럼, ≥1080px: 좌측 사이드바 + 와이드 데스크).
  - 대시보드 내 모든 카드에 출처·갱신 시각 명시(예: `갱신 12-25 09:42 KST`, `FF 스냅샷 · 2026-12-25 09:00 KST`, `CoinLore /global`), 면책 고지 푸터 고정, 계산기 가정 각주(격리·MMR 0.5%·테이커 왕복) 노출.

---

## 2. alpacahq/alpaca-skills — 트레이딩 데이터 클라이언트 규율

### 2.1 `rate-limits-resilience` → `js/api.js` `fetchJson()`
- **규칙**: 모든 HTTP 호출에 타임아웃, 429/5xx/네트워크만 지수 백오프(+지터)로 재시도, 4xx는 재시도 금지, 재시도 횟수 상한.
- **적용**: `AbortController` 로 호출별 타임아웃(5–10초) → 실패 시 `350ms × 2^n + random(0–200ms)` 지터 백오프(최대 재시도 1회). 잦은 경로(실시간 2봉 폴링, CoinLore, 라이브 시도)는 `retries: 0`. 전역 시총은 메모리 60초 + localStorage 90초 TTL 로 호출 자체를 줄임.

### 2.2 `market-data` → 캔들 정규화·폴백
- **규칙**: bar 필드(t/o/h/l/c/v), 피드를 하드핀하지 말고 폴백, 스냅샷/바 구분.
- **적용**: Bitget `[ts,o,h,l,c,baseVol,quoteVol]` 와 Binance `[t,o,h,l,c,v,…,quoteVol]` 를 `{time, open, high, low, close, volume, quoteVolume}` 로 정규화(`parseBitgetCandles` / `parseBinanceKlines`). Bitget 1차 → Binance 폴백 → localStorage last-good 캐시 순서(`fetchCandles`). 실시간은 `limit=2` 만 가볍게 폴링(`fetchLiveCandles`)하고, 봉이 새로 생기면(`appended`)에만 24h 티커를 다시 부른다.

### 2.3 `money-precision` → 계산기·일지
- **규칙**: 중간 계산은 정밀도 유지, 표시/전송 경계에서 한 번만 반올림, 반올림 모드는 의도적으로 선택.
- **적용**: `js/tools.js` 는 float 로 끝까지 계산하고 `fmtUsd`·`fmtPrice`·`fmtQty`·`fmtSignedUsd` 에서 표시 경계에서만 자릿수 고정(`Intl.NumberFormat`). 포지션 수량은 리스크 금액 ÷ 손절 거리로 계산해 `명목가 = 수량 × 진입가`, `필요 증거금 = 명목가 ÷ 레버리지`, 수수료는 진입·청산 각각 테이커로 왕복 합산, `수수료 후 R:R` 별도 표시. 레버리지 상한 안전선은 `L < 1 / (손절폭 + MMR)` 로 계산해 경고 문구에 "레버리지 N.Nx 이하" 로 제시.

### 2.4 `backtest` (Required disclosures / 가정 노출) → 푸터·가정 각주
- **규칙**: 모든 결과물에 면책 고지, 가정과 해석 선택을 숨기지 말 것.
- **적용**: 사이트 푸터 면책("공부·시간 체크용 참고 자료이며 투자 권유·리딩 아님"), 계산기 각주(격리, 유지증거금률 0.5% 가정, 테이커 양방향, 실제 청산가는 거래소 티어·펀딩비에 따라 달라짐), CRT 패널 문구에 탐지 규칙과 기준봉·스윕 폭을 수치로 노출.

---

## 3. MantaDigital/stingray-agent-skills — 신호 정의의 가정 노출

파일: `stingray-SKILL.md`, `signal-definitions.md`
- **규칙**: 신호 후보는 시장·심볼·조건 계열·타임프레임/룩백·임계값과 단위를 드러내야 하며, 가정이 빠지면 추측하지 말고 `needs_input` 으로 돌려보낸다.
- **적용**
  - `js/indicators.js` `evaluateSweep()`/`detectCrt()`: 조건을 수식 수준으로 고정 — 저점 스윕 = `C2.low < C1.low && C1.low < C2.close ≤ C1.high`, 고점 스윕 = `C2.high > C1.high && C1.low ≤ C2.close < C1.high`. 룩백 48봉, 기본 4H. 종가가 범위 밖이면 스윕이 아닌 "돌파"로 보고 신호를 만들지 않는다.
  - CRT 패널이 스윕 꼬리 크기(가격·%), C1 범위 %, C1 범위 내 종가 위치 %(0–100), 경과 봉 수를 그대로 노출하고, 조건을 만족하지 않으면 신호 대신 `C1 WATCH / 스윕 대기`(needs_input에 해당) 상태를 표시.
  - 펀딩비 레이더: 유니버스를 "코인 무기한 · 24h 거래대금 $3M 이상 · 주식/ETF/원자재/스테이블/상장 전 제외"로 명시(각주 노출), `|펀딩비| ≥ 0.05%` 를 과열 배지 임계값으로 표기.

---

## 4. Matros777/BTC-OBSERVER — 지표 구현 참고

파일: `analysis.js`, `README.md`, `static/_headers`
- **적용**: `ema(values, period)` 는 원문과 동일하게 첫 `period` 개 SMA 시드 후 `k = 2/(period+1)` 재귀. 300봉을 요청해 EMA200 까지 워밍업하고, 데이터가 200봉 미만이면 `데이터 부족(200봉 필요)` 로 표시. Lightweight Charts 다크 네온 레이아웃(딥 옵시디언 캔버스, 얇은 그리드, 민트/코랄 캔들, 모노 폰트 축)을 참고. `_headers` 의 보안 헤더 사고방식을 따라 외부 링크 `rel="noopener noreferrer"`, 외부 스크립트는 로컬 벤더(v4.2.3) + 폰트 CDN 외 없음.

---

## 요약: 어떤 규칙이 어디에 반영됐나 (파일 매핑)

| 스킬 규칙 | 반영 파일 |
|---|---|
| semantic color tokens, neon 강조는 활성 상태에만 | `css/style.css` (`:root`, `.chip.is-active`, `.toggle.is-on`, `.conn-pill`) |
| 4/8/12/16/24/32 간격 · 12/14/16/20/24/32 타이포 | `css/style.css` 전체 |
| tabular-nums 모노 수치 | `.num`, `js/utils.js` `fmtPrice`/`fmtUsd`/`fmtSignedPct` |
| 라벨 캡스(모노, letter-spacing) | `.eyebrow`, `.card-eyebrow`, `.data-table th` |
| bento 12열 블록 | `.bento`, `.g-4/.g-5/.g-6/.g-7/.g-12` |
| empty/loading/error 상태 설계 | `.empty-cell`, `.chart-state` + `.spinner`, `.toast--err`, `#crtPanel` 대기 상태 |
| 타임아웃 + 지수 백오프 + 지터, 4xx 재시도 금지 | `js/api.js` `fetchJson` |
| 피드 폴백 + last-good 캐시 | `js/api.js` `fetchCandles`/`fetchGlobal`/`fetchKimchi`/`fetchFearGreed` |
| 표시 경계 1회 반올림 + 가정 각주 | `js/tools.js`, `css` `.footnote`, `index.html` 푸터 |
| 신호 가정 노출 · needs_input 상태 | `js/indicators.js`, `js/app.js` `renderCrtPanel`, `js/market.js` 각주 |
| EMA 시드/재귀 | `js/indicators.js` `ema()` |
