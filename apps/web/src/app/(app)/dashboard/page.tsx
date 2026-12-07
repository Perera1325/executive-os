"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { Badge, Button, Card, CardBody, CardHeader, DataMode, EmptyState, ErrorState, LoadingRows, PageHeader, Stat } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { ReferenceRates } from "@/components/reference-rates";
import { ALL_WIDGETS } from "@/lib/shared";
import { fmtDate, fmtDateTime, fmtTime, money, pct, titleCase } from "@/lib/format";

type D = Record<string, any>;
function Clock() {
  const [now, setNow] = React.useState<Date | null>(null);
  React.useEffect(() => { setNow(new Date()); const i = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(i); }, []);
  if (!now) return null;
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", ...o }).format(now);
  return <span className="num text-sm text-muted">{f({ weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {f({ hour: "2-digit", minute: "2-digit", hour12: false })} (Sri Lanka)</span>;
}

const W: Record<string, (d: D) => React.ReactNode> = {
  briefing: (d) => (
    <Card className="lg:col-span-2" key="briefing">
      <CardHeader title="Daily briefing" hint={`Generated from your own data by ${d.briefing.generated_by === "rules" ? "rules, not an LLM" : "AI"}`}
        action={<Link href="/assistant"><Button size="sm" variant="outline">Ask the assistant</Button></Link>} />
      <CardBody><ul className="list-disc space-y-1 pl-5 text-sm">{d.briefing.lines.map((l: string, i: number) => <li key={i}>{l}</li>)}</ul></CardBody>
    </Card>
  ),
  schedule: (d) => d.schedule && (
    <Card key="schedule">
      <CardHeader title="Schedule" action={<Link className="text-xs text-accent" href="/secretary">Open</Link>} />
      <CardBody className="space-y-3">
        <div>
          <div className="mb-1 text-xs font-medium text-muted">Today</div>
          {d.schedule.today.length === 0 ? <p className="text-sm text-muted">No appointments today.</p> : d.schedule.today.map((a: D) => (
            <div key={a.id} className="flex items-center gap-3 py-1 text-sm"><span className="num w-24 shrink-0 text-muted">{fmtTime(a.start_at)}–{fmtTime(a.end_at)}</span><span>{a.title}</span>
              {a.booking_status === "prepared" && <Badge tone="warn">not booked</Badge>}</div>
          ))}
        </div>
        {d.schedule.upcoming.length > 0 && (
          <div><div className="mb-1 text-xs font-medium text-muted">Next 7 days</div>
            {d.schedule.upcoming.slice(0, 5).map((a: D) => <div key={a.id} className="flex gap-3 py-1 text-sm"><span className="num w-36 shrink-0 text-muted">{fmtDateTime(a.start_at)}</span><span>{a.title}</span></div>)}
          </div>
        )}
      </CardBody>
    </Card>
  ),
  reminders: (d) => d.reminders && (
    <Card key="reminders"><CardHeader title="Reminders" />
      <CardBody>{d.reminders.length === 0 ? <p className="text-sm text-muted">No tasks due soon.</p> : d.reminders.map((t: D) => (
        <div key={t.id} className="flex items-center justify-between gap-2 py-1 text-sm"><span>{t.title}</span>
          <span className="flex items-center gap-2">{t.priority === "high" && <Badge tone="neg">high</Badge>}<span className="num text-xs text-muted">{fmtDate(t.due_at)}</span></span></div>
      ))}</CardBody></Card>
  ),
  wealth: (d) => d.wealth && (
    <Card key="wealth" className="lg:col-span-2">
      <CardHeader title="Financial overview" hint="LKR · manual entries, not verified against bank or broker records" action={<Link className="text-xs text-accent" href="/wealth">Details</Link>} />
      <CardBody>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat label="Estimated net worth" value={money(d.wealth.net_worth, "LKR", 0)} />
          <Stat label="Total assets" value={money(d.wealth.total_assets, "LKR", 0)} />
          <Stat label="Total liabilities" value={money(d.wealth.total_liabilities, "LKR", 0)} />
        </div>
        {d.wealth.allocation.length > 0 && (
          <div className="mt-4">
            <div className="flex h-2 overflow-hidden rounded bg-border">
              {d.wealth.allocation.map((a: D, i: number) => <div key={a.category} title={`${titleCase(a.category)} ${a.pct}%`} style={{ width: `${a.pct}%`, opacity: 1 - i * 0.14 }} className="bg-accent" />)}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{d.wealth.allocation.slice(0, 5).map((a: D) => <span key={a.category}>{titleCase(a.category)} {pct(a.pct, 0)}</span>)}</div>
          </div>
        )}
        {d.wealth.notes.map((n: string) => <p key={n} className="mt-2 text-xs text-muted">{n}</p>)}
      </CardBody>
    </Card>
  ),
  maturities: (d) => d.maturities && (
    <Card key="maturities"><CardHeader title="Fixed deposit maturities" hint="Next 90 days" action={<Link className="text-xs text-accent" href="/fixed-deposits">Open</Link>} />
      <CardBody>{d.maturities.length === 0 ? <p className="text-sm text-muted">None in the next 90 days.</p> : d.maturities.map((m: D) => (
        <div key={m.id} className="flex items-center justify-between py-1 text-sm"><span>{m.bank}</span><span className="num text-muted">{money(m.principal, m.currency, 0)} · {fmtDate(m.maturity_date)} ({m.days_to_maturity}d)</span></div>
      ))}</CardBody></Card>
  ),
  markets: (d) => d.markets && (
    <Card key="markets"><CardHeader title="CSE market summary" action={<Link className="text-xs text-accent" href="/markets">Open</Link>} />
      <CardBody>
        <Badge tone="warn">{d.markets.status.live ? "live" : "not live"}</Badge>
        <p className="mt-2 text-xs text-muted">{d.markets.status.detail}</p>
        {d.markets.indices.length === 0 ? <p className="mt-3 text-sm text-muted">No index figures entered.</p> : d.markets.indices.map((i: D) => (
          <div key={i.symbol} className="mt-2 flex items-center justify-between text-sm"><span>{i.symbol}</span>
            <span className="flex items-center gap-2"><span className="num">{i.price.toLocaleString("en-LK")}</span>
              {i.change_pct != null && <span className={`num flex items-center text-xs ${i.change_pct >= 0 ? "text-pos" : "text-neg"}`}>{i.change_pct >= 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}{Math.abs(i.change_pct)}%</span>}
              <DataMode mode={i.data_mode} /></span></div>
        ))}
      </CardBody></Card>
  ),
  rates: () => <ReferenceRates key="rates" />,
  tax: (d) => d.tax && (
    <Card key="tax"><CardHeader title="Tax deadlines" hint="Next 60 days" action={<Link className="text-xs text-accent" href="/tax">Open</Link>} />
      <CardBody>{d.tax.length === 0 ? <p className="text-sm text-muted">No deadlines recorded in the next 60 days.</p> : d.tax.map((t: D) => (
        <div key={t.id} className="flex items-center justify-between gap-2 py-1 text-sm"><span>{t.title}</span>
          <span className="flex items-center gap-2"><span className="num text-xs text-muted">{fmtDate(t.due_date)}</span>{!t.is_verified && <Badge tone="warn">unverified</Badge>}</span></div>
      ))}</CardBody></Card>
  ),
  approvals: (d) => (
    <Card key="approvals"><CardHeader title="Pending approvals" />
      <CardBody className="grid grid-cols-2 gap-4">
        <Link href="/assistant"><Stat label="Assistant actions" value={d.approvals.assistant_actions} /></Link>
        <Link href="/business"><Stat label="Invoices" value={d.approvals.invoices} /></Link>
      </CardBody></Card>
  ),
  activity: (d) => (
    <Card key="activity"><CardHeader title="Recent activity" />
      <CardBody>{d.activity.length === 0 ? <p className="text-sm text-muted">No activity yet.</p> : d.activity.map((a: D, i: number) => (
        <div key={i} className="flex items-center justify-between py-1 text-xs"><span>{a.action}</span><span className="num text-muted">{fmtDateTime(a.at)}</span></div>
      ))}</CardBody></Card>
  ),
};

export default function Dashboard() {
  const { me, t } = useAuth();
  const [d, setD] = React.useState<D | null>(null);
  const [err, setErr] = React.useState("");
  const load = React.useCallback(() => { setErr(""); api("/dashboard").then(setD).catch((e) => setErr(errMsg(e))); }, []);
  React.useEffect(() => { if (me && !me.must_change_password) load(); }, [me, load]);

  const widgets = (me?.preferences.widgets?.length ? me.preferences.widgets : ALL_WIDGETS).filter((w) => W[w]);
  return (
    <>
      <PageHeader title={`${t("welcome")}, ${me?.full_name.split(" ")[0] ?? ""}`} actions={<Clock />} />
      {err && <ErrorState message={err} retry={load} />}
      {!d && !err && <Card><LoadingRows rows={6} /></Card>}
      {d && (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3 [&>*:nth-child(odd):last-child]:xl:col-span-1" data-testid="dashboard-grid">
          {widgets.map((w) => W[w](d)).filter(Boolean).length === 0 && <EmptyState title="Nothing to show" hint="Your role has no dashboard widgets. Use the menu to open your tools." />}
          {widgets.map((w) => W[w](d))}
        </div>
      )}
    </>
  );
}
