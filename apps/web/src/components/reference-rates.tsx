"use client";
import * as React from "react";
import { Badge, Card, CardBody, CardHeader, DataMode, LoadingRows } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime, money } from "@/lib/format";

type R = Record<string, any>;
const SHOWN = ["USD", "EUR", "GBP", "AUD", "INR", "AED", "SGD", "JPY"];

const stateBadge = (state: string) =>
  state === "ok" ? <Badge tone="accent">reference</Badge>
    : state === "stale" ? <Badge tone="warn">stale · source unreachable</Badge>
      : <Badge tone="warn">unavailable</Badge>;

/** Daily reference FX and international gold spot, each with its source, mode and time. Never presented as bank/jeweller prices. */
export function ReferenceRates() {
  const [r, setR] = React.useState<R | null>(null);
  const [hidden, setHidden] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    const load = () => api("/markets/reference").then((x) => live && setR(x)).catch(() => live && setHidden(true));
    load();
    const i = setInterval(load, 5 * 60_000);
    return () => { live = false; clearInterval(i); };
  }, []);
  if (hidden) return null; // role without market access
  if (!r) return <Card className="lg:col-span-2"><LoadingRows rows={3} /></Card>;
  const fx = r.fx, gold = r.gold;
  const usd = fx.lkr_per?.USD;
  return (
    <div className="grid gap-4 lg:col-span-2 lg:grid-cols-2" data-testid="reference-rates">
      <Card>
        <CardHeader title="Exchange rates (LKR)" hint="Daily reference rate, not a bank buying/selling rate" action={stateBadge(fx.state)} />
        <CardBody>
          {!fx.lkr_per ? <p className="text-sm text-muted">{fx.detail}</p> : (
            <>
              <div className="flex items-baseline gap-2"><span className="num text-2xl font-semibold">{money(usd, "LKR", 2)}</span><span className="text-sm text-muted">per 1 USD</span></div>
              <table className="mt-3 w-full text-sm"><tbody>
                {SHOWN.filter((c) => c !== "USD" && fx.lkr_per[c]).map((c) => (
                  <tr key={c} className="border-b border-border last:border-0"><td className="py-1 font-medium">{c}</td><td className="num py-1 text-right">{money(fx.lkr_per[c], "LKR", 2)}</td></tr>
                ))}
              </tbody></table>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted"><DataMode mode={fx.data_mode} />Updated {fmtDateTime(fx.as_of)} · Source: <a className="text-accent underline" href={fx.source_url} target="_blank" rel="noopener noreferrer">{fx.source}</a></p>
            </>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Gold" hint="International spot converted to LKR" action={stateBadge(gold.state)} />
        <CardBody>
          {!gold.usd_per_oz ? <p className="text-sm text-muted">{gold.detail}</p> : (
            <>
              {gold.lkr_per_sovereign_22k ? (
                <>
                  <div className="flex items-baseline gap-2"><span className="num text-2xl font-semibold">{money(gold.lkr_per_sovereign_22k, "LKR", 0)}</span><span className="text-sm text-muted">per sovereign (8 g, 22K)</span></div>
                  <table className="mt-3 w-full text-sm"><tbody>
                    <tr className="border-b border-border"><td className="py-1">24K per gram</td><td className="num py-1 text-right">{money(gold.lkr_per_gram_24k, "LKR", 0)}</td></tr>
                    <tr className="border-b border-border"><td className="py-1">22K per gram</td><td className="num py-1 text-right">{money(gold.lkr_per_gram_22k, "LKR", 0)}</td></tr>
                    <tr><td className="py-1">World spot per troy oz</td><td className="num py-1 text-right">{money(gold.usd_per_oz, "USD", 2)}</td></tr>
                  </tbody></table>
                </>
              ) : <p className="text-sm text-muted">World spot {money(gold.usd_per_oz, "USD", 2)} per troy oz. LKR conversion needs an exchange rate, which is unavailable.</p>}
              <p className="mt-3 text-xs text-muted">{gold.note}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"><DataMode mode={gold.data_mode} />Updated {fmtDateTime(gold.as_of)} · Source: <a className="text-accent underline" href={gold.source_url} target="_blank" rel="noopener noreferrer">{gold.source}</a></p>
            </>
          )}
        </CardBody>
      </Card>
      <p className="text-xs text-muted lg:col-span-2" data-testid="stocks-not-live">Share prices and ASPI: {r.stocks.detail}</p>
    </div>
  );
}
