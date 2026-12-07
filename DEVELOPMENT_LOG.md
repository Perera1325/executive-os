# Development log
## 2026-12-07 verification run
- Backend: `pytest` 39 passed; `ruff` clean.
- Frontend: `tsc` clean; `next lint` clean; `vitest` 4 passed; `next build` OK.
- Playwright (desktop + Pixel 7): 23 passed, 1 skipped (mobile-only test on desktop).
- Fixed a real mobile bug: the assistant grid column could grow past the viewport and push Send off-screen (`minmax(0,1fr)` + `min-w-0`).
- Not done: deployment (hosting APIs unreachable from the build environment), GitHub publishing is tracked separately in the final report.

## 2026-12-07 deployment and reference rates
- Deployed to Render free tier (api + web + Postgres); fixed `postgresql://` URL handling for psycopg 3.
- Added reference USD/LKR (+ other currencies) and gold, with source/mode/time, stale and unavailable states; FX-aware net worth with exposure table. Backend 48 passed; Playwright 25 passed, 1 skipped.
