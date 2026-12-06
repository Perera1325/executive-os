# Contributing
- Branches: `main` (stable), `development` (integration), `feature/<name>`. Merge features into `development` via PR; release by merging to `main`.
- Commits: small and descriptive. Never commit `.env`, keys, customer data or documents. Use synthetic data only in tests.
- Before a PR: `ruff check .` and `pytest` in `apps/api`; `npm run lint && npm run typecheck && npm test` in `apps/web`; Playwright for UI changes.
- Never label data live unless it comes from a licensed live feed.
