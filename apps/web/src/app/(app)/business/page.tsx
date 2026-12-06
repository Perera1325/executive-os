"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { ResourcePage, type FieldDef } from "@/components/resource-page";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, LoadingRows, Notice, PageHeader, Select, Stat, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { money } from "@/lib/format";

const company = (id: string): FieldDef => ({ name: "company_id", label: "Company", type: "ref", refPath: "/companies", refLabel: "name", required: true, default: id, hideInTable: true });
const companyFields: FieldDef[] = [
  { name: "name", label: "Company name", required: true }, { name: "registration_no", label: "Registration no." }, { name: "tin", label: "TIN" },
  { name: "industry", label: "Industry" }, { name: "currency", label: "Currency", type: "select", required: true, default: "LKR", options: [{ value: "LKR", label: "LKR" }, { value: "USD", label: "USD" }] },
  { name: "branches", label: "Branches", type: "textarea", hideInTable: true },
];

function Overview({ id }: { id: string }) {
  const [s, setS] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => { setS(null); api(`/companies/${id}/summary`).then(setS).catch((e) => setErr(errMsg(e))); }, [id]);
  if (err) return <ErrorState message={err} />;
  if (!s) return <Card><LoadingRows /></Card>;
  const c = s.company.currency;
  return (
    <Card><CardHeader title={`${s.company.name} · performance`} hint={s.basis} />
      <CardBody><div className="grid grid-cols-2 gap-5 lg:grid-cols-4" data-testid="company-summary">
        <Stat label="Revenue (invoiced)" value={money(s.revenue_invoiced, c, 0)} /><Stat label="Expenditure (invoiced)" value={money(s.expenditure_invoiced, c, 0)} />
        <Stat label="Net" value={money(s.net_invoiced, c, 0)} tone={s.net_invoiced >= 0 ? "pos" : "neg"} /><Stat label="Receivables outstanding" value={money(s.receivables_outstanding, c, 0)} />
        <Stat label="Payables outstanding" value={money(s.payables_outstanding, c, 0)} /><Stat label="Headcount" value={s.headcount} /><Stat label="Monthly payroll" value={money(s.monthly_payroll, c, 0)} />
      </div></CardBody></Card>
  );
}

export default function Business() {
  const { can, me } = useAuth();
  const w = can("business", "w");
  const [companies, setCompanies] = React.useState<any[] | null>(null);
  const [cid, setCid] = React.useState("");
  const [tab, setTab] = React.useState<"overview" | "invoices" | "parties" | "employees" | "companies">("overview");
  const load = React.useCallback(() => api("/companies?limit=200").then((r: any[]) => { setCompanies(r); setCid((c) => c || r[0]?.id || ""); }).catch(() => setCompanies([])), []);
  React.useEffect(() => { void load(); }, [load]);

  const invoiceFields: FieldDef[] = [
    company(cid), { name: "number", label: "Invoice no.", required: true },
    { name: "direction", label: "Direction", type: "select", required: true, default: "receivable", options: [{ value: "receivable", label: "Receivable (revenue)" }, { value: "payable", label: "Payable (expenditure)" }] },
    { name: "party_id", label: "Customer / supplier", type: "ref", refPath: "/parties", refLabel: "name" },
    { name: "amount", label: "Amount", type: "money", required: true }, { name: "currency", label: "Currency", type: "select", required: true, default: "LKR", options: [{ value: "LKR", label: "LKR" }, { value: "USD", label: "USD" }] },
    { name: "issue_date", label: "Issued", type: "date", required: true }, { name: "due_date", label: "Due", type: "date" },
    { name: "status", label: "Status", type: "select", required: true, default: "draft", options: ["draft", "sent", "paid", "void"].map((v) => ({ value: v, label: v })) },
    { name: "approval_status", label: "Approval", type: "select", required: true, default: me?.role === "owner" ? "approved" : "pending", options: ["pending", "approved", "rejected"].map((v) => ({ value: v, label: v })),
      render: (v) => <Badge tone={v === "approved" ? "pos" : v === "rejected" ? "neg" : "warn"}>{v}</Badge> },
  ];
  const partyFields: FieldDef[] = [company(cid), { name: "kind", label: "Type", type: "select", required: true, default: "customer", options: [{ value: "customer", label: "Customer" }, { value: "supplier", label: "Supplier" }] },
    { name: "name", label: "Name", required: true }, { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone" }];
  const employeeFields: FieldDef[] = [company(cid), { name: "name", label: "Employee", required: true }, { name: "job_title", label: "Title" }, { name: "monthly_salary", label: "Monthly salary", type: "money" }, { name: "joined_on", label: "Joined", type: "date" }];

  if (companies === null) return <Card><LoadingRows /></Card>;
  const q = cid ? `&company_id=${cid}` : "";
  return (
    <>
      <PageHeader title="Business Management" description="Each company is a separate data space. Accountants and secretaries only see companies they are granted." />
      {companies.length > 0 && (
        <div className="mb-4 max-w-sm"><label htmlFor="co" className="mb-1 block text-xs font-medium text-muted">Company</label>
          <Select id="co" value={cid} onChange={(e) => setCid(e.target.value)}>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "overview", label: "Overview" }, { id: "invoices", label: "Invoices" }, { id: "parties", label: "Customers & suppliers" }, { id: "employees", label: "Employees & payroll" }, { id: "companies", label: "Companies" }]} />
      {tab === "companies" && <ResourcePage title="Companies" path="/companies" fields={companyFields} canWrite={me?.role === "owner"} itemLabel="company" onChange={() => void load()} />}
      {tab !== "companies" && !cid && <Card><EmptyState title="No company yet" hint={me?.role === "owner" ? "Create your first company under the Companies tab." : "Ask the owner to grant you access to a company."} action={me?.role === "owner" ? <Button size="sm" onClick={() => setTab("companies")}>Add a company</Button> : undefined} /></Card>}
      {cid && tab === "overview" && <Overview id={cid} />}
      {cid && tab === "invoices" && <ResourcePage key={cid} title="Invoices" path="/invoices" query={q} fields={invoiceFields} canWrite={w} itemLabel="invoice" initial={{ company_id: cid }}
        notice={<Notice tone="neutral">Only approved, non-void invoices count toward the company figures. The owner approves invoices created by others.</Notice>}
        rowActions={(r, reload) => me?.role === "owner" && r.approval_status === "pending" ? (
          <>{["approve", "reject"].map((d) => <Button key={d} size="sm" variant="outline" className="mr-1" onClick={async () => { await api(`/invoices/${r.id}/decision?decision=${d}`, { method: "POST" }); reload(); }}>{d === "approve" ? "Approve" : "Reject"}</Button>)}</>
        ) : null} />}
      {cid && tab === "parties" && <ResourcePage key={cid} title="Customers & suppliers" path="/parties" query={q} fields={partyFields} canWrite={w} itemLabel="party" initial={{ company_id: cid }} />}
      {cid && tab === "employees" && <ResourcePage key={cid} title="Employees & payroll records" path="/employees" query={q} fields={employeeFields} canWrite={w} itemLabel="employee" initial={{ company_id: cid }}
        notice={<Notice tone="neutral">Payroll here is a record of salaries. Statutory EPF/ETF/APIT computation and payment are not automated.</Notice>} />}
    </>
  );
}
