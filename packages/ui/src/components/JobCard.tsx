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

function ScoreRound({ score, where, engine }: { score: number; where?: Where; engine?: Engine }) {
  const label =
    score > 0
      ? `Match ${score}%${engine === "nano" ? " · Gemini Nano" : engine === "rules" ? " · on-device rules" : where === "CLOUD" ? " · cloud" : ""}`
      : "No match score yet";
  return (
    <span className={`jw-score-round${score > 0 ? "" : " is-empty"}`} title={label} aria-label={label}>
      {score > 0 ? score : "—"}
    </span>
  );
}

/** Full Telegram-style detail block (summary, gaps, tip, HR, message). Used in tracker. */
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
      {card.summary && <p className="jw-card-summary">{card.summary}</p>}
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

function JobDetailModal({
  card,
  source,
  analysis,
  onCompany,
  onClose,
  onApplied,
  onDismiss,
}: {
  card: JobCardSnapshot;
  source: JobSource;
  analysis?: Analysis;
  onCompany?: () => void;
  onClose: () => void;
  onApplied?: () => void;
  onDismiss?: (reason: string) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const hr = card.hrContact;

  return (
    <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel habit-modal jw-job-modal" role="dialog" aria-modal="true" aria-labelledby="jw-job-modal-title">
        <header className="jw-overview-hero jw-job-modal-hero">
          <p className="jw-eyebrow">
            <span>{source.name}</span>
            {card.matchScore > 0 && <span>{card.matchScore}% match</span>}
          </p>
          <div className="jw-overview-hero-row">
            <h2 id="jw-job-modal-title" className="jw-job-modal-title">
              <a href={card.url} target="_blank" rel="noopener noreferrer">
                {card.title}
              </a>
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>
          <p className="jw-overview-lead">
            {onCompany ? (
              <button type="button" className="jw-company-link jw-job-modal-company" onClick={onCompany}>
                {card.company || "Company"}
              </button>
            ) : (
              <strong>{card.company || "Company"}</strong>
            )}
            {card.location ? ` · ${card.location}` : ""}
          </p>
        </header>

        <div className="jw-overview-body jw-job-modal-body">
          {card.summary && (
            <div className="jw-job-modal-block">
              <h3 className="jw-overview-block-title">Fit</h3>
              <p className="jw-card-summary">{card.summary}</p>
            </div>
          )}

          {card.missing && (
            <div className="jw-job-modal-block">
              <h3 className="jw-overview-block-title">Missing</h3>
              <p>🧩 {card.missing}</p>
            </div>
          )}

          {card.cvTip && (
            <div className="jw-job-modal-block">
              <h3 className="jw-overview-block-title">CV tip</h3>
              <p>✍️ {card.cvTip}</p>
            </div>
          )}

          {hr && (
            <div className="jw-job-modal-block">
              <h3 className="jw-overview-block-title">HR contact</h3>
              <p>
                👤 {[hr.name, hr.role].filter(Boolean).join(" – ")}
                {hr.url && (
                  <>
                    {" – "}
                    <a href={hr.url} target="_blank" rel="noopener noreferrer">
                      {hr.url.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  </>
                )}
              </p>
            </div>
          )}

          {card.linkedinMessage && (
            <div className="jw-job-modal-block">
              <h3 className="jw-overview-block-title">LinkedIn message</h3>
              <div className="jw-card-message">
                <p>
                  <span className="jw-message-text">“{card.linkedinMessage}”</span>{" "}
                  {analysis?.messageBy === "CLOUD" && <WhereBadge where="CLOUD" engine="cloud" />}
                </p>
                <CopyButton text={card.linkedinMessage} />
              </div>
            </div>
          )}

          {analysis && <DealbreakerLine hits={analysis.dealbreakers} />}

          <p className="jw-apply-line">
            📝{" "}
            <a href={card.applyUrl || card.url} target="_blank" rel="noopener noreferrer">
              Application form
            </a>
          </p>
          <p className="field-hint jw-apply-note">Apply yourself on the platform. We never submit applications for you.</p>
        </div>

        {(onApplied || onDismiss) && (
          <div className="jw-job-modal-actions">
            {asking ? (
              <form
                className="jw-dismiss-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  onDismiss?.(reason.trim());
                  onClose();
                }}
              >
                <input className="input input-sm" autoFocus maxLength={140} placeholder="Why not? (optional, stays on this device)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <button type="submit" className="btn btn-ghost btn-sm">
                  Hide
                </button>
              </form>
            ) : (
              <>
                {onApplied && (
                  <button
                    type="button"
                    className="btn btn-applied btn-sm"
                    onClick={() => {
                      onApplied();
                      onClose();
                    }}
                  >
                    ✅ Applied
                  </button>
                )}
                {onDismiss && (
                  <button type="button" className="btn btn-pass btn-sm" onClick={() => setAsking(true)}>
                    ❌ Not for me
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * Feed card face is always the same fields; longer fit notes open in a modal (like Day overview).
 */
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
  const [open, setOpen] = useState(false);
  return (
    <>
      <article
        className={`panel jw-card${isNew ? " is-new" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {isNew && <span className="jw-new-badge">new</span>}
        <div className="jw-card-face">
          <div className="jw-card-top">
            <h3 className="jw-card-title">
              <span className="jw-source-icon" title={source.name} aria-label={source.name}>
                {source.icon}
              </span>{" "}
              <a href={card.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                {card.title}
              </a>
            </h3>
            <ScoreRound score={card.matchScore} where={card.matchBy} engine={analysis?.fitEngine} />
          </div>

          <p className="jw-card-company">
            {onCompany ? (
              <button
                type="button"
                className="jw-company-link"
                onClick={(e) => {
                  e.stopPropagation();
                  onCompany();
                }}
                title="Research this company (cloud, with preview)"
              >
                <strong>{card.company || "Company"}</strong>
              </button>
            ) : (
              <strong>{card.company || "Company"}</strong>
            )}
          </p>

          <p className="jw-card-location">{card.location || "Location not listed"}</p>

          <p className="jw-card-posted">{card.postedLabel || "Posted recently"}</p>

          <p className="jw-apply-line">
            📝{" "}
            <a href={card.applyUrl || card.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
              Application form
            </a>
          </p>
        </div>

        <div className="jw-card-footer" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="icon-btn jw-view-more" onClick={() => setOpen(true)} aria-label="View more" title="View more">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 10.5v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="12" cy="8.2" r="1" fill="currentColor" />
            </svg>
          </button>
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
                  <button type="button" className="btn btn-applied btn-sm" onClick={onApplied}>
                    ✅ Applied
                  </button>
                  <button type="button" className="btn btn-pass btn-sm" onClick={() => setAsking(true)}>
                    ❌ Not for me
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </article>

      {open && (
        <JobDetailModal
          card={card}
          source={source}
          analysis={analysis}
          onCompany={onCompany}
          onClose={() => setOpen(false)}
          onApplied={onApplied}
          onDismiss={onDismiss}
        />
      )}
    </>
  );
}
