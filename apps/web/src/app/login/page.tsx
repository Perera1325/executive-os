"use client";
import { useRouter } from "next/navigation";
import * as React from "react";
import { AuthProvider, useAuth } from "@/components/auth";
import { Button, Card, CardBody, ErrorState, Input, Label } from "@/components/ui";
import { api, ApiError, errMsg } from "@/lib/api";
import { LANGS } from "@/lib/i18n";

function LoginForm() {
  const router = useRouter();
  const { t, lang, setLang } = useAuth();
  const [mode, setMode] = React.useState<"login" | "register">("login");
  const [f, setF] = React.useState({ email: "", password: "", full_name: "", org_name: "", mfa_code: "" });
  const [mfa, setMfa] = React.useState(false);
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (mode === "register") await api("/auth/register", { method: "POST", body: { email: f.email, password: f.password, full_name: f.full_name, org_name: f.org_name } });
      else await api("/auth/login", { method: "POST", body: { email: f.email, password: f.password, ...(mfa ? { mfa_code: f.mfa_code } : {}) } });
      router.replace("/dashboard");
    } catch (e2) {
      if (e2 instanceof ApiError && e2.status === 401 && (e2.body as { mfa_required?: boolean })?.mfa_required) { setMfa(true); setErr(""); }
      else setErr(errMsg(e2));
    } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
        <div className="flex items-center gap-2 font-semibold tracking-wide">
          <span className="grid h-8 w-8 place-items-center rounded bg-accent text-sm font-bold text-navy">E</span>EXECUTIVE OS
        </div>
        <div>
          <p className="max-w-md text-3xl font-semibold leading-tight">{t("tagline")}</p>
          <p className="mt-4 max-w-md text-sm text-white/65">
            Schedule, wealth, tax, businesses and documents for Sri Lankan executives, in one private workspace with role-based access and a full audit trail.
          </p>
        </div>
        <p className="text-xs text-white/45">Figures are what you enter or connect. Nothing is shown as live market data unless a licensed feed is configured.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <Card className="w-full max-w-sm">
          <CardBody className="p-6">
            <h1 className="mb-1">{mode === "login" ? "Sign in" : "Create your workspace"}</h1>
            <p className="mb-5 text-sm text-muted">{mode === "login" ? "Welcome back." : "You will be the owner of the new organisation."}</p>
            <form onSubmit={submit} className="space-y-3" aria-label={mode === "login" ? "Sign in" : "Create account"}>
              {mode === "register" && (
                <>
                  <div><Label htmlFor="full_name">Full name</Label><Input id="full_name" required value={f.full_name} onChange={set("full_name")} autoComplete="name" /></div>
                  <div><Label htmlFor="org_name">Organisation</Label><Input id="org_name" required value={f.org_name} onChange={set("org_name")} /></div>
                </>
              )}
              <div><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={f.email} onChange={set("email")} autoComplete="username" /></div>
              <div>
                <Label htmlFor="password" hint={mode === "register" ? "12+ characters, letters and digits" : undefined}>Password</Label>
                <Input id="password" type="password" required value={f.password} onChange={set("password")} autoComplete={mode === "login" ? "current-password" : "new-password"} />
              </div>
              {mfa && (
                <div><Label htmlFor="mfa_code">Authenticator code</Label>
                  <Input id="mfa_code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoFocus value={f.mfa_code} onChange={set("mfa_code")} autoComplete="one-time-code" /></div>
              )}
              {err && <ErrorState message={err} />}
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</Button>
            </form>
            <button className="mt-4 w-full text-center text-sm text-muted hover:text-fg" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); setMfa(false); }}>
              {mode === "login" ? "New here? Create a workspace" : "Have an account? Sign in"}
            </button>
            <div className="mt-5 flex justify-center gap-3 text-xs text-muted">
              {LANGS.map((l) => <button key={l.code} onClick={() => setLang(l.code)} className={lang === l.code ? "font-semibold text-fg" : "hover:text-fg"}>{l.label}</button>)}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <AuthProvider requireAuth={false}><LoginForm /></AuthProvider>;
}
