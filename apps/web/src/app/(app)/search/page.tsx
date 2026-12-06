"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { Card, CardBody, CardHeader, EmptyState, LoadingRows, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";

const SOURCES: { path: string; resource: string; label: string; href: string; title: (r: any) => string; sub?: (r: any) => string }[] = [
  { path: "/appointments", resource: "schedule", label: "Appointments", href: "/secretary", title: (r) => r.title, sub: (r) => fmtDateTime(r.start_at) },
  { path: "/tasks", resource: "schedule", label: "Tasks", href: "/secretary", title: (r) => r.title },
  { path: "/contacts", resource: "schedule", label: "Contacts", href: "/secretary", title: (r) => r.name, sub: (r) => r.organisation ?? "" },
  { path: "/notes", resource: "schedule", label: "Notes", href: "/secretary", title: (r) => r.title },
  { path: "/assets", resource: "wealth", label: "Assets", href: "/wealth", title: (r) => r.name },
  { path: "/fixed-deposits", resource: "wealth", label: "Fixed deposits", href: "/fixed-deposits", title: (r) => r.bank },
  { path: "/documents", resource: "documents", label: "Documents", href: "/documents", title: (r) => r.name, sub: (r) => r.tags ?? "" },
  { path: "/companies", resource: "business", label: "Companies", href: "/business", title: (r) => r.name },
  { path: "/opportunities", resource: "acquisition", label: "Opportunities", href: "/acquisition", title: (r) => r.title },
];

function Results() {
  const q = useSearchParams().get("q") ?? "";
  const { can } = useAuth();
  const [res, setRes] = React.useState<Record<string, any[]> | null>(null);
  React.useEffect(() => {
    setRes(null);
    const srcs = SOURCES.filter((s) => can(s.resource));
    Promise.all(srcs.map((s) => api<any[]>(`${s.path}?limit=8&q=${encodeURIComponent(q)}`).then((r) => [s.label, r] as const).catch(() => [s.label, []] as const))).then((e) => setRes(Object.fromEntries(e)));
  }, [q, can]);
  const total = res ? Object.values(res).reduce((n, r) => n + r.length, 0) : 0;
  return (
    <>
      <PageHeader title={`Search: “${q}”`} description="Searches only what your role can access." />
      {!res ? <Card><LoadingRows /></Card> : total === 0 ? <Card><EmptyState title="No matches" hint="Try a different word." /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">{SOURCES.filter((s) => res[s.label]?.length).map((s) => (
          <Card key={s.label}><CardHeader title={s.label} /><CardBody className="space-y-1">{res[s.label].map((r) => (
            <Link key={r.id} href={s.href} className="block rounded px-2 py-1.5 text-sm hover:bg-bg"><span className="font-medium">{s.title(r)}</span>{s.sub?.(r) && <span className="ml-2 text-xs text-muted">{s.sub(r)}</span>}</Link>))}</CardBody></Card>))}</div>
      )}
    </>
  );
}
export default function Search() { return <React.Suspense fallback={<Card><LoadingRows /></Card>}><Results /></React.Suspense>; }
