# Architecture
Monorepo: `apps/api` (FastAPI, SQLAlchemy, Alembic, PostgreSQL) and `apps/web` (Next.js, React, TypeScript, Tailwind, Recharts).

- The browser only talks to Next.js. `next.config.mjs` rewrites `/api/*` to FastAPI (`INTERNAL_API_URL`), so the session cookie stays first-party.
- **Tenancy:** every business table has `org_id`; every query is scoped; cross-tenant foreign keys return 422, foreign ids 404.
- **RBAC:** `deps.ACCESS` maps resource → role → read/write. `CompanyAccess` limits non-owners to granted companies.
- **CRUD:** `crud.make_router` generates endpoints; PATCH merges then re-validates against the strict schema (`extra=forbid`); create/update/delete are audited.
- **Market data:** provider abstraction. `ManualProvider` is active; `CseLicensedProvider` is a stub reporting `pending_integration`.
- **Assistant:** deterministic intents over permission-filtered data, optional LLM fallback. Mutations become `PendingAction` rows executed only after `/actions/{id}/confirm`, with permissions re-checked.
- **Money:** `Numeric(18,2)` in the database; foreign-currency items are excluded from LKR totals (no FX assumed).
