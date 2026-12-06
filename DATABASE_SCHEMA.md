# Database schema
Source of truth: `apps/api/app/models.py` and `apps/api/migrations/versions/0001_initial_schema.py`.

Tables: organizations, users, sessions, companies, company_access, tasks, appointments, contacts, notes, notifications, assets, asset_valuations, liabilities, fixed_deposits, stock_holdings, unit_trust_holdings, market_quotes, watchlist_items, fd_rates, tax_records, tax_deadlines, parties, invoices, employees, opportunities, documents, conversations, messages, pending_actions, audit_log.

Conventions: UUID-style ids, `org_id` on every business table, timezone-aware timestamps, money as `Numeric(18,2)`. Apply with `alembic upgrade head`.
