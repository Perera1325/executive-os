"use client";
import * as React from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/components/auth";
import { quoteFields } from "@/components/fields";
import { ReferenceRates } from "@/components/reference-rates";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Badge, Card, CardBody, CardHeader, DataMode, EmptyState, ErrorState, Input, LoadingRows, Notice, PageHeader, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDate, fmtDateTime, money } from "@/lib/format";

const watch: FieldDef[] = [{ name: "symbol", label: "Symbol", required: true }, { name: "note", label: "Note" }];
const holdings: FieldDef[] = [
  { name: "symbol", label: "Symbol", required: true }, { name: "company_name", label: "Company" },
  { name: "quantity", label: "Quantity", type: "number", required: true, step: "0.0001" }, { name: "avg_cost", label: "Avg cost", type: "money", required: true },
];

function Snapshot() {
  const [s, setS] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => { api("/markets/snapshot").then(setS).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <ErrorState message={err} />;
  if (!s) return <Card><LoadingRows /></Card>;
  const table = (title: string, rows: any[]) => (
    <Card><CardHeader title={title} /><CardBody className="p-0">{rows.length === 0 ? <p className="p-4 text-sm text-muted">None.</p> : (
      <table className="w-full text-sm"><tbody>{rows.map((r) => (<tr key={r.symbol} className="border-b border-border last:border-0">
        <td className="px-4 py-2 font-medium">{r.symbol}</td><td className="num px-2 text-right">{r.price.toLocaleString("en-LK")}</td>
        <td className={`num px-2 text-right ${r.change_pct >= 0 ? "text-pos" : "text-neg"}`}>{r.change_pct != null ? `${r.change_pct}%` : ""}</td>
        <td className="px-4 text-right"><DataMode mode={r.data_mode} /></td></tr>))}</tbody></table>)}</CardBody></Card>);
  return (
    <div className="space-y-4">
      <Notice><b>Not live market data.</b> {s.provider.detail} The CSE's licensed real-time feed is a pending integration; every figure below is labelled with how you entered it. Market status: {s.market_status}.</Notice>
      <Card><CardHeader title="Indices" />
        <CardBody>{s.indices.length === 0 ? <EmptyState title="No index figures entered" hint="Add ASPI and S&P SL20 values under 'Enter data' (kind: index) from the CSE website or your broker." /> : (
          <div className="grid gap-4 sm:grid-cols-2">{s.indices.map((i: any) => (
            <div key={i.symbol} className="rounded-md border border-border p-3"><div className="text-xs text-muted">{i.symbol}</div>
              <div className="num text-xl font-semibold">{i.price.toLocaleString("en-LK")}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"><DataMode mode={i.data_mode} /><span>as of {fmtDateTime(i.as_of)}</span>{i.age_hours > 24 && <Badge tone="warn">{Math.round(i.age_hours / 24)}d old</Badge>}</div>
              {i.source && <div className="mt-1 text-xs text-muted">Source: {i.source}</div>}</div>))}</div>)}</CardBody></Card>
      <div className="grid gap-4 lg:grid-cols-3">{table("Top gainers", s.gainers)}{table("Top losers", s.losers)}{table("Most active (volume)", s.most_active.map((r: any) => ({ ...r, change_pct: r.change_pct })))}</div>
      <p className="text-xs text-muted">Entered turnover (stocks): {money(s.total_turnover, "LKR", 0)}</p>
    </div>
  );
}

function History() {
  const [sym, setSym] = React.useState("");
  const [pts, setPts] = React.useState<any[] | null>(null);
  const [err, setErr] = React.useState("");
  const go = async (s: string) => { setSym(s); if (!s) return setPts(null); try { setPts(await api(`/markets/history?symbol=${encodeURIComponent(s)}&days=3650`)); setErr(""); } catch (e) { setErr(errMsg(e)); } };
  return (
    <Card><CardHeader title="Historical chart" hint="Built from the quotes you entered for a symbol" />
      <CardBody className="space-y-3">
        <div className="max-w-xs"><Input aria-label="Symbol" placeholder="Symbol, e.g. ASPI" value={sym} onChange={(e) => void go(e.target.value)} /></div>
        {err && <ErrorState message={err} />}
        {pts && (pts.length < 2 ? <p className="text-sm text-muted">Enter at least two dated quotes for this symbol to see a chart.</p> : (
          <div className="h-64" role="img" aria-label={`Price history for ${sym}`}><ResponsiveContainer><LineChart data={pts.map((p) => ({ d: fmtDate(p.as_of), price: p.price }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="d" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} domain={["auto", "auto"]} width={60} />
            <Tooltip /><Line type="monotone" dataKey="price" stroke="hsl(var(--accent))" strokeWidth={2} dot={pts.length < 30} /></LineChart></ResponsiveContainer></div>))}
      </CardBody></Card>
  );
}

function Portfolio() {
  const [p, setP] = React.useState<any>(null);
  React.useEffect(() => { api("/markets/portfolio").then(setP).catch(() => setP({ positions: [] })); }, []);
  if (!p) return <Card><LoadingRows /></Card>;
  return (
    <Card><CardHeader title="Portfolio profit & loss" hint="Computed from your holdings and the quotes you entered" />
      <CardBody className="p-0">{p.positions.length === 0 ? <EmptyState title="No holdings" hint="Add holdings under 'Holdings'." /> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2">Symbol</th><th>Qty</th><th>Cost</th><th>Value</th><th>P&L</th><th className="pr-4">Basis</th></tr></thead>
          <tbody>{p.positions.map((x: any) => (<tr key={x.id} className="border-b border-border last:border-0"><td className="px-4 py-2 font-medium">{x.symbol}</td><td className="num">{x.quantity}</td><td className="num">{money(x.cost, "LKR", 0)}</td><td className="num">{money(x.value, "LKR", 0)}</td>
            <td className={`num ${x.pnl == null ? "" : x.pnl >= 0 ? "text-pos" : "text-neg"}`}>{x.pnl == null ? "—" : `${money(x.pnl, "LKR", 0)} (${x.pnl_pct}%)`}</td><td className="pr-4 text-xs text-muted">{x.valuation_basis} <DataMode mode={x.data_mode} /></td></tr>))}</tbody></table></div>)}
        <p className="px-4 py-3 text-xs text-muted">{p.note}</p></CardBody></Card>
  );
}

export default function Markets() {
  const { can } = useAuth();
  const [tab, setTab] = React.useState<"snapshot" | "data" | "watchlist" | "holdings" | "portfolio" | "history">("snapshot");
  return (
    <>
      <PageHeader title="CSE Market Centre" description="ASPI, S&P SL20, movers, watchlists, holdings and P&L. No live CSE feed is connected: figures are entered by you and clearly labelled." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "snapshot", label: "Market summary" }, { id: "data", label: "Enter data" }, { id: "watchlist", label: "Watchlist" }, ...(can("wealth") ? [{ id: "holdings" as const, label: "Holdings" }, { id: "portfolio" as const, label: "Portfolio P&L" }] : []), { id: "history", label: "Charts" }]} />
      {tab === "snapshot" && <div className="space-y-4"><div className="grid"><ReferenceRates /></div><Snapshot /></div>}
      {tab === "data" && <ResourcePage title="Market data entries" path="/market-quotes" fields={quoteFields()} canWrite={can("markets", "w")} itemLabel="quote"
        notice={<Notice>Company announcements and dividend information are not fetched automatically (no authorised feed). Record what you read from the CSE in Notes or the Document Vault.</Notice>} />}
      {tab === "watchlist" && <ResourcePage title="Watchlist" path="/watchlist" fields={watch} canWrite={can("markets", "w")} itemLabel="symbol" searchable={false} />}
      {tab === "holdings" && <ResourcePage title="Share holdings" path="/stock-holdings" fields={holdings} canWrite={can("wealth", "w")} itemLabel="holding" />}
      {tab === "portfolio" && <Portfolio />}
      {tab === "history" && <History />}
    </>
  );
}
