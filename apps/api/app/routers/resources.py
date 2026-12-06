"""All plain CRUD resources, generated from one factory (tenant-scoped, RBAC-checked, audited)."""
from .. import models as m
from .. import schemas as s
from ..crud import make_router

routers = [
    # Personal secretary
    make_router(path="/tasks", tag="tasks", model=m.Task, schema=s.TaskIn, resource="schedule", search=["title"],
                order="due_at", desc=False),
    make_router(path="/appointments", tag="appointments", model=m.Appointment, schema=s.AppointmentIn,
                resource="schedule", search=["title", "attendees"], order="start_at", desc=False),
    make_router(path="/contacts", tag="contacts", model=m.Contact, schema=s.ContactIn, resource="schedule",
                search=["name", "organisation", "email"], order="name", desc=False),
    make_router(path="/notes", tag="notes", model=m.Note, schema=s.NoteIn, resource="schedule", search=["title", "body"]),
    make_router(path="/notifications", tag="notifications", model=m.Notification, schema=s.NotificationIn,
                resource="schedule"),
    # Wealth
    make_router(path="/assets", tag="assets", model=m.Asset, schema=s.AssetIn, resource="wealth", search=["name"]),
    make_router(path="/asset-valuations", tag="asset_valuations", model=m.AssetValuation, schema=s.AssetValuationIn,
                resource="wealth", fks={"asset_id": m.Asset}, order="as_of"),
    make_router(path="/liabilities", tag="liabilities", model=m.Liability, schema=s.LiabilityIn, resource="wealth",
                search=["name"]),
    make_router(path="/fixed-deposits", tag="fixed_deposits", model=m.FixedDeposit, schema=s.FixedDepositIn,
                resource="wealth", search=["bank"], order="start_date"),
    make_router(path="/stock-holdings", tag="stock_holdings", model=m.StockHolding, schema=s.StockHoldingIn,
                resource="wealth", search=["symbol", "company_name"]),
    make_router(path="/unit-trust-holdings", tag="unit_trust_holdings", model=m.UnitTrustHolding,
                schema=s.UnitTrustHoldingIn, resource="wealth", search=["fund_name", "manager"]),
    # Markets and rates (manually entered, labelled)
    make_router(path="/market-quotes", tag="market_quotes", model=m.MarketQuote, schema=s.MarketQuoteIn,
                resource="markets", search=["symbol"], order="as_of"),
    make_router(path="/watchlist", tag="watchlist", model=m.WatchlistItem, schema=s.WatchlistIn, resource="markets"),
    make_router(path="/fd-rates", tag="fd_rates", model=m.FdRate, schema=s.FdRateIn, resource="fd_rates",
                search=["bank"], order="verified_at"),
    # Tax
    make_router(path="/tax-records", tag="tax_records", model=m.TaxRecord, schema=s.TaxRecordIn, resource="tax",
                company_mode="optional", search=["period", "reference"]),
    make_router(path="/tax-deadlines", tag="tax_deadlines", model=m.TaxDeadline, schema=s.TaxDeadlineIn, resource="tax",
                order="due_date", desc=False),
    # Business (company-scoped)
    make_router(path="/companies", tag="companies", model=m.Company, schema=s.CompanyIn, resource="business",
                company_mode="self", search=["name"], order="name", desc=False, create_roles=("owner",)),
    make_router(path="/parties", tag="parties", model=m.Party, schema=s.PartyIn, resource="business",
                company_mode="required", search=["name"]),
    make_router(path="/invoices", tag="invoices", model=m.Invoice, schema=s.InvoiceIn, resource="business",
                company_mode="required", fks={"party_id": m.Party}, search=["number"], order="issue_date"),
    make_router(path="/employees", tag="employees", model=m.Employee, schema=s.EmployeeIn, resource="business",
                company_mode="required", search=["name"], order="name", desc=False),
    # Acquisition
    make_router(path="/opportunities", tag="opportunities", model=m.Opportunity, schema=s.OpportunityIn,
                resource="acquisition", fks={"seller_contact_id": m.Contact}, search=["title", "location"]),
]
