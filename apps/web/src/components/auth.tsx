"use client";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { api, ApiError } from "@/lib/api";
import { translate, type Lang } from "@/lib/i18n";

export type Me = {
  id: string; email: string; full_name: string; role: "owner" | "secretary" | "accountant" | "admin"; org_id: string;
  mfa_enabled: boolean; must_change_password: boolean;
  preferences: { theme?: "light" | "dark" | "system"; language?: Lang; widgets?: string[] };
  permissions: Record<string, "r" | "rw">;
};

type Ctx = {
  me: Me | null; loading: boolean; refresh: () => Promise<void>; logout: () => Promise<void>;
  can: (resource: string, mode?: "r" | "w") => boolean;
  lang: Lang; setLang: (l: Lang) => void; t: (k: string) => string;
  theme: "light" | "dark" | "system"; setTheme: (t: "light" | "dark" | "system") => void;
};
const AuthCtx = React.createContext<Ctx | null>(null);
export const useAuth = () => {
  const c = React.useContext(AuthCtx);
  if (!c) throw new Error("useAuth outside provider");
  return c;
};

function applyTheme(t: "light" | "dark" | "system") {
  const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function AuthProvider({ children, requireAuth = true }: { children: React.ReactNode; requireAuth?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = React.useState<Me | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [lang, setLangState] = React.useState<Lang>("en");
  const [theme, setThemeState] = React.useState<"light" | "dark" | "system">("system");

  const refresh = React.useCallback(async () => {
    try {
      const m = await api<Me>("/auth/me");
      setMe(m);
      if (m.preferences.language) setLangState(m.preferences.language);
      if (m.preferences.theme) { setThemeState(m.preferences.theme); applyTheme(m.preferences.theme); }
    } catch (e) {
      setMe(null);
      if (e instanceof ApiError && e.status === 401 && requireAuth) router.replace("/login");
    } finally {
      setLoading(false);
    }
  }, [router, requireAuth]);

  React.useEffect(() => {
    const saved = localStorage.getItem("eos-theme") as Ctx["theme"] | null;
    const l = localStorage.getItem("eos-lang") as Lang | null;
    if (saved) { setThemeState(saved); applyTheme(saved); }
    if (l) setLangState(l);
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    if (me?.must_change_password && path !== "/settings") router.replace("/settings");
  }, [me, path, router]);

  const savePref = (p: Record<string, unknown>) => { if (me) void api("/auth/preferences", { method: "PATCH", body: p }).catch(() => {}); };
  const setLang = (l: Lang) => { setLangState(l); localStorage.setItem("eos-lang", l); document.documentElement.lang = l; savePref({ language: l }); };
  const setTheme = (t: Ctx["theme"]) => { setThemeState(t); localStorage.setItem("eos-theme", t); applyTheme(t); savePref({ theme: t }); };

  const value: Ctx = {
    me, loading, refresh,
    logout: async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); setMe(null); router.replace("/login"); },
    can: (r, mode = "r") => !!me?.permissions[r]?.includes(mode),
    lang, setLang, t: (k) => translate(lang, k), theme, setTheme,
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
