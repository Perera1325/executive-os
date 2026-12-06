# API
Base path `/api/v1`. Health: `/healthz`, `/readyz`. Interactive OpenAPI docs at `/docs` in non-production only.
All unsafe methods require header `X-Requested-With: eos`. Auth is the `eos_session` cookie.

- `auth/*`: register, login, logout, me, MFA enrol/verify, change password
- `users/*`: user admin (owner/admin)
- CRUD resources (GET list, POST, GET/PATCH/DELETE `{id}`): tasks, appointments, contacts, notes, assets, liabilities, fixed-deposits, stock-holdings, companies, parties, invoices, employees, opportunities, tax-records, tax-deadlines, fd-rates, market quotes, watchlist
- Finance: wealth summary, FD calculate/compare/history/maturities, markets, unit-trusts, tax estimate, company summary, invoice decision, acquisition valuation and due-diligence
- `documents/*`: upload, list, download, delete
- `assistant/*`: conversations, messages, `actions/{id}/confirm`
- `dashboard`, `news`, `audit`

Exact request/response schemas: run the API in development and open `/docs`.
