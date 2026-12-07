# EXECUTIVE OS
**Your Entire Executive Life. One Intelligent Platform.**

Sri Lanka's AI-powered digital private secretary, executive management and financial intelligence platform. English / Sinhala / Tamil UI shell, LKR as the primary currency.

## Status (honest summary)
Implemented and tested: auth (argon2, sessions, TOTP MFA, lockout), multi-tenant isolation, role-based access (owner, secretary, accountant, admin), company-level access, audit log, all ten modules below. See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) for test results and [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for what is **not** yet integrated.

**Data honesty.** Exchange rates (ExchangeRate-API, updated daily) and gold (international spot XAU/USD from gold-api.com, converted to LKR) are fetched from public sources and labelled *reference*; they are not bank or jeweller prices. **Share prices/ASPI are not live**: a CSE data licence or licensed vendor is needed, so those and FD rates are entered manually and labelled with source, mode (manual/delayed/historical/simulated) and date. Foreign-currency assets are converted to LKR at the reference rate, with exposure shown. Meetings and bookings are only *prepared*; nothing is claimed as booked without a provider confirmation.

| Module | What it does |
|---|---|
| A Dashboard | Configurable widgets: net worth, schedule, tasks, alerts |
| B Secretary | Calendar with conflict detection, tasks, contacts, notes, visitors, travel preparation |
| C Financial intelligence | Manual/licensed-feed market data, unit trusts, FD calculator/comparison, wealth |
| D Tax & compliance | Estimator using a dated slab config with source and caveat; deadlines. Never files or pays |
| E Business | Multi-company invoices, parties, employees, company-level separation |
| F Acquisition | Opportunity pipeline, indicative valuation, due-diligence checklist |
| G Intelligence | News from RSS feeds you configure |
| H Property & assets | Assets, valuations, liabilities, net worth in LKR |
| I Vault | Validated uploads (type + magic bytes, 20 MB), per-role access, download audit |
| J Assistant | Permission-filtered answers; actions require explicit confirmation |

## Quick start
```bash
docker compose up --build        # web :3000, api :8000, postgres
```
Manual: see [DEPLOYMENT.md](DEPLOYMENT.md). Tests: `cd apps/api && pytest`; `cd apps/web && npm test && npx playwright test`.

Docs: [ARCHITECTURE](ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [API](API_DOCUMENTATION.md) · [DATABASE](DATABASE_SCHEMA.md) · [CONTRIBUTING](CONTRIBUTING.md) · [Licence decision](docs/LICENSE_DECISION.md)
