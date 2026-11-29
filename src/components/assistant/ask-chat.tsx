"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowUp, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CompareBlock, ShortlistBlock } from "./result-blocks";
import type { AssistantEvent } from "@/server/assistant/agent";
import type { CompareResult, SearchResult } from "@/server/services/assistant";
import { cn } from "@/lib/utils";

type Part = { kind: "text"; text: string } | { kind: "search"; data: SearchResult } | { kind: "compare"; data: CompareResult };
type Turn = { id: string; role: "user" | "assistant"; parts: Part[]; error?: string };

const EXAMPLES = [
  "Find me a used SUV under $25,000 near Mississauga. I’d prefer Toyota or Honda, but I’m open to other brands.",
  "Show me manual cars with under 60,000 km, any budget.",
  "I need an electric car under $50,000 within 100 km of Toronto.",
];

const SESSION_KEY = "carswipe-ask-session";

/** Minimal inline formatting for Claude's replies: paragraphs, "- " lists and **bold**. */
function Prose({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((seg, i) => (seg.startsWith("**") && seg.endsWith("**") ? <strong key={i}>{seg.slice(2, -2)}</strong> : <Fragment key={i}>{seg}</Fragment>));
  return (
    <div className="space-y-3 text-[0.95rem] leading-relaxed">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*([-*]|\d+\.)\s/, ""))}</li>)}
            </ul>
          );
        }
        return <p key={i} className="whitespace-pre-wrap">{inline(b)}</p>;
      })}
    </div>
  );
}

export function AskChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const sessionId = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionId.current = sessionStorage.getItem(SESSION_KEY);
    } catch {
      /* storage unavailable */
    }
    return () => abort.current?.abort();
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns, status]);

  const updateLast = (fn: (t: Turn) => Turn) => setTurns((ts) => ts.map((t, i) => (i === ts.length - 1 ? fn(t) : t)));

  const apply = (event: AssistantEvent) => {
    switch (event.type) {
      case "text":
        setStatus(null);
        updateLast((t) => {
          const last = t.parts.at(-1);
          if (last?.kind === "text") return { ...t, parts: [...t.parts.slice(0, -1), { kind: "text", text: last.text + event.delta }] };
          return { ...t, parts: [...t.parts, { kind: "text", text: event.delta }] };
        });
        break;
      case "status":
        setStatus(event.text);
        break;
      case "search":
      case "compare":
        updateLast((t) => ({ ...t, parts: [...t.parts, event.type === "search" ? { kind: "search", data: event.data } : { kind: "compare", data: event.data }] }));
        break;
      case "error":
        updateLast((t) => ({ ...t, error: event.message }));
        break;
      case "done":
        sessionId.current = event.sessionId;
        try {
          if (event.sessionId) sessionStorage.setItem(SESSION_KEY, event.sessionId);
        } catch {
          /* storage unavailable */
        }
        break;
    }
  };

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setDraft("");
    setBusy(true);
    setStatus("Thinking…");
    setTurns((ts) => [...ts, { id: crypto.randomUUID(), role: "user", parts: [{ kind: "text", text: message }] }, { id: crypto.randomUUID(), role: "assistant", parts: [] }]);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, ...(sessionId.current ? { sessionId: sessionId.current } : {}) }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? "Something went wrong");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.split("\n").find((l) => l.startsWith("data: "));
          if (line) apply(JSON.parse(line.slice(6)) as AssistantEvent);
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) updateLast((t) => ({ ...t, error: err instanceof Error ? err.message : "Something went wrong" }));
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  const reset = () => {
    abort.current?.abort();
    setTurns([]);
    sessionId.current = null;
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage unavailable */
    }
  };

  return (
    <div className="flex min-h-[calc(100dvh-12rem)] flex-col">
      {turns.length === 0 ? (
        <div className="flex flex-1 flex-col justify-center py-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Ask CarSwipe</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Describe the car you want in plain English. You’ll get a shortlist of real listings, and you can refine it or compare cars as you go.
          </p>
          <div className="mt-6 grid gap-2">
            {EXAMPLES.map((e) => (
              <button key={e} onClick={() => void send(e)} className="rounded-xl border bg-card px-4 py-3 text-left text-sm transition-colors hover:border-foreground/20">
                {e}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-6 py-6" role="log" aria-live="polite" aria-label="Conversation">
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={reset}><RotateCcw /> New search</Button>
          </div>
          {turns.map((t) =>
            t.role === "user" ? (
              <div key={t.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl bg-muted px-4 py-2.5 text-[0.95rem] whitespace-pre-wrap">{(t.parts[0] as { text: string }).text}</p>
              </div>
            ) : (
              <div key={t.id} className="space-y-4">
                {t.parts.map((p, i) =>
                  p.kind === "text" ? <Prose key={i} text={p.text} /> : p.kind === "search" ? <ShortlistBlock key={i} data={p.data} /> : <CompareBlock key={i} data={p.data} />,
                )}
                {t.error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{t.error}</p>}
              </div>
            ),
          )}
          {status && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{status}</p>
          )}
          <div ref={bottom} />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
        className="sticky bottom-16 flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-card md:bottom-4"
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(draft);
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder={turns.length ? "Refine the search, or ask to compare cars…" : "What are you looking for?"}
          aria-label="Message Ask CarSwipe"
          className="max-h-40 min-h-10 resize-none border-0 shadow-none focus-visible:ring-0"
        />
        <Button type="submit" variant="brand" size="icon" className={cn("size-10 shrink-0 rounded-full")} disabled={busy || !draft.trim()} aria-label="Send">
          {busy ? <Loader2 className="animate-spin" /> : <ArrowUp />}
        </Button>
      </form>
    </div>
  );
}
