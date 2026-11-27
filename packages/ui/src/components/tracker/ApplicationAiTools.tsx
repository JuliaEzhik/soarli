import { detectLanguage, type Application, type Job } from "@jobwise/core";
import type { ChatSession } from "firebase/ai";
import { useEffect, useRef, useState } from "react";
import { CloudDeclined, cloudLinkedInMessage, startInterviewPrep } from "../../services/cloud.ts";
import { sendDirectApplication } from "../../services/data.ts";
import { useJobwise } from "../../state/JobwiseProvider.tsx";
import { WhereBadge } from "../Badge.tsx";
import { ResearchModal } from "../ResearchModal.tsx";
import { SimpleMarkdown } from "../SimpleMarkdown.tsx";

/** Cloud helpers for a tracked application. Each one shows the privacy preview first. */
export function ApplicationAiTools({ app, job, onUpdate }: { app: Application; job?: Job; onUpdate: (a: Application) => Promise<void> }) {
  const ctx = useJobwise();
  const [research, setResearch] = useState(false);
  const [prep, setPrep] = useState(false);
  const [direct, setDirect] = useState(false);
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => {
    if (!(e instanceof CloudDeclined)) ctx.toast(e instanceof Error ? e.message : String(e), "error");
  };

  async function rewriteMessage() {
    setBusy(true);
    try {
      const language = detectLanguage(app.job_description || app.vacancy_title);
      const text = await cloudLinkedInMessage(ctx, { title: app.vacancy_title, company: app.company_name }, { language, hrContact: app.card?.hrContact ?? null });
      if (app.card) await onUpdate({ ...app, card: { ...app.card, linkedinMessage: text } });
      ctx.toast("New LinkedIn message drafted in the cloud", "success");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="jw-ai-tools">
      <h4 className="jw-md-h">AI helpers</h4>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResearch(true)}>
          Research company ☁️
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPrep(true)}>
          Interview prep chat ☁️
        </button>
        {app.card && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={rewriteMessage}>
            Redraft message ☁️
          </button>
        )}
        {job?.directApply && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDirect(true)}>
            Direct apply…
          </button>
        )}
      </div>
      <p className="field-hint">☁️ = cloud. You see exactly what is sent before anything leaves this device.</p>
      {research && <ResearchModal company={app.company_name} role={app.vacancy_title} onClose={() => setResearch(false)} />}
      {prep && <InterviewPrep app={app} onClose={() => setPrep(false)} />}
      {direct && job && <DirectApplyModal job={job} onClose={() => setDirect(false)} />}
    </div>
  );
}

function InterviewPrep({ app, onClose }: { app: Application; onClose: () => void }) {
  const ctx = useJobwise();
  const [chat, setChat] = useState<ChatSession | null>(null);
  const [log, setLog] = useState<Array<{ role: "you" | "coach"; text: string }>>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startInterviewPrep(ctx, { title: app.vacancy_title, company: app.company_name })
      .then(async (c) => {
        setChat(c);
        setBusy(true);
        const r = await c.sendMessage("Start: ask me the first interview question.");
        setLog([{ role: "coach", text: r.response.text() }]);
        setBusy(false);
      })
      .catch((e) => {
        if (!(e instanceof CloudDeclined)) ctx.toast(e instanceof Error ? e.message : String(e), "error");
        onClose();
      });
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!chat || !input.trim()) return;
    const text = input.trim();
    setInput("");
    setLog((l) => [...l, { role: "you", text }]);
    setBusy(true);
    try {
      const r = await chat.sendMessage(text);
      setLog((l) => [...l, { role: "coach", text: r.response.text() }]);
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  }

  if (!chat) return null;
  return (
    <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel habit-modal jw-research-modal" role="dialog" aria-modal="true">
        <header className="habit-modal-head">
          <div>
            <p className="habit-detail-kicker">Interview prep · {app.company_name}</p>
            <h2 className="panel-title">
              {app.vacancy_title} <WhereBadge where="CLOUD" engine="cloud" />
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="jw-chat">
          {log.map((m, i) => (
            <div key={i} className={`jw-chat-msg is-${m.role}`}>
              {m.role === "coach" ? <SimpleMarkdown text={m.text} /> : <p>{m.text}</p>}
            </div>
          ))}
          {busy && <p className="field-hint">Thinking…</p>}
        </div>
        <form className="jw-chat-form" onSubmit={send}>
          <input className="input" placeholder="Your answer (avoid personal details)" value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            Send
          </button>
        </form>
      </section>
    </div>
  );
}

/** Sends only what the candidate ticks: a note, optionally the CV text, optionally a contact line. */
function DirectApplyModal({ job, onClose }: { job: Job; onClose: () => void }) {
  const { services, user, profile, toast } = useJobwise();
  const [note, setNote] = useState("");
  const [contact, setContact] = useState("");
  const [includeCv, setIncludeCv] = useState(false);
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!confirm(`Send this to ${job.company}? Only the items shown here are sent.`)) return;
    setBusy(true);
    try {
      await sendDirectApplication(services.db, user.uid, job.id, { note: note.trim(), contact: contact.trim(), cvText: includeCv ? profile.cvText : "" });
      toast(`Sent to ${job.company}`, "success");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel habit-modal jobs-modal" role="dialog" aria-modal="true">
        <header className="habit-modal-head">
          <h2 className="panel-title">Direct apply · {job.company}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            ×
          </button>
        </header>
        <form className="form-stack" onSubmit={send}>
          <p className="field-hint">This employer accepts direct applications. Nothing is sent unless you press Send, and only what you fill in below.</p>
          <label className="field">
            <span className="field-label">Note to the employer</span>
            <textarea className="input textarea" rows={4} required maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">How to reach you</span>
            <input className="input" maxLength={200} placeholder="email or phone" value={contact} onChange={(e) => setContact(e.target.value)} />
          </label>
          <label className="checkbox-field">
            <input type="checkbox" checked={includeCv} disabled={!profile.cvText} onChange={(e) => setIncludeCv(e.target.checked)} />
            <span>Attach my CV ({profile.cvFileName || "imported text"}){!profile.cvText && " — import one in Settings first"}</span>
          </label>
          {includeCv && <pre className="jw-preview-text">{profile.cvText.slice(0, 1200)}{profile.cvText.length > 1200 ? "…" : ""}</pre>}
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Send
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
