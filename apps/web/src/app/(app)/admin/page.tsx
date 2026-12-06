"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Input, Label, LoadingRows, Notice, PageHeader, Select, Tabs } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDateTime, titleCase } from "@/lib/format";

function Users() {
  const { me, can } = useAuth();
  const [users, setUsers] = React.useState<any[] | null>(null);
  const [companies, setCompanies] = React.useState<any[]>([]);
  const [f, setF] = React.useState({ email: "", full_name: "", role: "secretary", temporary_password: "" });
  const [err, setErr] = React.useState("");
  const [open, setOpen] = React.useState<string | null>(null);
  const load = React.useCallback(() => api("/users").then(setUsers).catch((e) => setErr(errMsg(e))), []);
  React.useEffect(() => { void load(); if (me?.role === "owner") api("/companies?limit=200").then(setCompanies).catch(() => {}); }, [load, me]);
  const create = async (e: React.FormEvent) => { e.preventDefault(); setErr(""); try { await api("/users", { method: "POST", body: f }); setF({ ...f, email: "", full_name: "", temporary_password: "" }); await load(); } catch (e2) { setErr(errMsg(e2)); } };
  const patch = async (id: string, body: object) => { try { await api(`/users/${id}`, { method: "PATCH", body }); await load(); } catch (e) { setErr(errMsg(e)); } };
  const setAccess = async (u: any, cid: string, on: boolean) => {
    const ids = on ? [...u.company_ids, cid] : u.company_ids.filter((x: string) => x !== cid);
    try { await api(`/users/${u.id}/company-access`, { method: "PUT", body: { company_ids: ids } }); await load(); } catch (e) { setErr(errMsg(e)); }
  };
  return (
    <div className="space-y-4">
      {can("users", "w") && (
        <Card><CardHeader title="Add a user" hint="They must change the temporary password at first sign-in" /><CardBody>
          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Add user">
            <div><Label htmlFor="u-name">Full name</Label><Input id="u-name" required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
            <div><Label htmlFor="u-email">Email</Label><Input id="u-email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div><Label htmlFor="u-role">Role</Label><Select id="u-role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="secretary">Private secretary</option><option value="accountant">Accountant</option><option value="admin">Administrator</option></Select></div>
            <div><Label htmlFor="u-pw" hint="12+ chars">Temporary password</Label><Input id="u-pw" type="password" required minLength={12} autoComplete="new-password" value={f.temporary_password} onChange={(e) => setF({ ...f, temporary_password: e.target.value })} /></div>
            <div className="sm:col-span-2 lg:col-span-4"><Button type="submit">Add user</Button></div></form></CardBody></Card>
      )}
      {err && <ErrorState message={err} />}
      <Card><CardHeader title="Users" />{!users ? <LoadingRows /> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2">Name</th><th>Email</th><th>Role</th><th>MFA</th><th>Status</th><th /></tr></thead>
          <tbody>{users.map((u) => (<React.Fragment key={u.id}><tr className="border-b border-border">
            <td className="px-4 py-2 font-medium">{u.full_name}</td><td>{u.email}</td><td><Badge>{titleCase(u.role)}</Badge></td><td>{u.mfa_enabled ? <Badge tone="pos">on</Badge> : <Badge tone="warn">off</Badge>}</td>
            <td>{u.is_active ? "Active" : <Badge tone="neg">Deactivated</Badge>}</td>
            <td className="whitespace-nowrap px-4 text-right">{u.role !== "owner" && u.id !== me?.id && can("users", "w") && (<>
              {me?.role === "owner" && u.role !== "admin" && <Button size="sm" variant="ghost" onClick={() => setOpen(open === u.id ? null : u.id)}>Companies</Button>}
              <Button size="sm" variant="ghost" onClick={() => void patch(u.id, { is_active: !u.is_active })}>{u.is_active ? "Deactivate" : "Reactivate"}</Button></>)}</td></tr>
            {open === u.id && <tr className="border-b border-border bg-bg/60"><td colSpan={6} className="px-4 py-3"><div className="mb-1 text-xs font-medium text-muted">Company access for {u.full_name}</div>
              {companies.length === 0 ? <p className="text-sm text-muted">No companies exist yet.</p> : <div className="flex flex-wrap gap-4">{companies.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={u.company_ids.includes(c.id)} onChange={(e) => void setAccess(u, c.id, e.target.checked)} />{c.name}</label>)}</div>}</td></tr>}</React.Fragment>))}</tbody></table></div>)}</Card>
      <Notice tone="neutral">Roles: <b>Owner</b> everything · <b>Private secretary</b> schedule, contacts, shared documents · <b>Accountant</b> read-only wealth, tax and business data for granted companies · <b>Administrator</b> users and audit log only, no financial or personal data.</Notice>
    </div>
  );
}

function Audit() {
  const [rows, setRows] = React.useState<any[] | null>(null);
  const [a, setA] = React.useState("");
  const [err, setErr] = React.useState("");
  const load = React.useCallback(() => api(`/audit?limit=200${a ? `&action=${encodeURIComponent(a)}` : ""}`).then(setRows).catch((e) => setErr(errMsg(e))), [a]);
  React.useEffect(() => { const h = setTimeout(() => void load(), 250); return () => clearTimeout(h); }, [load]);
  return (
    <Card><CardHeader title="Audit log" hint="Append-only record of sign-ins, changes, downloads and assistant actions" action={<Input aria-label="Filter by action prefix" placeholder="e.g. auth. or documents." value={a} onChange={(e) => setA(e.target.value)} className="w-48" />} />
      {err && <div className="p-4"><ErrorState message={err} /></div>}
      {!rows ? <LoadingRows /> : rows.length === 0 ? <EmptyState title="No entries" /> : (
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2">When</th><th>Action</th><th>Resource</th><th>User</th><th className="pr-4">IP</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-border last:border-0"><td className="num whitespace-nowrap px-4 py-2 text-muted">{fmtDateTime(r.created_at)}</td><td className="font-medium">{r.action}</td><td className="text-muted">{r.resource ?? "—"}</td><td className="font-mono text-xs text-muted">{r.user_id?.slice(0, 8) ?? "—"}</td><td className="pr-4 text-xs text-muted">{r.ip ?? "—"}</td></tr>)}</tbody></table></div>)}</Card>
  );
}

export default function Admin() {
  const { can } = useAuth();
  const [tab, setTab] = React.useState<"users" | "audit">(can("users") ? "users" : "audit");
  return (
    <>
      <PageHeader title="Administration" description="User management, access control and audit trail for your organisation." />
      <Tabs value={tab} onChange={setTab} tabs={[...(can("users") ? [{ id: "users" as const, label: "Users & access" }] : []), ...(can("audit") ? [{ id: "audit" as const, label: "Audit log" }] : [])]} />
      {tab === "users" && <Users />}{tab === "audit" && <Audit />}
    </>
  );
}
