"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Input, Label, Notice, PageHeader, Select, Stat, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { daysUntil, fmtDate, money } from "@/lib/format";

const TENURES = [1, 3, 6, 12, 18, 24, 36, 48, 60];
const tenureOpts = TENURES.map((m) => ({ value: String(m), label: `${m} months` }));

function Calculator() {
  const [f, setF] = React.useState({ principal: "1000000", rate_pct: "9", tenure_months: "12", payout: "maturity", monthly_rate_pct: "", ait: false });
  const [r, setR] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr("");
    try {
      setR(await api("/fd/calculate", { method: "POST", body: {
        principal: Number(f.principal), rate_pct: Number(f.rate_pct), tenure_months: Number(f.tenure_months), payout: f.payout,
        monthly_rate_pct: f.monthly_rate_pct ? Number(f.monthly_rate_pct) : null, ait_pct: f.ait ? 10 : 0 } }));
    } catch (e2) { setErr(errMsg(e2)); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader title="Maturity & interest calculator" />
        <CardBody>
          <form onSubmit={go} className="grid gap-3 sm:grid-cols-2" aria-label="FD calculator">
            <div><Label htmlFor="principal">Deposit (LKR)</Label><Input id="principal" type="number" min={0} required value={f.principal} onChange={set("principal")} /></div>
            <div><Label htmlFor="rate">Rate % p.a.</Label><Input id="rate" type="number" step="0.001" min={0} required value={f.rate_pct} onChange={set("rate_pct")} /></div>
            <div><Label htmlFor="tenure">Tenure</Label><Select id="tenure" value={f.tenure_months} onChange={set("tenure_months")}>{tenureOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>
            <div><Label htmlFor="payout">Interest paid</Label><Select id="payout" value={f.payout} onChange={set("payout")}><option value="maturity">At maturity</option><option value="monthly">Monthly</option></Select></div>
            {f.payout === "monthly" && <div><Label htmlFor="mrate" hint="if different">Monthly-option rate %</Label><Input id="mrate" type="number" step="0.001" value={f.monthly_rate_pct} onChange={set("monthly_rate_pct")} /></div>}
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.ait} onChange={(e) => setF((s) => ({ ...s, ait: e.target.checked }))} />Deduct 10% AIT (withholding tax on interest)</label>
            <div className="sm:col-span-2"><Button type="submit">Calculate</Button></div>
          </form>
          {err && <div className="mt-3"><ErrorState message={err} /></div>}
        </CardBody></Card>
      <Card><CardHeader title="Result" hint="Estimate only" />
        <CardBody>{!r ? <p className="text-sm text-muted">Enter details and calculate.</p> : (
          <div className="space-y-4" data-testid="fd-result">
            <div className="grid grid-cols-2 gap-4">
              <Stat label="Gross interest" value={money(r.gross_interest)} />
              <Stat label={r.ait_pct ? "Net interest (after AIT)" : "Net interest"} value={money(r.net_interest)} tone="pos" />
              <Stat label="Maturity value" value={money(r.ait_pct ? r.maturity_value_net_of_ait : r.maturity_value_gross)} />
              {r.monthly_gross_interest != null && <Stat label="Monthly interest (gross)" value={money(r.monthly_gross_interest)} />}
            </div>
            <Notice tone="neutral">{r.assumptions}</Notice>
          </div>)}</CardBody></Card>
    </div>
  );
}

function Compare() {
  const [f, setF] = React.useState({ amount: "1000000", tenure_months: "12", payout: "maturity", ait: true });
  const [r, setR] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  const go = async (e?: React.FormEvent) => {
    e?.preventDefault(); setErr("");
    try { setR(await api(`/fd/compare?amount=${f.amount}&tenure_months=${f.tenure_months}&payout=${f.payout}&ait_pct=${f.ait ? 10 : 0}`)); } catch (e2) { setErr(errMsg(e2)); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { void go(); }, []);
  return (
    <Card><CardHeader title="Compare bank rates" hint="Only rates entered under 'Rates', each with its source and verification date" />
      <CardBody className="space-y-4">
        <form onSubmit={go} className="flex flex-wrap items-end gap-3" aria-label="Compare FD rates">
          <div><Label htmlFor="c-amt">Amount (LKR)</Label><Input id="c-amt" type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className="w-40" /></div>
          <div><Label htmlFor="c-ten">Tenure</Label><Select id="c-ten" value={f.tenure_months} onChange={(e) => setF({ ...f, tenure_months: e.target.value })}>{tenureOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></div>
          <div><Label htmlFor="c-pay">Interest</Label><Select id="c-pay" value={f.payout} onChange={(e) => setF({ ...f, payout: e.target.value })}><option value="maturity">At maturity</option><option value="monthly">Monthly</option></Select></div>
          <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" checked={f.ait} onChange={(e) => setF({ ...f, ait: e.target.checked })} />After 10% AIT</label>
          <Button type="submit">Compare</Button>
        </form>
        {err && <ErrorState message={err} />}
        {r && (r.results.length === 0 ? (
          <EmptyState title="No rates to compare" hint="Add bank rates under the Rates tab (with the bank's source link and the date you checked). Executive OS does not ship rates, so none are shown until you enter them." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="fd-compare">
            <thead><tr className="border-b border-border text-left text-xs text-muted"><th className="py-2 pr-3">Bank</th><th className="pr-3">Rate</th><th className="pr-3">Net interest</th><th className="pr-3">Maturity</th><th className="pr-3">Verified</th><th>Source</th></tr></thead>
            <tbody>{r.results.map((x: any) => (
              <tr key={x.bank + x.verified_at} className="border-b border-border last:border-0">
                <td className="py-2 pr-3 font-medium">{x.bank}</td><td className="num pr-3">{x.rate_pct_used}%</td>
                <td className="num pr-3">{money(x.net_interest, "LKR", 0)}</td>
                <td className="num pr-3">{money(f.ait ? x.maturity_value_net_of_ait : x.maturity_value_gross, "LKR", 0)}</td>
                <td className="pr-3">{fmtDate(x.verified_at)} {x.stale && <Badge tone="warn">stale</Badge>}</td>
                <td><a className="text-accent underline" href={x.source_url} target="_blank" rel="noopener noreferrer">link</a></td></tr>))}</tbody></table></div>
        ))}
        {r && <p className="text-xs text-muted">{r.note}</p>}
      </CardBody></Card>
  );
}

const rateFields: FieldDef[] = [
  { name: "bank", label: "Bank", required: true },
  { name: "bank_type", label: "Type", type: "select", required: true, default: "licensed_commercial_bank", options: [
    { value: "licensed_commercial_bank", label: "Licensed commercial bank" }, { value: "licensed_specialised_bank", label: "Licensed specialised bank" }, { value: "finance_company", label: "Finance company" }] },
  { name: "tenure_months", label: "Tenure", type: "select", required: true, options: tenureOpts, default: "12" },
  { name: "rate_pct", label: "Rate % p.a. (at maturity)", type: "percent", required: true },
  { name: "monthly_rate_pct", label: "Monthly-option rate %", type: "percent" },
  { name: "min_deposit", label: "Minimum deposit", type: "money" },
  { name: "source_url", label: "Source link", type: "url", required: true, hint: "bank's rate page or circular" },
  { name: "verified_at", label: "Verified on", type: "datetime", required: true, render: (v) => fmtDate(v) },
];
const fdFields: FieldDef[] = [
  { name: "bank", label: "Bank", required: true }, { name: "principal", label: "Principal", type: "money", required: true },
  { name: "rate_pct", label: "Rate % p.a.", type: "percent", required: true }, { name: "start_date", label: "Start date", type: "date", required: true },
  { name: "tenure_months", label: "Tenure (months)", type: "number", required: true, min: 1 },
  { name: "payout", label: "Interest paid", type: "select", required: true, default: "maturity", options: [{ value: "maturity", label: "At maturity" }, { value: "monthly", label: "Monthly" }] },
  { name: "auto_renew", label: "Auto-renew", type: "checkbox", hideInTable: true },
  { name: "currency", label: "Currency", type: "select", required: true, default: "LKR", options: [{ value: "LKR", label: "LKR" }, { value: "USD", label: "USD" }] },
  { name: "note", label: "Note (never an account number)", hideInTable: true },
];

function Maturities() {
  const [rows, setRows] = React.useState<any[] | null>(null);
  React.useEffect(() => { api("/wealth/report").then((r) => setRows(r.fixed_deposits)).catch(() => setRows([])); }, []);
  if (!rows?.length) return null;
  return <Card className="mb-4"><CardHeader title="Maturity schedule" hint="Reminders appear on your dashboard 90 days ahead" />
    <CardBody>{rows.slice(0, 6).map((f) => <div key={f.id} className="flex items-center justify-between py-1 text-sm"><span>{f.bank} · {money(f.principal, f.currency, 0)}</span>
      <span className="flex items-center gap-2 text-muted">{fmtDate(f.maturity_date)} <Badge tone={f.days_to_maturity < 0 ? "neutral" : f.days_to_maturity <= 30 ? "warn" : "neutral"}>{f.days_to_maturity < 0 ? "matured" : `${f.days_to_maturity}d`}</Badge></span></div>)}</CardBody></Card>;
}

export default function FixedDeposits() {
  const { can } = useAuth();
  const [tab, setTab] = React.useState<"calc" | "compare" | "rates" | "mine">("calc");
  void daysUntil;
  return (
    <>
      <PageHeader title="Fixed Deposit Intelligence" description="Compare Sri Lankan bank FD rates you have recorded, estimate returns, and track your maturities." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "calc", label: "Calculator" }, { id: "compare", label: "Compare" }, { id: "rates", label: "Rates" }, ...(can("wealth") ? [{ id: "mine" as const, label: "My deposits" }] : [])]} />
      {tab === "calc" && <Calculator />}
      {tab === "compare" && <Compare />}
      {tab === "rates" && <ResourcePage title="Bank FD rates" path="/fd-rates" fields={rateFields} canWrite={can("fd_rates", "w")} itemLabel="rate"
        notice={<Notice>No rates are bundled. Enter each rate from the bank's own published source and the date you checked it, so comparisons are traceable. Rates older than 30 days are flagged stale.</Notice>} />}
      {tab === "mine" && <><Maturities /><ResourcePage title="My fixed deposits" path="/fixed-deposits" fields={fdFields} canWrite={can("wealth", "w")} itemLabel="deposit" /></>}
    </>
  );
}
