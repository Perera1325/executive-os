"use client";
import * as React from "react";
import { useAuth } from "@/components/auth";
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, Input, Label, Notice, PageHeader, Select } from "@/components/ui";
import { api, errMsg } from "@/lib/api";
import { LANGS, type Lang } from "@/lib/i18n";
import { ALL_WIDGETS, WIDGET_LABELS } from "@/lib/shared";

function Password() {
  const { me, refresh } = useAuth();
  const [f, setF] = React.useState({ current_password: "", new_password: "" });
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    try { await api("/auth/change-password", { method: "POST", body: f }); setF({ current_password: "", new_password: "" }); setMsg({ ok: true, text: "Password changed. Other sessions were signed out." }); await refresh(); } catch (e2) { setMsg({ ok: false, text: errMsg(e2) }); }
  };
  return (
    <Card><CardHeader title="Password" />
      <CardBody><form onSubmit={go} className="grid max-w-md gap-3" aria-label="Change password">
        {me?.must_change_password && <Notice>Your password is temporary. Choose a new one to unlock the app.</Notice>}
        <div><Label htmlFor="cp">Current password</Label><Input id="cp" type="password" required autoComplete="current-password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} /></div>
        <div><Label htmlFor="np" hint="12+ characters, letters and digits">New password</Label><Input id="np" type="password" required minLength={12} autoComplete="new-password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} /></div>
        {msg && (msg.ok ? <Notice tone="neutral">{msg.text}</Notice> : <ErrorState message={msg.text} />)}
        <div><Button type="submit">Change password</Button></div></form></CardBody></Card>
  );
}

function Mfa() {
  const { me, refresh } = useAuth();
  const [setup, setSetup] = React.useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [err, setErr] = React.useState("");
  const start = async () => { try { setErr(""); setSetup(await api("/auth/mfa/setup", { method: "POST" })); } catch (e) { setErr(errMsg(e)); } };
  const enable = async (e: React.FormEvent) => { e.preventDefault(); try { setErr(""); await api("/auth/mfa/enable", { method: "POST", body: { code } }); setSetup(null); setCode(""); await refresh(); } catch (e2) { setErr(errMsg(e2)); } };
  const disable = async (e: React.FormEvent) => { e.preventDefault(); try { setErr(""); await api("/auth/mfa/disable", { method: "POST", body: { password: pw, code } }); setPw(""); setCode(""); await refresh(); } catch (e2) { setErr(errMsg(e2)); } };
  return (
    <Card><CardHeader title="Two-factor authentication" action={me?.mfa_enabled ? <Badge tone="pos">enabled</Badge> : <Badge tone="warn">off</Badge>} />
      <CardBody className="space-y-3">
        {!me?.mfa_enabled && !setup && <><p className="text-sm text-muted">Use an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) to protect your account. Strongly recommended for owners.</p><Button onClick={() => void start()}>Set up authenticator</Button></>}
        {setup && (
          <form onSubmit={enable} className="max-w-md space-y-3" aria-label="Enable MFA">
            <p className="text-sm">In your authenticator app choose “Enter a setup key” and add this key (account: {me?.email}):</p>
            <code className="block break-all rounded border border-border bg-bg p-2 text-sm" data-testid="mfa-secret">{setup.secret}</code>
            <p className="break-all text-xs text-muted">Or open on a device with an authenticator: {setup.otpauth_uri}</p>
            <div><Label htmlFor="mc">6-digit code</Label><Input id="mc" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} /></div>
            <Button type="submit">Verify and enable</Button></form>)}
        {me?.mfa_enabled && (
          <form onSubmit={disable} className="max-w-md space-y-3" aria-label="Disable MFA"><p className="text-sm text-muted">To turn it off, confirm your password and a current code.</p>
            <div><Label htmlFor="dp">Password</Label><Input id="dp" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <div><Label htmlFor="dc">Code</Label><Input id="dc" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} /></div>
            <Button type="submit" variant="outline">Disable</Button></form>)}
        {err && <ErrorState message={err} />}
        <p className="text-xs text-muted">Recovery codes are not implemented yet; if you lose your device, an administrator must be able to restore access (see DEPLOYMENT.md).</p>
      </CardBody></Card>
  );
}

function Preferences() {
  const { me, refresh, lang, setLang, theme, setTheme } = useAuth();
  const [err, setErr] = React.useState("");
  const current = (me?.preferences.widgets?.length ? me.preferences.widgets : ALL_WIDGETS);
  const save = async (widgets: string[]) => { try { setErr(""); await api("/auth/preferences", { method: "PATCH", body: { widgets } }); await refresh(); } catch (e) { setErr(errMsg(e)); } };
  const move = (w: string, d: -1 | 1) => { const a = [...current]; const i = a.indexOf(w); const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; void save(a); };
  const hidden = ALL_WIDGETS.filter((w) => !current.includes(w));
  return (
    <Card><CardHeader title="Appearance & dashboard" />
      <CardBody className="space-y-5">
        <div className="grid max-w-md gap-3 sm:grid-cols-2">
          <div><Label htmlFor="th">Theme</Label><Select id="th" value={theme} onChange={(e) => setTheme(e.target.value as "light" | "dark" | "system")}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></Select></div>
          <div><Label htmlFor="lg">Language</Label><Select id="lg" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</Select></div>
        </div>
        <div><h3 className="mb-2 text-sm font-semibold">Dashboard widgets</h3>
          <ul className="max-w-md divide-y divide-border rounded-md border border-border">{current.map((w, i) => (
            <li key={w} className="flex items-center justify-between px-3 py-2 text-sm"><span>{WIDGET_LABELS[w]}</span>
              <span className="flex gap-1"><Button size="sm" variant="ghost" aria-label={`Move ${WIDGET_LABELS[w]} up`} disabled={i === 0} onClick={() => move(w, -1)}>↑</Button>
                <Button size="sm" variant="ghost" aria-label={`Move ${WIDGET_LABELS[w]} down`} disabled={i === current.length - 1} onClick={() => move(w, 1)}>↓</Button>
                <Button size="sm" variant="outline" onClick={() => void save(current.filter((x) => x !== w))}>Hide</Button></span></li>))}</ul>
          {hidden.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{hidden.map((w) => <Button key={w} size="sm" variant="outline" onClick={() => void save([...current, w])}>+ {WIDGET_LABELS[w]}</Button>)}</div>}
          {err && <div className="mt-3"><ErrorState message={err} /></div>}
          <p className="mt-2 text-xs text-muted">Widgets your role cannot access are never shown, whatever is selected here.</p></div>
      </CardBody></Card>
  );
}

export default function Settings() {
  const { me } = useAuth();
  return (
    <>
      <PageHeader title="Settings" description={`${me?.full_name} · ${me?.email} · ${me?.role}`} />
      <div className="grid gap-4 xl:grid-cols-2"><Password /><Mfa /><div className="xl:col-span-2"><Preferences /></div></div>
    </>
  );
}
