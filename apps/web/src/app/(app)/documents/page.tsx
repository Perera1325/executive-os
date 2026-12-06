"use client";
import { Download, Trash2, Upload } from "lucide-react";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Input, Label, LoadingRows, Notice, PageHeader, Select } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { daysUntil, fmtDate, titleCase } from "@/lib/format";

const CATS = ["contract", "financial_statement", "tax", "legal", "investment_report", "personal", "other"];
type Doc = { id: string; name: string; category: string; tags: string | null; size_bytes: number; expires_on: string | null; allowed_roles: string[]; company_id: string | null; created_at: string };

export default function Documents() {
  const { me, can } = useAuth();
  const w = can("documents", "w");
  const [docs, setDocs] = React.useState<Doc[] | null>(null);
  const [companies, setCompanies] = React.useState<{ id: string; name: string }[]>([]);
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState("");
  const [err, setErr] = React.useState("");
  const [up, setUp] = React.useState<{ category: string; tags: string; expires_on: string; company_id: string; roles: string[] }>({ category: "other", tags: "", expires_on: "", company_id: "", roles: [] });
  const [busy, setBusy] = React.useState(false);
  const [armed, setArmed] = React.useState("");
  const fileRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(async () => {
    try { setErr(""); setDocs(await api(`/documents?limit=200${q ? `&q=${encodeURIComponent(q)}` : ""}${cat ? `&category=${cat}` : ""}`)); } catch (e) { setErr(errMsg(e)); setDocs([]); }
  }, [q, cat]);
  React.useEffect(() => { const h = setTimeout(() => void load(), 200); return () => clearTimeout(h); }, [load]);
  React.useEffect(() => { if (can("business")) api("/companies?limit=200").then(setCompanies).catch(() => {}); }, [can]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return setErr("Choose a file first");
    setBusy(true); setErr("");
    const fd = new FormData();
    fd.append("file", file); fd.append("category", up.category);
    if (up.tags) fd.append("tags", up.tags);
    if (up.expires_on) fd.append("expires_on", up.expires_on);
    if (up.company_id) fd.append("company_id", up.company_id);
    fd.append("allowed_roles", ["owner", ...up.roles].join(","));
    try { await api("/documents", { method: "POST", form: fd }); if (fileRef.current) fileRef.current.value = ""; await load(); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed(""), 4000); return; }
    try { await api(`/documents/${id}`, { method: "DELETE" }); setArmed(""); await load(); } catch (e) { setErr(errMsg(e)); }
  };
  const shareable = ["secretary", "accountant"].filter((r) => me?.role === "owner" || r === me?.role);

  return (
    <>
      <PageHeader title="Private Document Vault" description="PDF, Word, Excel and images. Access is per role; every download and deletion is written to the audit log." />
      {w && (
        <Card className="mb-4"><CardHeader title="Upload" hint="Max 20 MB · PDF, DOCX, XLSX, PNG, JPG · content is checked against the file type" />
          <CardBody><form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Upload document">
            <div className="sm:col-span-2 lg:col-span-1"><Label htmlFor="file">File</Label><input id="file" ref={fileRef} type="file" required accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg" className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5" /></div>
            <div><Label htmlFor="cat">Category</Label><Select id="cat" value={up.category} onChange={(e) => setUp({ ...up, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></div>
            <div><Label htmlFor="tags">Tags</Label><Input id="tags" value={up.tags} maxLength={300} onChange={(e) => setUp({ ...up, tags: e.target.value })} placeholder="lease, colombo" /></div>
            <div><Label htmlFor="exp">Expires on</Label><Input id="exp" type="date" value={up.expires_on} onChange={(e) => setUp({ ...up, expires_on: e.target.value })} /></div>
            {companies.length > 0 && <div><Label htmlFor="co">Company</Label><Select id="co" value={up.company_id} onChange={(e) => setUp({ ...up, company_id: e.target.value })}><option value="">— none —</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>}
            <fieldset><legend className="mb-1 text-xs font-medium text-muted">Who can open it</legend><div className="flex flex-wrap gap-3 text-sm"><label className="flex items-center gap-1.5 opacity-70"><input type="checkbox" checked disabled />Owner</label>
              {shareable.map((r) => <label key={r} className="flex items-center gap-1.5"><input type="checkbox" checked={up.roles.includes(r)} onChange={(e) => setUp({ ...up, roles: e.target.checked ? [...up.roles, r] : up.roles.filter((x) => x !== r) })} />{titleCase(r)}</label>)}</div></fieldset>
            <div className="flex items-end"><Button type="submit" disabled={busy}><Upload className="h-4 w-4" />{busy ? "Uploading…" : "Upload"}</Button></div>
          </form></CardBody></Card>
      )}
      <Card>
        <CardHeader title="Documents" action={<div className="flex gap-2"><Input aria-label="Search documents" placeholder="Search name or tag…" value={q} onChange={(e) => setQ(e.target.value)} className="w-48" />
          <Select aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value)} className="w-40"><option value="">All categories</option>{CATS.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></div>} />
        {err && <div className="p-4"><ErrorState message={err} retry={() => void load()} /></div>}
        {docs === null ? <LoadingRows /> : docs.length === 0 ? <EmptyState title="No documents" hint="Uploaded documents you are allowed to see appear here." /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2">Name</th><th>Category</th><th>Access</th><th>Expires</th><th>Size</th><th /></tr></thead>
            <tbody>{docs.map((d) => <tr key={d.id} className="border-b border-border last:border-0"><td className="px-4 py-2"><div className="font-medium">{d.name}</div>{d.tags && <div className="text-xs text-muted">{d.tags}</div>}</td><td><Badge>{titleCase(d.category)}</Badge></td>
              <td className="text-xs text-muted">{d.allowed_roles.join(", ")}</td>
              <td>{d.expires_on ? <span className="flex items-center gap-2">{fmtDate(d.expires_on)}{daysUntil(d.expires_on) <= 30 && <Badge tone={daysUntil(d.expires_on) < 0 ? "neg" : "warn"}>{daysUntil(d.expires_on) < 0 ? "expired" : `${daysUntil(d.expires_on)}d`}</Badge>}</span> : "—"}</td>
              <td className="num text-xs text-muted">{(d.size_bytes / 1024).toFixed(0)} KB</td>
              <td className="whitespace-nowrap px-4 text-right"><a href={`/api/v1/documents/${d.id}/download`} aria-label={`Download ${d.name}`}><Button size="icon" variant="ghost" tabIndex={-1}><Download className="h-4 w-4" /></Button></a>
                {w && <Button size="sm" variant={armed === d.id ? "danger" : "ghost"} aria-label={`Delete ${d.name}`} onClick={() => void remove(d.id)}><Trash2 className="h-4 w-4" />{armed === d.id && "Confirm?"}</Button>}</td></tr>)}</tbody></table></div>
        )}
      </Card>
      <div className="mt-4"><Notice tone="neutral">Files are stored on the server's private storage and are never publicly addressable. Encryption at rest depends on the storage volume or bucket you deploy on (see SECURITY.md). Content search and AI summaries of file contents are not enabled yet.</Notice></div>
    </>
  );
}
