"use client";
import * as React from "react";
import { Badge, Card, CardBody, CardHeader, EmptyState, ErrorState, LoadingRows, Notice, PageHeader } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";

export default function Intelligence() {
  const [n, setN] = React.useState<any>(null);
  const [err, setErr] = React.useState("");
  React.useEffect(() => { api("/news").then(setN).catch((e) => setErr(errMsg(e))); }, []);
  return (
    <>
      <PageHeader title="Global Intelligence" description="News from the feeds your administrator configured, with original links and publication times." />
      {err && <ErrorState message={err} />}
      {!n && !err && <Card><LoadingRows /></Card>}
      {n && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2"><CardHeader title="News" action={<Badge tone={n.status === "ok" ? "pos" : "warn"}>{n.status.replace("_", " ")}</Badge>} />
            <CardBody className="p-0">
              {n.items.length === 0 ? <EmptyState title="No news yet" hint={n.detail ?? "The configured feeds returned nothing."} /> : n.items.map((i: any) => (
                <article key={i.link} className="border-b border-border px-4 py-3 last:border-0">
                  <a href={i.link} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{i.title}</a>
                  {i.summary && <p className="mt-1 text-sm text-muted">{i.summary}</p>}
                  <p className="mt-1 text-xs text-muted">{i.source} · {i.published_at ? fmtDateTime(i.published_at) : "date not provided"}</p></article>))}
              {n.errors?.length > 0 && <p className="px-4 py-3 text-xs text-warn">Some feeds failed: {n.errors.map((e: any) => e.feed).join(", ")}</p>}
            </CardBody></Card>
          <div className="space-y-4">
            <Notice>Currency, gold, oil, economic-indicator and interest-rate data are <b>pending integrations</b>: no licensed provider is connected, so nothing is displayed for them rather than showing unverified numbers.</Notice>
            <Notice tone="neutral">AI summaries and personalised feeds are on the roadmap. Feed content is treated as untrusted: tags are stripped and only http(s) links are shown.</Notice>
          </div>
        </div>
      )}
    </>
  );
}
