"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Input, Label, Notice, PageHeader, Stat, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDate, money, pct } from "@/lib/format";

function Estimator() {
  const [income, setIncome] = React.useState("3500000");
  const [r, setR] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  const go = async (e: React.FormEvent) => { e.preventDefault(); setErr(""); try { setR(await api("/tax/estimate", { method: "POST", body: { annual_income: Number(income) } })); } catch (e2) { setErr(errMsg(e2)); } };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader title="Individual income tax estimate" hint="Resident individual, progressive rates" /><CardBody>
        <form onSubmit={go} className="space-y-3" aria-label="Tax estimator">
          <div><Label htmlFor="inc">Annual assessable income (LKR)</Label><Input id="inc" type="number" min={0} required value={income} onChange={(e) => setIncome(e.target.value)} /></div>
          <Button type="submit">Estimate</Button>
        </form>{err && <div className="mt-3"><ErrorState message={err} /></div>}
        <p className="mt-4 text-xs text-muted">Employment-income APIT is computed monthly by your employer using IRD tables; this annual estimate ignores other reliefs, exemptions and special rates.</p></CardBody></Card>
      <Card><CardHeader title="Estimate" action={<Badge tone="warn">estimate, not a tax obligation</Badge>} /><CardBody>
        {!r ? <p className="text-sm text-muted">Enter income to estimate.</p> : (
          <div className="space-y-4" data-testid="tax-result">
            <div className="grid grid-cols-2 gap-4"><Stat label="Tax for the year" value={money(r.tax, "LKR", 0)} /><Stat label="Monthly equivalent" value={money(r.monthly_apit_equivalent, "LKR", 0)} />
              <Stat label="Taxable income" value={money(r.taxable_income, "LKR", 0)} sub={`after Rs. ${r.personal_relief.toLocaleString()} relief`} /><Stat label="Effective rate" value={pct(r.effective_rate * 100, 2)} /></div>
            <table className="w-full text-xs"><tbody>{r.breakdown.map((b: any, i: number) => <tr key={i} className="border-b border-border"><td className="py-1">{money(b.amount, "LKR", 0)} @ {(b.rate * 100).toFixed(0)}%</td><td className="num text-right">{money(b.tax, "LKR", 0)}</td></tr>)}</tbody></table>
            <Notice tone="neutral">Y/A {r.year_of_assessment}. Source: <a className="underline" target="_blank" rel="noopener noreferrer" href={r.source_url}>{r.source}</a> (checked {r.last_checked}). {r.caveat}</Notice>
          </div>)}</CardBody></Card>
    </div>
  );
}

const kinds = ["income", "apit", "vat", "wht", "payment", "other"].map((v) => ({ value: v, label: v.toUpperCase() === "INCOME" ? "Income tax" : v.toUpperCase() }));
const records: FieldDef[] = [
  { name: "kind", label: "Type", type: "select", required: true, options: kinds, default: "income" },
  { name: "period", label: "Period", required: true, hint: "e.g. 2025/26 or 2026-Q3" },
  { name: "amount", label: "Amount (LKR)", type: "money", required: true },
  { name: "status", label: "Status", type: "select", required: true, default: "estimate", options: [{ value: "estimate", label: "Estimate" }, { value: "verified", label: "Verified (IRD/assessment)" }, { value: "paid", label: "Paid" }],
    render: (v) => <Badge tone={v === "paid" ? "pos" : v === "verified" ? "accent" : "warn"}>{v}</Badge> },
  { name: "company_id", label: "Company", type: "ref", refPath: "/companies", refLabel: "name", hint: "blank = personal" },
  { name: "paid_on", label: "Paid on", type: "date" }, { name: "reference", label: "Payment ref", hideInTable: true },
  { name: "category", label: "Expense category", hideInTable: true }, { name: "notes", label: "Notes", type: "textarea", hideInTable: true },
];
const deadlines: FieldDef[] = [
  { name: "title", label: "Deadline", required: true },
  { name: "kind", label: "Type", type: "select", required: true, default: "other", options: ["income", "apit", "vat", "wht", "other"].map((v) => ({ value: v, label: v.toUpperCase() })) },
  { name: "due_date", label: "Due date", type: "date", required: true },
  { name: "is_verified", label: "Verified against IRD", type: "checkbox", render: (v) => v ? <Badge tone="pos">verified</Badge> : <Badge tone="warn">unverified</Badge> },
  { name: "source_url", label: "IRD source link", type: "url", hideInTable: true },
  { name: "status", label: "Status", type: "select", required: true, default: "upcoming", options: [{ value: "upcoming", label: "Upcoming" }, { value: "done", label: "Done" }] },
];

export default function Tax() {
  const { can } = useAuth();
  const w = can("tax", "w");
  const [tab, setTab] = React.useState<"est" | "rec" | "dl" | "info">("est");
  return (
    <>
      <PageHeader title="Tax & Compliance" description="Estimates, records and deadlines. Executive OS never files returns or makes payments." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "est", label: "Estimator" }, { id: "rec", label: "Tax records" }, { id: "dl", label: "Deadlines" }, { id: "info", label: "Guidance" }]} />
      {tab === "est" && <Estimator />}
      {tab === "rec" && <ResourcePage title="Tax records" path="/tax-records" fields={records} canWrite={w} itemLabel="record"
        notice={<Notice tone="neutral">Mark a record <b>Verified</b> only once it matches an IRD assessment or receipt. Income, APIT/PAYE, VAT and withholding records are all kept here; attach supporting files in the Document Vault (category: Tax).</Notice>} />}
      {tab === "dl" && <ResourcePage title="Tax deadlines" path="/tax-deadlines" fields={deadlines} canWrite={w} itemLabel="deadline"
        notice={<Notice>No deadlines are pre-filled. Add dates from the IRD and tick "Verified" once you have checked the official source; unverified dates are flagged everywhere they appear.</Notice>} />}
      {tab === "info" && (
        <Card><CardHeader title="How this module works" /><CardBody className="space-y-2 text-sm">
          <p>Your personal TIN is held with your documents; company TINs are on each company profile (Businesses). Accountants can be given access to specific companies by an administrator or the owner (Administration → Users).</p>
          <p>Estimates use rates from the Inland Revenue Act as amended (Y/A 2025/26) and show the source and date checked. Tax filing and payment are done through IRD's own channels; there is no authorised IRD integration yet.</p>
          <p className="text-muted">Planned: IRD e-service integration (pending authorisation), accountant document requests, VAT return preparation.</p>
          <p className="text-xs text-muted">Last deadline view: {fmtDate(new Date().toISOString())}</p></CardBody></Card>
      )}
    </>
  );
}
