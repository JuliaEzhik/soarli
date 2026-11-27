import type { CloudPreview } from "@jobwise/core";
import { useState } from "react";

/** "This is all the cloud sees" — shown before every cloud call; nothing is sent unless approved. */
export function PrivacyModal({ preview, onDecision }: { preview: CloudPreview; onDecision: (ok: boolean) => void }) {
  const [showRaw, setShowRaw] = useState(false);
  const blocked = preview.leaks.length > 0;
  return (
    <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onDecision(false)}>
      <section className="panel habit-modal jw-privacy-modal" role="dialog" aria-modal="true" aria-labelledby="jw-privacy-title">
        <header className="habit-modal-head">
          <div>
            <p className="habit-detail-kicker">Privacy preview · {preview.title}</p>
            <h2 className="panel-title" id="jw-privacy-title">
              This is all the cloud sees
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => onDecision(false)} aria-label="Cancel">
            ×
          </button>
        </header>
        <p className="field-hint">
          Destination: <strong>{preview.destination}</strong>
        </p>
        <dl className="jw-privacy-fields">
          {preview.fields.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
        {preview.notes.map((n) => (
          <p key={n} className="field-hint">
            ℹ️ {n}
          </p>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRaw((v) => !v)}>
          {showRaw ? "Hide" : "Show"} the exact text that will be sent
        </button>
        {showRaw && <pre className="jw-privacy-raw">{preview.prompt}</pre>}
        {blocked && (
          <p className="form-error">
            Blocked: the payload contains personal data ({preview.leaks.map((l) => l.kind).join(", ")}). Nothing will be sent.
          </p>
        )}
        <div className="form-actions" style={{ marginTop: "1rem" }}>
          <button type="button" className="btn btn-primary" disabled={blocked} onClick={() => onDecision(true)}>
            Approve &amp; send
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onDecision(false)}>
            Cancel
          </button>
          <span className="form-status">CV, salary floor and visa status stay on this device.</span>
        </div>
      </section>
    </div>
  );
}
