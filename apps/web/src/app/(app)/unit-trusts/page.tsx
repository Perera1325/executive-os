"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { quoteFields } from "@/components/fields";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Badge, Card, CardBody, CardHeader, DataMode, EmptyState, LoadingRows, Notice, PageHeader, Tabs } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDate, money, titleCase } from "@/lib/format";

const holdingFields: FieldDef[] = [
  { name: "fund_name", label: "Fund", required: true, hint: "exact name, used to match NAV entries" }, { name: "manager", label: "Fund manager" },
  { name: "risk_category", label: "Risk", type: "select", options: ["low", "moderate", "high"].map((v) => ({ value: v, label: titleCase(v) })) },
  { name: "units", label: "Units", type: "number", required: true, step: "0.0001" }, { name: "avg_cost_price", label: "Avg buy price", type: "money", required: true, step: "0.0001" },
];

function Positions() {
  const [p, setP] = React.useState<any[] | null>(null);
  React.useEffect(() => { api("/unit-trusts/positions").then(setP).catch(() => setP([])); }, []);
  if (!p) return <Card><LoadingRows /></Card>;
  return <Card><CardHeader title="Holdings & returns" hint="Valued at the latest NAV (sell price) you entered" /><CardBody className="p-0">
    {p.length === 0 ? <EmptyState title="No unit trust holdings" /> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2">Fund</th><th>Manager</th><th>Risk</th><th>Units</th><th>Value</th><th>Return</th><th className="pr-4">Basis</th></tr></thead>
      <tbody>{p.map((x) => <tr key={x.id} className="border-b border-border last:border-0"><td className="px-4 py-2 font-medium">{x.fund_name}</td><td>{x.manager ?? "—"}</td><td>{x.risk_category ? <Badge>{x.risk_category}</Badge> : "—"}</td><td className="num">{x.units}</td><td className="num">{money(x.value, "LKR", 0)}</td>
        <td className={`num ${x.pnl == null ? "" : x.pnl >= 0 ? "text-pos" : "text-neg"}`}>{x.pnl == null ? "—" : `${money(x.pnl, "LKR", 0)} (${x.pnl_pct}%)`}</td><td className="pr-4 text-xs text-muted">{x.valuation_basis} <DataMode mode={x.data_mode} /></td></tr>)}</tbody></table></div>}</CardBody></Card>;
}

function Compare() {
  const [p, setP] = React.useState<any[] | null>(null);
  React.useEffect(() => { api("/unit-trusts/performance?days=3650").then(setP).catch(() => setP([])); }, []);
  if (!p) return <Card><LoadingRows /></Card>;
  return <Card><CardHeader title="Performance comparison" hint="Price return between the first and last NAV you entered per fund" /><CardBody className="p-0">
    {p.length === 0 ? <EmptyState title="Nothing to compare yet" hint="Enter at least two dated NAVs for each fund under 'Enter NAVs'." /> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2">Fund</th><th>From</th><th>To</th><th>NAV</th><th>Return</th><th className="pr-4">Points</th></tr></thead>
      <tbody>{p.map((x) => <tr key={x.fund} className="border-b border-border last:border-0"><td className="px-4 py-2 font-medium">{x.fund}</td><td>{fmtDate(x.from)}</td><td>{fmtDate(x.to)}</td><td className="num">{x.first_nav} → {x.last_nav}</td><td className={`num ${x.return_pct >= 0 ? "text-pos" : "text-neg"}`}>{x.return_pct}%</td><td className="num pr-4">{x.points}</td></tr>)}</tbody></table></div>}
    <p className="px-4 py-3 text-xs text-muted">Price return only; distributions are not included. Past performance is not a forecast.</p></CardBody></Card>;
}

export default function UnitTrusts() {
  const { can } = useAuth();
  const [tab, setTab] = React.useState<"positions" | "compare" | "holdings" | "nav">("positions");
  return (
    <>
      <PageHeader title="Unit Trust Intelligence" description="Track your Sri Lankan unit trust holdings, NAVs and returns." />
      <Notice tone="neutral">No unit trust feed is connected. Enter NAV, buying and selling prices from your fund manager or the Unit Trust Association of Sri Lanka (UTASL) website; each entry keeps its source and date.</Notice>
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ id: "positions", label: "Holdings & returns" }, { id: "compare", label: "Compare funds" }, ...(can("wealth", "w") ? [{ id: "holdings" as const, label: "Manage holdings" }] : []), ...(can("markets", "w") ? [{ id: "nav" as const, label: "Enter NAVs" }] : [])]} /></div>
      {tab === "positions" && <Positions />}
      {tab === "compare" && <Compare />}
      {tab === "holdings" && <ResourcePage title="Unit trust holdings" path="/unit-trust-holdings" fields={holdingFields} canWrite={can("wealth", "w")} itemLabel="holding" />}
      {tab === "nav" && <ResourcePage title="NAV entries" path="/market-quotes" query="" fields={quoteFields("unit_trust_nav")} canWrite={can("markets", "w")} itemLabel="NAV" initial={{ kind: "unit_trust_nav" }} rowFilter={(r) => r.kind === "unit_trust_nav"} />}
    </>
  );
}
