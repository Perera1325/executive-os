"use client";
import {
  Bell, Bot, Building2, CalendarDays, ChevronLeft, ChevronRight, FolderLock, Globe, Handshake, Home, Landmark,
  Languages, Layers, LayoutDashboard, LineChart, LogOut, Menu, Moon, PiggyBank, Receipt, Search, Settings, ShieldCheck, Sun, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { api } from "@/lib/api";
import { LANGS } from "@/lib/i18n";
import { useAuth } from "./auth";
import { Badge, Button, cn, Skeleton } from "./ui";

type Item = { href: string; key: string; icon: React.ComponentType<{ className?: string }>; need?: [string, ("r" | "w")?][] };
const NAV: Item[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard },
  { href: "/assistant", key: "assistant", icon: Bot, need: [["assistant"]] },
  { href: "/secretary", key: "secretary", icon: CalendarDays, need: [["schedule"]] },
  { href: "/wealth", key: "wealth", icon: Landmark, need: [["wealth"]] },
  { href: "/markets", key: "markets", icon: LineChart, need: [["markets"]] },
  { href: "/fixed-deposits", key: "fixed-deposits", icon: PiggyBank, need: [["fd_rates"]] },
  { href: "/unit-trusts", key: "unit-trusts", icon: Layers, need: [["markets"]] },
  { href: "/tax", key: "tax", icon: Receipt, need: [["tax"]] },
  { href: "/business", key: "business", icon: Building2, need: [["business"]] },
  { href: "/acquisition", key: "acquisition", icon: Handshake, need: [["acquisition"]] },
  { href: "/intelligence", key: "intelligence", icon: Globe, need: [["news"]] },
  { href: "/properties", key: "properties", icon: Home, need: [["wealth"]] },
  { href: "/documents", key: "documents", icon: FolderLock, need: [["documents"]] },
  { href: "/admin", key: "admin", icon: ShieldCheck, need: [["users"], ["audit"]] },
  { href: "/settings", key: "settings", icon: Settings },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { me, loading, can, t, logout, theme, setTheme, lang, setLang } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [alerts, setAlerts] = React.useState<{ id: string; text: string; href: string }[] | null>(null);
  const [bell, setBell] = React.useState(false);
  const [langMenu, setLangMenu] = React.useState(false);

  React.useEffect(() => { setOpen(false); setBell(false); }, [path]);
  React.useEffect(() => { setCollapsed(localStorage.getItem("eos-collapsed") === "1"); }, []);
  React.useEffect(() => {
    if (!me || me.must_change_password) return;
    api("/dashboard").then((d) => {
      const a: { id: string; text: string; href: string }[] = [];
      (d.reminders ?? []).slice(0, 5).forEach((r: { id: string; title: string }) => a.push({ id: r.id, text: `Task: ${r.title}`, href: "/secretary" }));
      (d.maturities ?? []).slice(0, 3).forEach((m: { id: string; bank: string; days_to_maturity: number }) => a.push({ id: m.id, text: `FD at ${m.bank} matures in ${m.days_to_maturity} days`, href: "/fixed-deposits" }));
      (d.tax ?? []).slice(0, 3).forEach((x: { id: string; title: string }) => a.push({ id: x.id, text: `Tax: ${x.title}`, href: "/tax" }));
      if (d.approvals?.assistant_actions) a.push({ id: "pa", text: `${d.approvals.assistant_actions} assistant action(s) await confirmation`, href: "/assistant" });
      setAlerts(a);
    }).catch(() => setAlerts([]));
  }, [me, path]);

  const items = NAV.filter((i) => !i.need || i.need.some(([r, m]) => can(r, m ?? "r")));
  const toggleCollapse = () => setCollapsed((c) => { localStorage.setItem("eos-collapsed", c ? "0" : "1"); return !c; });

  if (loading || !me) {
    return <div className="grid min-h-screen place-items-center"><Skeleton className="h-8 w-48" /></div>;
  }

  const nav = (
    <nav aria-label="Primary" className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
      {items.map((i) => {
        const active = path === i.href || path.startsWith(`${i.href}/`);
        const Icon = i.icon;
        return (
          <Link key={i.href} href={i.href} title={collapsed ? t(`nav.${i.key}`) : undefined} aria-current={active ? "page" : undefined}
            className={cn("group relative flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/70 hover:bg-white/8 hover:text-white",
              active && "bg-white/10 text-white", collapsed && "lg:justify-center lg:px-2")}>
            {active && <span className="absolute left-0 top-1.5 h-6 w-0.5 rounded bg-accent" />}
            <Icon className="h-4 w-4 shrink-0" />
            <span className={cn(collapsed && "lg:hidden")}>{t(`nav.${i.key}`)}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy text-white transition-transform lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full", collapsed ? "lg:w-16" : "lg:w-64")}>
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold tracking-wide">
            <span className="grid h-7 w-7 place-items-center rounded bg-accent text-[13px] font-bold text-navy">E</span>
            <span className={cn(collapsed && "lg:hidden")}>EXECUTIVE OS</span>
          </Link>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        {nav}
        <button onClick={toggleCollapse} className="hidden h-10 items-center justify-center border-t border-white/10 text-white/60 hover:text-white lg:flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <div className={cn("transition-[padding]", collapsed ? "lg:pl-16" : "lg:pl-64")}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></Button>
          <form className="relative max-w-md flex-1" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }}>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label="Global search"
              className="h-9 w-full rounded-md border border-border bg-bg pl-9 pr-3 text-sm" />
          </form>
          <div className="ml-auto flex items-center gap-1">
            <div className="relative">
              <Button variant="ghost" size="icon" aria-label="Change language" onClick={() => setLangMenu((v) => !v)}><Languages className="h-4 w-4" /></Button>
              {langMenu && (
                <div className="absolute right-0 top-10 z-30 w-36 rounded-md border border-border bg-surface p-1 shadow-card">
                  {LANGS.map((l) => (
                    <button key={l.code} onClick={() => { setLang(l.code); setLangMenu(false); }}
                      className={cn("block w-full rounded px-3 py-1.5 text-left text-sm hover:bg-bg", lang === l.code && "font-semibold")}>{l.label}</button>
                  ))}
                </div>
              )}
            </div>
            <Button variant="ghost" size="icon" aria-label="Toggle theme" onClick={() => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark")}>
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <div className="relative">
              <Button variant="ghost" size="icon" aria-label={`${t("notifications")}${alerts?.length ? ` (${alerts.length})` : ""}`} onClick={() => setBell((v) => !v)}>
                <Bell className="h-4 w-4" />
                {!!alerts?.length && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />}
              </Button>
              {bell && (
                <div className="absolute right-0 top-10 z-30 w-80 max-w-[90vw] rounded-md border border-border bg-surface shadow-card" role="dialog" aria-label={t("notifications")}>
                  <div className="border-b border-border px-3 py-2 text-sm font-medium">{t("notifications")}</div>
                  {alerts === null ? <div className="p-3 text-xs text-muted">{t("loading")}</div> : alerts.length === 0 ? (
                    <div className="p-3 text-xs text-muted">You're all caught up.</div>
                  ) : alerts.map((a) => (
                    <Link key={a.id} href={a.href} className="block border-b border-border px-3 py-2 text-sm last:border-0 hover:bg-bg">{a.text}</Link>
                  ))}
                </div>
              )}
            </div>
            <div className="ml-2 hidden items-center gap-2 border-l border-border pl-3 sm:flex">
              <div className="text-right leading-tight">
                <div className="text-sm font-medium">{me.full_name}</div>
                <div className="text-[11px] capitalize text-muted">{me.role}</div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => void logout()} aria-label={t("signOut")}><LogOut className="h-4 w-4" /></Button>
            </div>
            <Button variant="ghost" size="icon" className="sm:hidden" onClick={() => void logout()} aria-label={t("signOut")}><LogOut className="h-4 w-4" /></Button>
          </div>
        </header>
        {me.must_change_password && (
          <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-sm">
            <Badge tone="warn">Action required</Badge> <span className="ml-2">Your password is temporary. Change it in Settings to continue.</span>
          </div>
        )}
        <main className="mx-auto max-w-[1400px] p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
