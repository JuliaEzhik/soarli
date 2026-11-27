import type { Analysis, DealbreakerHit, Engine, JobCardSnapshot, JobSource, Where } from "@jobwise/core";
import { useState, type ReactNode } from "react";
import { WhereBadge } from "./Badge.tsx";

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm jw-copy"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

/**
 * Card body with exactly the Telegram post structure:
 * source icon + title link, company · location, fit summary, 🧩 Missing, ✍️ CV tip,
 * plus 👤 HR contact, 💬 LinkedIn message and 🎯 Match.
 */
export function JobCardBody({
  card,
  source,
  fitEngine,
  messageBy = "LOCAL",
  onCompany,
}: {
  card: JobCardSnapshot;
  source: JobSource;
  fitEngine?: Engine;
  messageBy?: Where;
  onCompany?: () => void;
}) {
  const hr = card.hrContact;
  return (
    <div className="jw-card-body">
      <h3 className="jw-card-title">
        <span className="jw-source-icon" title={source.name} aria-label={source.name}>
          {source.icon}
        </span>{" "}
        <a href={card.url} target="_blank" rel="noopener noreferrer">
          {card.title}
        </a>
      </h3>
      <p className="jw-card-company">
        {onCompany ? (
          <button type="button" className="jw-company-link" onClick={onCompany} title="Research this company (cloud, with preview)">
            <strong>{card.company}</strong>
          </button>
        ) : (
          <strong>{card.company}</strong>
        )}
        {card.location ? ` · ${card.location}` : ""}
      </p>
      <p className="jw-card-summary">{card.summary}</p>
      {card.missing && <p>🧩 Missing: {card.missing}</p>}
      {card.cvTip && <p>✍️ CV tip: {card.cvTip}</p>}
      {hr && (
        <p>
          👤 HR contact: {[hr.name, hr.role].filter(Boolean).join(" – ")}
          {hr.url && (
            <>
              {" – "}
              <a href={hr.url} target="_blank" rel="noopener noreferrer">
                {hr.url.replace(/^https?:\/\/(www\.)?/, "")}
              </a>
            </>
          )}
        </p>
      )}
      {card.linkedinMessage && (
        <div className="jw-card-message">
          <p>
            💬 LinkedIn message: <span className="jw-message-text">“{card.linkedinMessage}”</span> {messageBy === "CLOUD" && <WhereBadge where="CLOUD" engine="cloud" />}
          </p>
          <CopyButton text={card.linkedinMessage} />
        </div>
      )}
      {card.matchScore > 0 && (
        <p className="jw-card-match">
          🎯 Match: {card.matchScore}% <WhereBadge where={card.matchBy} engine={fitEngine} />
        </p>
      )}
    </div>
  );
}

export function DealbreakerLine({ hits }: { hits: DealbreakerHit[] }) {
  if (!hits.length) return null;
  return (
    <p className="jw-dealbreaker">
      ⛔ Dealbreaker: {hits.map((h) => h.reason).join("; ")} <WhereBadge where="LOCAL" engine="rules" />
    </p>
  );
}

export function JobCard({
  card,
  source,
  analysis,
  isNew,
  onApplied,
  onDismiss,
  onCompany,
  footer,
}: {
  card: JobCardSnapshot;
  source: JobSource;
  analysis?: Analysis;
  isNew?: boolean;
  onApplied?: () => void;
  onDismiss?: (reason: string) => void;
  onCompany?: () => void;
  /** Replaces the ✅/❌ buttons (e.g. "Add to tracker" in the extension). */
  footer?: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <article className={`panel jw-card${isNew ? " is-new" : ""}`}>
      {isNew && <span className="jw-new-badge">new</span>}
      <JobCardBody card={card} source={source} fitEngine={analysis?.fitEngine} messageBy={analysis?.messageBy} onCompany={onCompany} />
      {analysis && <DealbreakerLine hits={analysis.dealbreakers} />}
      <p className="jw-apply-line">
        📝{" "}
        <a href={card.applyUrl || card.url} target="_blank" rel="noopener noreferrer">
          Application form
        </a>
      </p>
      <p className="field-hint jw-apply-note">Apply yourself on the platform. We never submit applications for you.</p>
      {footer ?? (
        <div className="jw-card-actions">
          {asking ? (
            <form
              className="jw-dismiss-form"
              onSubmit={(e) => {
                e.preventDefault();
                onDismiss?.(reason.trim());
              }}
            >
              <input className="input input-sm" autoFocus maxLength={140} placeholder="Why not? (optional, stays on this device)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button type="submit" className="btn btn-ghost btn-sm">
                Hide
              </button>
            </form>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={onApplied}>
                ✅ Applied
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(true)}>
                ❌ Not for me
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
