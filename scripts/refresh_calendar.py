#!/usr/bin/env python3
"""ForexFactory FF 주간 캘린더 스냅샷 갱신 스크립트.

GitHub Actions(refresh-data.yml)의 서버 측에서 실행되어
https://nfs.faireconomy.media/ff_calendar_thisweek.json 을 내려받아
data/ff_calendar_thisweek.json + data/ff_calendar_meta.json 을 갱신한다.

원본 피드는 Access-Control-Allow-Origin 헤더가 없어 브라우저에서 직접 호출하면
CORS로 차단되므로, 사이트는 같은 출처의 이 스냅샷을 읽는다.

사용:
    python3 scripts/refresh_calendar.py
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
EVENTS_PATH = DATA / "ff_calendar_thisweek.json"
META_PATH = DATA / "ff_calendar_meta.json"
FEED_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)
REQUIRED = {"title", "country", "date", "impact"}


def fetch_feed(attempts: int = 4) -> list[dict] | None:
    last_err: Exception | None = None
    for i in range(1, attempts + 1):
        try:
            req = urllib.request.Request(FEED_URL, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read().decode("utf-8")
            data = json.loads(raw)
            if not isinstance(data, list) or not data:
                raise ValueError("빈 응답")
            if not all(REQUIRED.issubset(item.keys()) for item in data[:5]):
                raise ValueError("예상과 다른 스키마")
            return data
        except (urllib.error.HTTPError, urllib.error.URLError, ValueError, json.JSONDecodeError) as e:
            last_err = e
            print(f"[attempt {i}/{attempts}] 피드 요청 실패: {e}", file=sys.stderr)
            if i < attempts:
                time.sleep(12 * i)
    print(f"ForexFactory 피드를 받지 못했습니다: {last_err}", file=sys.stderr)
    return None


def main() -> int:
    events = fetch_feed()
    if events is None:
        # 실패해도 기존 스냅샷을 유지하고 워크플로는 성공으로 끝낸다(다음 실행에서 재시도).
        print("기존 스냅샷 유지 — 변경 없음")
        return 0

    now = dt.datetime.now(dt.timezone.utc)
    kst = now + dt.timedelta(hours=9)
    dates = sorted(str(e["date"]) for e in events)

    DATA.mkdir(parents=True, exist_ok=True)
    EVENTS_PATH.write_text(json.dumps(events, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    meta = {
        "source": FEED_URL,
        "fetched_at_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "fetched_at_kst": kst.strftime("%Y-%m-%d %H:%M KST"),
        "week_window": {"first": dates[0], "last": dates[-1]},
        "events": len(events),
        "note": (
            "ForexFactory FF 주간 캘린더 스냅샷. GitHub Actions(refresh-data.yml)가 서버측에서 "
            "내려받아 갱신한다. 원본 피드는 CORS 헤더가 없어 브라우저에서 직접 호출할 수 없다."
        ),
    }
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"스냅샷 갱신 완료: {len(events)}개 일정 · {meta['fetched_at_kst']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
