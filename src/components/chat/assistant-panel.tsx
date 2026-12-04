"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { askAssistant } from "@/app/actions/assistant";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const SUGGESTIONS = ["What's on my plate this week?", "Which festivals are coming up that clients could post about?", "Summarise how my clients are doing this month"];

export function AssistantPanel({ turns, enabled }: { turns: { id: string; role: string; body: string }[]; enabled: boolean }) {
  const [state, action, pending] = useActionState(askAssistant, undefined);
  const [text, setText] = useState("");
  const [sent, setSent] = useState("");
  const box = useRef<HTMLFormElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Braces matter: some browsers return a promise here, which React would treat as a cleanup function.
    end.current?.scrollIntoView({ block: "end" });
  }, [turns.length, pending]);

  const bubble = (role: string) => cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap", role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted");

  return (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {turns.length === 0 && !pending && (
          <div className="space-y-3 py-8 text-center">
            <p className="accent-serif text-3xl">Ask me anything.</p>
            <p className="text-sm text-neutral-500">I answer from what you can already see in this app: your work, your clients and shared documents.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" disabled={!enabled} onClick={() => setText(s)} className="cursor-pointer rounded-full border border-input px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50">{s}</button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t) => <p key={t.id} className={bubble(t.role)}>{t.body}</p>)}
        {pending && (
          <>
            <p className={bubble("user")}>{sent}</p>
            <p role="status" className={cn(bubble("assistant"), "animate-pulse")}>Thinking…</p>
          </>
        )}
        <div ref={end} />
      </div>
      <form
        ref={box}
        action={(form) => {
          setSent(String(form.get("question")));
          setText("");
          action(form);
        }}
        className="space-y-2 border-t p-3"
      >
        {state?.error && !pending && (
          <p role="alert" className="text-sm text-destructive">
            {state.error} <button type="button" className="cursor-pointer underline" onClick={() => setText(state.question ?? "")}>Put my question back</button>
          </p>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            name="question"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (text.trim() && !pending) box.current?.requestSubmit();
              }
            }}
            rows={2}
            disabled={!enabled}
            aria-label="Your question"
            placeholder={enabled ? "Ask about your work, a client, a policy, or ask for a draft" : "The assistant is not switched on yet"}
          />
          <Button type="submit" disabled={!enabled || pending || !text.trim()}>Ask</Button>
        </div>
        <p className="text-xs text-neutral-500">Check anything important before relying on it.</p>
      </form>
    </>
  );
}
