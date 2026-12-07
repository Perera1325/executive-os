"use client";
import * as React from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Button, Card, CardBody, CardHeader, ErrorState, LoadingRows, Notice, PageHeader, Stat, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDate, money, pct, titleCase } from "@/lib/format";

const cur = [{ value: "LKR", label: "LKR" }, { value: "USD", label: "USD" }, { value: "GBP", label: "GBP" }, { value: "EUR", label: "EUR" }, { value: "AUD", label: "AUD" }, { value: "INR", label: "INR" }];
const COLORS = ["#b08d3c", "#1f3a63", "#2f7d5b", "#7a8fb0", "#c9a85c", "#4b6a8f", "#8a6d2b", "#58a07c"];

const assetFields: FieldDef[] = [
  { name: "category", label: "Category", type: "select", required: true, default: "bank_account", options: ["bank_account", "real_estate", "vehicle", "business_ownership", "other"].map((v) => ({ value: v, label: titleCase(v) })) },
  { name: "name", label: "Name", required: true },
  { name: "value", label: "Value", type: "money", required: true },
  { name: "currency", label: "Currency", type: "select", required: true, options: cur, default: "LKR" },
  { name: "as_of", label: "Valued on", type: "date" },
  { name: "notes", label: "Notes", type: "textarea", hideInTable: true },
];
const liabilityFields: FieldDef[] = [
  { name: "name", label: "Name", required: true },
  { name: "kind", label: "Type", type: "select", required: true, default: "loan", options: ["loan", "mortgage", "credit_card", "lease", "other"].map((v) => ({ value: v, label: titleCase(v) })) },
  { name: "balance", label: "Balance", type: "money", required: true },
  { name: "currency", label: "Currency", type: "select", required: true, options: cur, default: "LKR" },
  { name: "interest_rate", label: "Interest rate % p.a.", type: "percent" },
  { name: "monthly_payment", label: "Monthly payment", type: "money" },
];
const stockFields: FieldDef[] = [
  { name: "symbol", label: "CSE symbol", required: true, hint: "e.g. JKH.N0000" }, { name: "company_name", label: "Company" },
  { name: "quantity", label: "Quantity", type: "number", required: true, step: "0.0001" }, { name: "avg_cost", label: "Avg cost / share", type: "money", required: true },
];

function Summary() {
  const [s, setS] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => { api("/wealth/summary").then(setS).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <ErrorState message={err} />;
  if (!s) return <Card><LoadingRows /></Card>;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Net worth" hint="LKR · built from manual entries" />
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Estimated net worth" value={money(s.net_worth, "LKR", 0)} tone={s.net_worth >= 0 ? "pos" : "neg"} />
            <Stat label="Total assets" value={money(s.total_assets, "LKR", 0)} />
            <Stat label="Total liabilities" value={money(s.total_liabilities, "LKR", 0)} />
          </div>
          {s.notes.map((n: string) => <Notice key={n} tone="neutral">{n}</Notice>)}
          {s.fx_exposure?.length > 0 && (
            <div data-testid="fx-exposure">
              <div className="mb-1 text-xs font-medium text-muted">Foreign-currency exposure (converted at a daily reference rate)</div>
              <table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted"><th className="py-1">Currency</th><th className="text-right">Net amount</th><th className="text-right">LKR rate</th><th className="text-right">Value in LKR</th><th className="text-right">If LKR weakens 1%</th></tr></thead><tbody>
                {s.fx_exposure.map((e: any) => (
                  <tr key={e.currency} className="border-t border-border"><td className="py-1 font-medium">{e.currency}</td>
                    <td className="num text-right">{e.net.toLocaleString()}</td><td className="num text-right">{e.lkr_rate.toLocaleString("en-LK")}</td>
                    <td className="num text-right">{money(e.net_lkr, "LKR", 0)}</td>
                    <td className={`num text-right ${e.net_worth_change_if_lkr_weakens_1pct >= 0 ? "text-pos" : "text-neg"}`}>{e.net_worth_change_if_lkr_weakens_1pct >= 0 ? "+" : ""}{money(e.net_worth_change_if_lkr_weakens_1pct, "LKR", 0)}</td></tr>
                ))}
              </tbody></table>
            </div>
          )}
          {Object.keys(s.foreign_currency_excluded).length > 0 && (
            <Notice>Excluded from LKR totals (no exchange rate available): {Object.entries(s.foreign_currency_excluded).map(([k, v]) => `${k.replace("liability_", "liability ")} ${Number(v).toLocaleString()}`).join(", ")}</Notice>
          )}
          <p className="text-xs text-muted">{s.basis}</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Asset allocation" />
        <CardBody>
          {s.allocation.length === 0 ? <p className="text-sm text-muted">Add assets to see allocation.</p> : (
            <>
              <div className="h-44" role="img" aria-label="Asset allocation chart">
                <ResponsiveContainer><PieChart><Pie data={s.allocation} dataKey="value" nameKey="category" innerRadius={45} outerRadius={70} paddingAngle={2} stroke="none">
                  {s.allocation.map((_: unknown, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie>
                  <Tooltip formatter={(v) => money(Number(v), "LKR", 0)} labelFormatter={() => ""} /></PieChart></ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1 text-sm">{s.allocation.map((a: any, i: number) => (
                <li key={a.category} className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />{titleCase(a.category)}</span><span className="num text-muted">{pct(a.pct)}</span></li>))}</ul>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function Report() {
  const [r, setR] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => { api("/wealth/report").then(setR).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <ErrorState message={err} />;
  if (!r) return <Card><LoadingRows /></Card>;
  return (
    <Card>
      <CardHeader title="Financial report" hint={`As at ${new Date(r.as_of).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })} · from manual entries`} action={<Button size="sm" variant="outline" onClick={() => window.print()}>Print / save PDF</Button>} />
      <CardBody className="space-y-5 text-sm">
        <div className="grid gap-4 sm:grid-cols-3"><Stat label="Net worth" value={money(r.summary.net_worth, "LKR", 0)} /><Stat label="Assets" value={money(r.summary.total_assets, "LKR", 0)} /><Stat label="Liabilities" value={money(r.summary.total_liabilities, "LKR", 0)} /></div>
        <section><h3 className="mb-1 font-semibold">Allocation</h3>{r.summary.allocation.map((a: any) => <div key={a.category} className="flex justify-between py-0.5"><span>{titleCase(a.category)}</span><span className="num">{money(a.value, "LKR", 0)} ({pct(a.pct)})</span></div>)}</section>
        <section><h3 className="mb-1 font-semibold">Fixed deposits</h3>{r.fixed_deposits.length === 0 ? <p className="text-muted">None.</p> : r.fixed_deposits.map((f: any) => <div key={f.id} className="flex justify-between py-0.5"><span>{f.bank}</span><span className="num">{money(f.principal, f.currency, 0)} · matures {fmtDate(f.maturity_date)}</span></div>)}</section>
        <section><h3 className="mb-1 font-semibold">Shares</h3>{r.shares.length === 0 ? <p className="text-muted">None.</p> : r.shares.map((s: any) => <div key={s.id} className="flex justify-between py-0.5"><span>{s.symbol} ({s.valuation_basis})</span><span className="num">{money(s.value, "LKR", 0)}{s.pnl != null && ` · P&L ${money(s.pnl, "LKR", 0)}`}</span></div>)}</section>
        <section><h3 className="mb-1 font-semibold">Unit trusts</h3>{r.unit_trusts.length === 0 ? <p className="text-muted">None.</p> : r.unit_trusts.map((s: any) => <div key={s.id} className="flex justify-between py-0.5"><span>{s.fund_name} ({s.valuation_basis})</span><span className="num">{money(s.value, "LKR", 0)}</span></div>)}</section>
        <p className="text-xs text-muted">Manual entries; not verified against bank or broker records.</p>
      </CardBody>
    </Card>
  );
}

export default function Wealth() {
  const { can } = useAuth();
  const w = can("wealth", "w");
  const [tab, setTab] = React.useState<"summary" | "assets" | "liabilities" | "shares" | "report">("summary");
  const [rev, setRev] = React.useState(0);
  const bump = () => setRev((x) => x + 1);
  return (
    <>
      <PageHeader title="Personal Wealth" description="Assets, liabilities and net worth. Entered manually for now; bank integrations are not connected." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "summary", label: "Overview" }, { id: "assets", label: "Assets" }, { id: "liabilities", label: "Liabilities" }, { id: "shares", label: "Shares" }, { id: "report", label: "Report" }]} />
      {tab === "summary" && <Summary key={rev} />}
      {tab === "assets" && <ResourcePage title="Assets" path="/assets" fields={assetFields} canWrite={w} itemLabel="asset" onChange={bump}
        notice={<Notice tone="neutral">Fixed deposits, shares and unit trusts are tracked in their own sections and included in net worth automatically. Never enter account numbers.</Notice>} />}
      {tab === "liabilities" && <ResourcePage title="Liabilities" path="/liabilities" fields={liabilityFields} canWrite={w} itemLabel="liability" onChange={bump} />}
      {tab === "shares" && <ResourcePage title="Share holdings" path="/stock-holdings" fields={stockFields} canWrite={w} itemLabel="holding" onChange={bump}
        notice={<Notice>Values use quotes you enter under Markets. Without a quote, a holding is carried at cost.</Notice>} />}
      {tab === "report" && <Report />}
    </>
  );
}
