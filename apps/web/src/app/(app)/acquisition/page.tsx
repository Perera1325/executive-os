"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Input, Label, LoadingRows, Notice, PageHeader, Stat, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { money } from "@/lib/format";

const opp: FieldDef[] = [
  { name: "title", label: "Opportunity", required: true },
  { name: "kind", label: "Type", type: "select", required: true, default: "business", options: ["business", "franchise", "property", "investment"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) },
  { name: "stage", label: "Stage", type: "select", required: true, default: "lead", options: ["lead", "contacted", "due_diligence", "offer", "closed", "dropped"].map((v) => ({ value: v, label: v.replace("_", " ") })) },
  { name: "listing_status", label: "Listing status", type: "select", required: true, default: "unverified", options: [{ value: "sample", label: "Sample (illustrative)" }, { value: "unverified", label: "Unverified lead" }, { value: "verified", label: "Verified" }],
    render: (v) => <Badge tone={v === "verified" ? "pos" : v === "sample" ? "neutral" : "warn"}>{v}</Badge> },
  { name: "asking_price", label: "Asking price (LKR)", type: "money" }, { name: "location", label: "Location" },
  { name: "seller_contact_id", label: "Seller contact", type: "ref", refPath: "/contacts", refLabel: "name", hideInTable: true },
  { name: "source_url", label: "Source link", type: "url", hideInTable: true }, { name: "notes", label: "Notes", type: "textarea", hideInTable: true },
];

function Valuation() {
  const [f, setF] = React.useState({ annual_earnings: "20000000", net_assets: "50000000", multiple_low: "3", multiple_mid: "4", multiple_high: "5" });
  const [r, setR] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const go = async (e: React.FormEvent) => { e.preventDefault(); setErr(""); try { setR(await api("/acquisition/valuation", { method: "POST", body: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v)])) })); } catch (e2) { setErr(errMsg(e2)); } };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader title="Valuation calculator" hint="Earnings multiple and asset-based" /><CardBody>
        <form onSubmit={go} className="grid gap-3 sm:grid-cols-2" aria-label="Valuation calculator">
          <div><Label htmlFor="e">Annual earnings (LKR)</Label><Input id="e" type="number" required value={f.annual_earnings} onChange={set("annual_earnings")} /></div>
          <div><Label htmlFor="n">Net assets (LKR)</Label><Input id="n" type="number" required value={f.net_assets} onChange={set("net_assets")} /></div>
          {(["multiple_low", "multiple_mid", "multiple_high"] as const).map((k) => <div key={k}><Label htmlFor={k}>{k.split("_")[1][0].toUpperCase() + k.split("_")[1].slice(1)} multiple (×)</Label><Input id={k} type="number" step="0.1" min={0.1} required value={f[k]} onChange={set(k)} /></div>)}
          <div className="sm:col-span-2"><Button type="submit">Calculate</Button></div></form>{err && <div className="mt-3"><ErrorState message={err} /></div>}</CardBody></Card>
      <Card><CardHeader title="Indicative value" action={<Badge tone="warn">estimate</Badge>} /><CardBody>
        {!r ? <p className="text-sm text-muted">Enter inputs to calculate.</p> : <div className="space-y-4" data-testid="valuation-result"><div className="grid grid-cols-3 gap-3"><Stat label="Low" value={money(r.earnings_multiple.low, "LKR", 0)} /><Stat label="Mid" value={money(r.earnings_multiple.mid, "LKR", 0)} /><Stat label="High" value={money(r.earnings_multiple.high, "LKR", 0)} /></div>
          <Stat label="Asset-based (net assets)" value={money(r.asset_based, "LKR", 0)} /><Notice tone="neutral">{r.note}</Notice></div>}</CardBody></Card>
    </div>
  );
}

function DueDiligence() {
  const [d, setD] = React.useState<any[] | null>(null);
  const [done, setDone] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => { api("/acquisition/due-diligence").then(setD).catch(() => setD([])); try { setDone(JSON.parse(localStorage.getItem("eos-dd") ?? "{}")); } catch { /* ignore */ } }, []);
  const toggle = (k: string) => setDone((s) => { const n = { ...s, [k]: !s[k] }; try { localStorage.setItem("eos-dd", JSON.stringify(n)); } catch { /* ignore */ } return n; });
  if (!d) return <Card><LoadingRows /></Card>;
  return <div className="grid gap-4 md:grid-cols-2">{d.map((g) => <Card key={g.area}><CardHeader title={g.area} /><CardBody className="space-y-2">{g.items.map((i: string) => <label key={i} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!done[g.area + i]} onChange={() => toggle(g.area + i)} />{i}</label>)}</CardBody></Card>)}
    <p className="text-xs text-muted md:col-span-2">Checklist progress is saved in this browser only.</p></div>;
}

export default function Acquisition() {
  const { can } = useAuth();
  const [tab, setTab] = React.useState<"pipeline" | "valuation" | "dd">("pipeline");
  return (
    <>
      <PageHeader title="Business Acquisition Centre" description="Track opportunities you source, value them, and run due diligence." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "pipeline", label: "Pipeline" }, { id: "valuation", label: "Valuation" }, { id: "dd", label: "Due diligence" }]} />
      {tab === "pipeline" && <ResourcePage title="Acquisition pipeline" path="/opportunities" fields={opp} canWrite={can("acquisition", "w")} itemLabel="opportunity"
        empty={{ title: "No opportunities yet", hint: "Executive OS does not publish business listings. Add opportunities you find, and mark each as sample, unverified or verified." }}
        notice={<Notice>Listings are only what you enter. Treat "unverified" leads as claims until you have checked them. Keep confidential deal documents in the Document Vault with owner-only access.</Notice>} />}
      {tab === "valuation" && <Valuation />}
      {tab === "dd" && <DueDiligence />}
    </>
  );
}
