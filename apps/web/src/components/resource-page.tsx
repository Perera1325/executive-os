"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { api, errMsg } from "@/lib/api";
import { fmtDate, fmtDateTime, fromColomboInput, money, titleCase, toColomboInput } from "@/lib/format";
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Input, Label, LoadingRows, Notice, Select, Textarea } from "./ui";

type Opt = { value: string; label: string };
export type FieldDef = {
  name: string; label: string; required?: boolean; hint?: string; hideInTable?: boolean; wide?: boolean; step?: string; min?: number;
  type?: "text" | "number" | "money" | "date" | "datetime" | "select" | "checkbox" | "textarea" | "email" | "url" | "ref" | "percent";
  options?: Opt[]; default?: unknown; refPath?: string; refLabel?: string; refFilter?: (row: Record<string, any>) => boolean;
  render?: (v: any, row: Record<string, any>) => React.ReactNode;
};
type Row = Record<string, any>;

export function ResourcePage(props: {
  title: string; path: string; fields: FieldDef[]; canWrite: boolean; itemLabel?: string; description?: string; query?: string;
  searchable?: boolean; empty?: { title: string; hint?: string }; notice?: React.ReactNode; onChange?: () => void; initial?: Row;
  rowActions?: (row: Row, reload: () => void) => React.ReactNode; rowFilter?: (row: Row) => boolean;
}) {
  const { title, path, fields, canWrite, itemLabel = "item", description, query = "", searchable = true, empty, notice, onChange, rowActions, rowFilter } = props;
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [error, setError] = React.useState("");
  const [q, setQ] = React.useState("");
  const [editing, setEditing] = React.useState<Row | "new" | null>(null);
  const [refs, setRefs] = React.useState<Record<string, Row[]>>({});
  const [armed, setArmed] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError("");
    try {
      const sep = path.includes("?") ? "&" : "?";
      setRows(await api<Row[]>(`${path}${sep}limit=200${q ? `&q=${encodeURIComponent(q)}` : ""}${query}`));
    } catch (e) { setError(errMsg(e)); setRows([]); }
  }, [path, q, query]);

  React.useEffect(() => { const h = setTimeout(() => void load(), q ? 250 : 0); return () => clearTimeout(h); }, [load, q]);
  React.useEffect(() => {
    const paths = Array.from(new Set(fields.filter((f) => f.type === "ref" && f.refPath).map((f) => f.refPath!)));
    paths.forEach((p) => api<Row[]>(`${p}?limit=200`).then((r) => setRefs((s) => ({ ...s, [p]: r }))).catch(() => {}));
  }, [fields]);

  const refLabel = (f: FieldDef, id: string | null) => {
    if (!id) return "—";
    const r = refs[f.refPath!]?.find((x) => x.id === id);
    return r ? String(r[f.refLabel ?? "name"]) : "…";
  };

  const cell = (f: FieldDef, row: Row): React.ReactNode => {
    const v = row[f.name];
    if (f.render) return f.render(v, row);
    if (v === null || v === undefined || v === "") return <span className="text-muted">—</span>;
    switch (f.type) {
      case "money": return <span className="num">{money(Number(v), row.currency ?? "LKR")}</span>;
      case "percent": return <span className="num">{Number(v).toFixed(2)}%</span>;
      case "number": return <span className="num">{Number(v).toLocaleString("en-LK")}</span>;
      case "date": return fmtDate(v);
      case "datetime": return fmtDateTime(v);
      case "checkbox": return v ? "Yes" : "No";
      case "ref": return refLabel(f, v);
      case "select": return <Badge>{f.options?.find((o) => o.value === v)?.label ?? titleCase(String(v))}</Badge>;
      default: return <span className="line-clamp-2">{String(v)}</span>;
    }
  };

  const remove = async (id: string) => {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? null : a)), 4000); return; }
    try { await api(`${path.split("?")[0]}/${id}`, { method: "DELETE" }); setArmed(null); await load(); onChange?.(); } catch (e) { setError(errMsg(e)); }
  };

  return (
    <Card>
      <CardHeader title={title} hint={description}
        action={canWrite && <Button size="sm" onClick={() => setEditing("new")}><Plus className="h-3.5 w-3.5" />Add {itemLabel}</Button>} />
      {notice && <div className="px-4 pt-3">{notice}</div>}
      {searchable && (
        <div className="px-4 pt-3">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${title.toLowerCase()}…`} aria-label={`Search ${title}`} className="max-w-xs" />
        </div>
      )}
      {error && <div className="p-4"><ErrorState message={error} retry={() => void load()} /></div>}
      {rows === null ? <LoadingRows /> : (rowFilter ? rows.filter(rowFilter) : rows).length === 0 && !error ? (
        <EmptyState title={empty?.title ?? `No ${title.toLowerCase()} yet`} hint={empty?.hint} />
      ) : rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                {fields.filter((f) => !f.hideInTable).map((f) => <th key={f.name} className="whitespace-nowrap px-4 py-2 font-medium">{f.label}</th>)}
                {(canWrite || rowActions) && <th className="px-4 py-2"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {(rowFilter ? rows.filter(rowFilter) : rows).map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0 hover:bg-bg/60">
                  {fields.filter((f) => !f.hideInTable).map((f) => <td key={f.name} className="px-4 py-2 align-top">{cell(f, r)}</td>)}
                  {(canWrite || rowActions) && (
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      {rowActions?.(r, () => void load())}
                      {canWrite && (
                        <>
                          <Button size="icon" variant="ghost" aria-label={`Edit ${itemLabel}`} onClick={() => setEditing(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant={armed === r.id ? "danger" : "ghost"} aria-label={`Delete ${itemLabel}`} onClick={() => void remove(r.id)}>
                            <Trash2 className="h-3.5 w-3.5" />{armed === r.id && "Confirm?"}
                          </Button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <FormPanel key={editing === "new" ? "new" : editing.id} title={editing === "new" ? `Add ${itemLabel}` : `Edit ${itemLabel}`}
          fields={fields} refs={refs} row={editing === "new" ? { ...props.initial } : editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (payload) => {
            const base = path.split("?")[0];
            if (editing === "new") await api(base, { method: "POST", body: payload });
            else await api(`${base}/${editing.id}`, { method: "PATCH", body: payload });
            setEditing(null); await load(); onChange?.();
          }} />
      )}
    </Card>
  );
}

function initialValue(f: FieldDef, row: Row): string | boolean {
  const v = row[f.name];
  if (f.type === "checkbox") return v ?? (f.default as boolean) ?? false;
  if (v === null || v === undefined) return f.default !== undefined ? String(f.default) : "";
  if (f.type === "datetime") return toColomboInput(v);
  return String(v);
}

function FormPanel({ title, fields, refs, row, onCancel, onSubmit }: {
  title: string; fields: FieldDef[]; refs: Record<string, Row[]>; row: Row; onCancel: () => void; onSubmit: (p: Row) => Promise<void>;
}) {
  const [vals, setVals] = React.useState<Record<string, string | boolean>>(() => Object.fromEntries(fields.map((f) => [f.name, initialValue(f, row)])));
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const set = (n: string, v: string | boolean) => setVals((s) => ({ ...s, [n]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    const payload: Row = {};
    for (const f of fields) {
      const v = vals[f.name];
      if (f.type === "checkbox") { payload[f.name] = !!v; continue; }
      if (v === "" || v === undefined) { payload[f.name] = null; continue; }
      if (f.type === "number" || f.type === "money" || f.type === "percent") payload[f.name] = Number(v);
      else if (f.type === "datetime") payload[f.name] = fromColomboInput(String(v));
      else payload[f.name] = v;
    }
    try { await onSubmit(payload); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  };

  return (
    <div className="border-t border-border bg-bg/50">
      <form onSubmit={submit} className="p-4" aria-label={title}>
        <h3 className="mb-3 text-sm font-semibold">{title}</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((f) => {
            const id = `f-${f.name}`;
            const common = { id, name: f.name, required: f.required, "aria-required": f.required };
            return (
              <div key={f.name} className={f.wide || f.type === "textarea" ? "sm:col-span-2 lg:col-span-3" : ""}>
                {f.type !== "checkbox" && <Label htmlFor={id} hint={f.hint}>{f.label}{f.required && " *"}</Label>}
                {f.type === "select" ? (
                  <Select {...common} value={String(vals[f.name])} onChange={(e) => set(f.name, e.target.value)}>
                    {!f.required && <option value="">—</option>}
                    {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                ) : f.type === "ref" ? (
                  <Select {...common} value={String(vals[f.name])} onChange={(e) => set(f.name, e.target.value)}>
                    <option value="">{f.required ? "Select…" : "—"}</option>
                    {(refs[f.refPath!] ?? []).filter((r) => !f.refFilter || f.refFilter(r)).map((r) => <option key={r.id} value={r.id}>{String(r[f.refLabel ?? "name"])}</option>)}
                  </Select>
                ) : f.type === "textarea" ? (
                  <Textarea {...common} value={String(vals[f.name])} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === "checkbox" ? (
                  <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" checked={!!vals[f.name]} onChange={(e) => set(f.name, e.target.checked)} />{f.label}</label>
                ) : (
                  <Input {...common} value={String(vals[f.name])} onChange={(e) => set(f.name, e.target.value)}
                    type={f.type === "datetime" ? "datetime-local" : f.type === "money" || f.type === "percent" || f.type === "number" ? "number" : f.type ?? "text"}
                    step={f.step ?? (f.type === "money" ? "0.01" : f.type === "percent" ? "0.001" : undefined)} min={f.min ?? (f.type === "money" ? 0 : undefined)} />
                )}
              </div>
            );
          })}
        </div>
        {err && <div className="mt-3"><ErrorState message={err} /></div>}
        <div className="mt-4 flex gap-2">
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}

export { CardBody, Notice };
