# GitHub Actions 워크플로 템플릿 (보관용)

이 저장소의 GitHub 연결(GitHub App)에는 **Workflows 쓰기 권한이 없어** `.github/workflows/` 에 파일을 직접 둘 수 없었습니다
(`refusing to allow a GitHub App to create or update workflow ... without workflows permission`).
그래서 같은 파일을 여기에 보관합니다. 워크플로 권한이 생기면 아래처럼 옮기면 됩니다.

```bash
mkdir -p .github/workflows
cp docs/github-workflows/deploy.yml docs/github-workflows/refresh-data.yml .github/workflows/
git add .github/workflows && git commit -m "ci: Pages 배포·캘린더 갱신 워크플로" && git push
```

- `deploy.yml` — `main` 푸시 시 `actions/deploy-pages` 로 배포 (Pages → Source: **GitHub Actions** 로 바꿀 때)
- `refresh-data.yml` — 매일 08:17 KST + 수동 실행으로 ForexFactory 주간 캘린더 스냅샷(`data/ff_calendar_thisweek.json`)을 갱신·커밋

현재 라이브 사이트는 워크플로 없이 **`gh-pages` 브랜치를 GitHub Pages(branch: gh-pages, /)가 직접 서빙**하는 방식으로 동작합니다.
업데이트할 때는 `main` 과 `gh-pages` 를 함께 푸시하세요.
```bash
git push origin main && git push origin main:gh-pages
```
캘린더 스냅샷은 그동안 `python3 scripts/refresh_calendar.py` 로 수동 갱신할 수 있습니다.
