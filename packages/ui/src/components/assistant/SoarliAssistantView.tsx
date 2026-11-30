import type { Application, Job } from "@soarli/core";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FeedDoc } from "../../services/data.ts";
import { loadAudit } from "../../services/assistant/audit.ts";
import { loadConversations, MAX_MESSAGES_PER_CHAT, saveConversations, type AssistantConversation } from "../../services/assistant/history.ts";
import {
  ASSISTANT_TURN_TIMEOUT_MS,
  handleAssistantTurn,
  type AssistantRuntimeState,
} from "../../services/assistant/orchestrator.ts";
import type { AssistantMessage } from "../../services/assistant/types.ts";
import { useSoarli } from "../../state/SoarliProvider.tsx";
import { BrandMark } from "../BrandMark.tsx";
import { AssistantComposer } from "./AssistantComposer.tsx";
import { AssistantMessageList } from "./AssistantMessageList.tsx";

const STARTERS: Array<{ label: string; hint: string; prompt: string }> = [
  {
    label: "Status overview",
    hint: "See every stage at a glance",
    prompt: "In which statuses have I applications?",
  },
  {
    label: "Next interview",
    hint: "What’s coming up soon",
    prompt: "When is my next interview?",
  },
  {
    label: "Any offers?",
    hint: "Check offer status",
    prompt: "Any offers?",
  },
  {
    label: "This week’s interviews",
    hint: "List what’s scheduled",
    prompt: "Which interviews do I have next week?",
  },
  {
    label: "Log an application",
    hint: "Add a new tracker entry",
    prompt: "I just applied for a Product Manager position at Siemens.",
  },
  {
    label: "Paste a recruiting email",
    hint: "I’ll sort status or interview",
    prompt: "I received a rejection from Microsoft.",
  },
];

const SUGGESTIONS_HIDDEN_KEY = "soarli:assistant:suggestionsHidden";

function loadSuggestionsHidden(): boolean {
  try {
    return localStorage.getItem(SUGGESTIONS_HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

function hello(): AssistantMessage {
  return {
    id: "hello",
    role: "assistant",
    at: Date.now(),
    status: "done",
    text: "Hi, I’m Soarli. I can manage your applications, statuses, interviews, and recruiting messages using your real tracker data.",
  };
}

function conversationTitle(messages: AssistantMessage[]): string {
  const firstUser = messages.find((m) => m.role === "user");
  if (!firstUser) return "New chat";
  const text = firstUser.text.trim();
  return text.length > 44 ? `${text.slice(0, 44)}…` : text;
}

function makeConversation(seed = hello()): AssistantConversation {
  return {
    id: Math.random().toString(36).slice(2, 10),
    title: "New chat",
    updatedAt: Date.now(),
    messages: [seed],
    lastUserText: "",
  };
}

export function SoarliAssistantView({ applications, feeds, jobs }: { applications: Application[]; feeds: FeedDoc[]; jobs: Job[] }) {
  const ctx = useSoarli();
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [suggestionsHidden, setSuggestionsHidden] = useState(loadSuggestionsHidden);
  const [conversations, setConversations] = useState<AssistantConversation[]>([makeConversation()]);
  const [activeId, setActiveId] = useState<string>(conversations[0].id);
  const [runtime, setRuntime] = useState<AssistantRuntimeState>({
    pendingConfirmation: null,
    actionAudit: [],
    pendingTemporaryClarification: null,
    pendingIncompleteCreate: null,
    pendingRejection: null,
    pendingApplyConfirm: null,
    pendingInterview: null,
    lastFocusedCompany: null,
    lastInterviewList: null,
    lastInterviewFocusIndex: null,
    activeInterview: null,
  });
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;
  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];

  function setSuggestionsVisible(visible: boolean) {
    setSuggestionsHidden(!visible);
    try {
      localStorage.setItem(SUGGESTIONS_HIDDEN_KEY, visible ? "0" : "1");
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    loadAudit(ctx.services.local).then((rows) => setRuntime((r) => ({ ...r, actionAudit: rows })));
    loadConversations(ctx.services.local).then((rows) => {
      if (!rows.length) return;
      setConversations(rows);
      setActiveId(rows[0].id);
      const first = rows[0];
      if (first?.activeInterview || first?.lastFocusedCompany) {
        setRuntime((r) => ({
          ...r,
          activeInterview: first.activeInterview ?? null,
          lastFocusedCompany: first.lastFocusedCompany ?? null,
        }));
      }
    });
  }, [ctx.services.local]);

  useEffect(() => {
    void saveConversations(ctx.services.local, conversations);
  }, [ctx.services.local, conversations]);

  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocusMode(false);
    };
    document.body.classList.add("jw-assistant-focus-open");
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("jw-assistant-focus-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [focusMode]);

  const suggestions = useMemo(() => STARTERS, []);

  function updateActive(mutator: (prev: AssistantConversation) => AssistantConversation) {
    setConversations((rows) =>
      rows
        .map((r) => {
          if (r.id !== activeId) return r;
          const next = mutator(r);
          return {
            ...next,
            messages: next.messages.length > MAX_MESSAGES_PER_CHAT ? next.messages.slice(-MAX_MESSAGES_PER_CHAT) : next.messages,
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    );
  }

  function resetPendingRuntime(preserveFrom?: AssistantConversation | null) {
    setRuntime((r) => ({
      ...r,
      pendingConfirmation: null,
      pendingTemporaryClarification: null,
      pendingIncompleteCreate: null,
      pendingRejection: null,
      pendingApplyConfirm: null,
      pendingInterview: null,
      lastInterviewList: null,
      lastInterviewFocusIndex: null,
      // Keep per-chat focus so follow-ups like “change the date …” still work after chat switch/reload.
      lastFocusedCompany: preserveFrom?.lastFocusedCompany ?? null,
      activeInterview: preserveFrom?.activeInterview ?? null,
    }));
  }

  function startNewChat() {
    const convo = makeConversation();
    setConversations((rows) => [convo, ...rows]);
    setActiveId(convo.id);
    resetPendingRuntime(null);
  }

  function deleteChat(id: string) {
    const target = conversations.find((c) => c.id === id);
    const label = target?.title?.trim() || "New chat";
    if (!window.confirm(`Delete chat “${label}”? This can’t be undone.`)) return;

    setConversations((rows) => {
      const next = rows.filter((c) => c.id !== id);
      if (!next.length) {
        const fresh = makeConversation();
        setActiveId(fresh.id);
        resetPendingRuntime(null);
        return [fresh];
      }
      if (id === activeId) {
        setActiveId(next[0].id);
        resetPendingRuntime(next[0]);
      }
      return next;
    });
  }

  function stopGenerating() {
    abortRef.current?.abort(new DOMException("Stopped", "AbortError"));
  }

  async function submit(text: string) {
    if (!active || busy) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const timeoutId = window.setTimeout(() => {
      ac.abort(new DOMException("Timed out after 10 minutes (ChatGPT-style limit).", "TimeoutError"));
    }, ASSISTANT_TURN_TIMEOUT_MS);

    const userMsg: AssistantMessage = { id: Math.random().toString(36).slice(2), role: "user", text, at: Date.now(), status: "done" };
    const priorMessages = active.messages;
    updateActive((prev) => ({
      ...prev,
      title: conversationTitle([...prev.messages, userMsg]),
      updatedAt: Date.now(),
      lastUserText: text,
      messages: [...prev.messages, userMsg, { id: "pending", role: "assistant", text: "Thinking…", at: Date.now(), status: "pending" }],
    }));
    setBusy(true);
    try {
      // Prefer live runtime; fall back to per-chat persisted focus after reload/chat switch.
      const runtimeForTurn = {
        ...runtimeRef.current,
        activeInterview: runtimeRef.current.activeInterview ?? active.activeInterview ?? null,
        lastFocusedCompany: runtimeRef.current.lastFocusedCompany ?? active.lastFocusedCompany ?? null,
      };
      runtimeRef.current = runtimeForTurn;
      const out = await handleAssistantTurn({
        text,
        ctx,
        applications,
        feeds,
        jobs,
        runtime: runtimeForTurn,
        recentMessages: [...priorMessages, userMsg].slice(-14),
        signal: ac.signal,
      });
      if (ac.signal.aborted) throw ac.signal.reason ?? new DOMException("Stopped", "AbortError");
      runtimeRef.current = out.runtime;
      setRuntime(out.runtime);
      updateActive((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        activeInterview: out.runtime.activeInterview,
        lastFocusedCompany: out.runtime.lastFocusedCompany,
        messages: [...prev.messages.filter((x) => x.id !== "pending"), out.reply],
      }));
    } catch (e) {
      const aborted = ac.signal.aborted || (e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError"));
      const timedOut = e instanceof DOMException && e.name === "TimeoutError";
      const errText = timedOut
        ? "Stopped — this reply took longer than 10 minutes (same default as ChatGPT)."
        : aborted
          ? "Stopped."
          : e instanceof Error
            ? e.message
            : String(e);
      updateActive((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        messages: [
          ...prev.messages.filter((x) => x.id !== "pending"),
          {
            id: Math.random().toString(36),
            role: "assistant",
            text: errText,
            at: Date.now(),
            status: aborted ? "done" : "error",
          },
        ],
      }));
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === ac) abortRef.current = null;
      setBusy(false);
    }
  }

  if (!active) return null;

  const historyPanel = (
    <article className="panel jw-assistant-history">
      <div className="jw-assistant-history-head">
        <p className="jw-tracker-kicker">Chats</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={startNewChat}>
          New chat
        </button>
      </div>
      <ul className="jw-assistant-history-list">
        {conversations.map((c) => (
          <li key={c.id} className={`jw-assistant-chat-item${c.id === activeId ? " is-active" : ""}`}>
            <button
              type="button"
              className="jw-assistant-chat-row"
              onClick={() => {
                if (c.id !== activeId) resetPendingRuntime(c);
                setActiveId(c.id);
              }}
            >
              <span className="jw-assistant-chat-main">
                <span className="jw-assistant-chat-title">{c.title || "New chat"}</span>
                <span className="jw-assistant-chat-meta">
                  {new Date(c.updatedAt).toLocaleString()} · {c.messages.filter((m) => m.role !== "system").length} msgs
                </span>
              </span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm jw-assistant-chat-delete"
              aria-label={`Delete chat ${c.title || "New chat"}`}
              title="Delete chat"
              onClick={(e) => {
                e.stopPropagation();
                deleteChat(c.id);
              }}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path
                  d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v9h-2V9zm4 0h2v9h-2V9zM7 9h2v9H7V9zm-1 12h12a1 1 0 0 0 1-1V7H5v13a1 1 0 0 0 1 1z"
                  fill="currentColor"
                />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </article>
  );

  const chatPanel = (
    <article className="panel jw-assistant-chat">
      <div className="jw-assistant-chat-top">
        <div className="jw-assistant-chat-top-copy">
          <p className="jw-tracker-kicker">Conversation</p>
          <h3 className="jw-assistant-chat-heading">{active.title || "New chat"}</h3>
        </div>
        <div className="jw-assistant-chat-top-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm jw-assistant-focus-toggle"
            onClick={() => setFocusMode((v) => !v)}
            aria-pressed={focusMode}
            aria-label={focusMode ? "Exit big screen" : "Open big screen"}
            title={focusMode ? "Exit big screen (Esc)" : "Open big screen"}
          >
            {focusMode ? (
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M9 3v2H5.4L9 8.6 7.6 10 4 6.4V10H2V3h7zm6 0h7v7h-2V6.4L16.4 10 15 8.6 18.6 5H15V3zM7.6 14 9 15.4 5.4 19H9v2H2v-7h2v3.6L7.6 14zM15 15.4 16.4 14 20 17.6V14h2v7h-7v-2h3.6L15 15.4z"
                  fill="currentColor"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M3 3h7v2H5.4L9 8.6 7.6 10 4 6.4V10H2V3h1zm11 0h7v7h-2V6.4L15.4 10 14 8.6 17.6 5H14V3zm-7 11 1.4 1.4L4 19.6V16H2v7h7v-2H5.4L10 15.4 8.6 14 4.4 18.2zm9.4 0L17 14l4.2 4.2H17v2h7v-7h-2v3.6L16.4 14z"
                  fill="currentColor"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
      <AssistantMessageList messages={active.messages} busy={busy} onChoice={(value) => void submit(value)} />
      {!suggestionsHidden ? (
        <div className="jw-assistant-suggestions">
          <div className="jw-assistant-suggestions-head">
            <div className="jw-assistant-suggestions-copy">
              <span className="jw-assistant-suggestions-label">Try asking</span>
              <span className="jw-assistant-suggestions-sub">Tap a prompt — I’ll answer from your tracker</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm jw-assistant-suggestions-close"
              aria-label="Hide suggestions"
              onClick={() => setSuggestionsVisible(false)}
            >
              ×
            </button>
          </div>
          <div className="jw-assistant-suggestions-list">
            {suggestions.slice(0, 6).map((s) => (
              <button
                key={s.prompt}
                type="button"
                className="jw-assistant-suggestion"
                onClick={() => submit(s.prompt)}
                disabled={busy}
                title={s.prompt}
              >
                <span className="jw-assistant-suggestion-label">{s.label}</span>
                <span className="jw-assistant-suggestion-hint">{s.hint}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm jw-assistant-suggestions-show" onClick={() => setSuggestionsVisible(true)}>
          Show suggestions
        </button>
      )}
      {focusMode ? (
        <div className="jw-assistant-compose-row">
          <div className="jw-assistant-compose-main">
            <AssistantComposer busy={busy} onSend={submit} onStop={stopGenerating} />
          </div>
          <div className="jw-assistant-compose-mascot" aria-hidden="true">
            <exode-mascot mascot="ip-2005" src="/mascots/ip-2005.bexode" style={{ width: 160 }} />
          </div>
        </div>
      ) : (
        <AssistantComposer busy={busy} onSend={submit} onStop={stopGenerating} />
      )}
    </article>
  );

  return (
    <section className={`jw-assistant jw-assistant-green${focusMode ? " is-focus" : ""}`} aria-label="Soarli assistant">
      {!focusMode ? (
        <header className="jw-assistant-head">
          <div className="jw-assistant-head-copy">
            <p className="jw-eyebrow">
              <span>AI Assistant</span>
            </p>
            <h2 className="jw-assistant-hello">
              Hi! my name is
              <br />
              <BrandMark />
            </h2>
            <p className="jw-assistant-sign">I am here to help you</p>
          </div>
          {/* src is same-origin; Exode CDN CORS only allows app.exodeui.com */}
          <exode-mascot mascot="ip-2005" src="/mascots/ip-2005.bexode" style={{ width: 200 }} />
        </header>
      ) : null}

      <div className="jw-assistant-layout">
        {historyPanel}
        {chatPanel}
      </div>
    </section>
  );
}
