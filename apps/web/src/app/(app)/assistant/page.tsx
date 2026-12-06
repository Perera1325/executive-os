"use client";
import { Bot, Send, User } from "lucide-react";
import * as React from "react";
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, PageHeader, Select } from "@/components/ui";
import { api, errMsg } from "@/lib/api";

type Msg = { id: string; role: "user" | "assistant"; content: string };
type Pending = { id: string; summary: string; kind: string; status: string };
const SUGGESTIONS = [
  "Prepare my daily schedule",
  "Schedule a meeting tomorrow at 10 AM and remind me 30 minutes before",
  "Summarize my financial position",
  "Show upcoming fixed deposit maturities",
  "Find my upcoming tax deadlines",
  "Show today's CSE market summary",
];

export default function Assistant() {
  const [msgs, setMsgs] = React.useState<Msg[]>([]);
  const [cid, setCid] = React.useState<string | null>(null);
  const [convs, setConvs] = React.useState<{ id: string; title: string }[]>([]);
  const [pending, setPending] = React.useState<Pending[]>([]);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const end = React.useRef<HTMLDivElement>(null);

  const loadMeta = React.useCallback(async () => {
    try {
      setConvs(await api("/assistant/conversations"));
      setPending(await api("/assistant/actions"));
    } catch (e) { setErr(errMsg(e)); }
  }, []);
  React.useEffect(() => { void loadMeta(); }, [loadMeta]);
  React.useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, pending]);

  const open = async (id: string) => {
    setCid(id || null); setMsgs(id ? await api(`/assistant/conversations/${id}/messages`) : []);
  };
  const send = async (value: string) => {
    if (!value.trim() || busy) return;
    setBusy(true); setErr(""); setText("");
    setMsgs((m) => [...m, { id: `u${Date.now()}`, role: "user", content: value }]);
    try {
      const r = await api<{ conversation_id: string; reply: string }>("/assistant/messages", { method: "POST", body: { text: value, conversation_id: cid } });
      setCid(r.conversation_id);
      setMsgs((m) => [...m, { id: `a${Date.now()}`, role: "assistant", content: r.reply }]);
      await loadMeta();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  const decide = async (p: Pending, ok: boolean) => {
    try {
      const r = await api<{ message?: string }>(`/assistant/actions/${p.id}/${ok ? "confirm" : "cancel"}`, { method: "POST" });
      setMsgs((m) => [...m, { id: `s${Date.now()}`, role: "assistant", content: ok ? (r.message ?? "Done.") : "Cancelled. Nothing was changed." }]);
      await loadMeta();
    } catch (e) { setErr(errMsg(e)); }
  };

  return (
    <>
      <PageHeader title="AI Executive Assistant" description="Answers only from data your role may see. It prepares changes and waits for your confirmation; it never completes external bookings, payments or messages." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Card className="flex h-[70vh] min-w-0 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite" data-testid="chat-log">
            {msgs.length === 0 && (
              <div className="py-8 text-center"><Bot className="mx-auto h-8 w-8 text-muted/60" aria-hidden /><p className="mt-2 text-sm text-muted">Try one of these:</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) => <Button key={s} size="sm" variant="outline" onClick={() => void send(s)}>{s}</Button>)}</div></div>
            )}
            {msgs.map((m) => (
              <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
                {m.role === "assistant" && <Bot className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden />}
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "bg-navy text-white dark:bg-accent dark:text-navy" : "border border-border bg-bg"}`}>{m.content}</div>
                {m.role === "user" && <User className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden />}
              </div>
            ))}
            {pending.map((p) => (
              <div key={p.id} className="rounded-lg border border-accent/40 bg-accent/10 p-3" data-testid="pending-action">
                <div className="mb-1 flex items-center gap-2 text-xs font-medium"><Badge tone="accent">Awaiting your confirmation</Badge></div>
                <p className="text-sm">{p.summary}</p>
                <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => void decide(p, true)}>Confirm</Button><Button size="sm" variant="outline" onClick={() => void decide(p, false)}>Cancel</Button></div>
              </div>
            ))}
            <div ref={end} />
          </div>
          {err && <div className="px-4 pb-2"><ErrorState message={err} /></div>}
          <form className="flex gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Message the assistant" placeholder="Ask about your schedule, finances, deadlines…"
              className="h-10 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 text-sm" />
            <Button type="submit" disabled={busy || !text.trim()}><Send className="h-4 w-4" />Send</Button>
          </form>
        </Card>
        <Card className="h-fit">
          <CardHeader title="Conversations" />
          <CardBody className="space-y-3">
            <Button size="sm" variant="outline" className="w-full" onClick={() => void open("")}>New conversation</Button>
            <Select aria-label="Past conversations" value={cid ?? ""} onChange={(e) => void open(e.target.value)}>
              <option value="">Select…</option>
              {convs.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </Select>
            <p className="text-xs text-muted">Conversations are private to you. Document summarisation and retrieval (RAG) are not yet enabled; see the roadmap.</p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
