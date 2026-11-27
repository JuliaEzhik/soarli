import { buildCardSnapshot, createApplication, isFreshJob, type Analysis, type Application, type Job } from "@jobwise/core";
import { useMemo, useState } from "react";
import { createApplicationDoc } from "../services/data.ts";
import { useJobwise } from "../state/JobwiseProvider.tsx";
import { useAnalyses } from "../state/useAnalyses.ts";
import { WhereBadge } from "./Badge.tsx";
import { JobCard } from "./JobCard.tsx";
import { MotivationPanel } from "./MotivationPanel.tsx";
import { ResearchModal } from "./ResearchModal.tsx";

export function FeedView({
  jobs,
  applications,
  newIds,
  onSeed,
  onOpenSettings,
}: {
  jobs: Job[];
  applications: Application[];
  newIds: Set<string>;
  onSeed?: () => void;
  onOpenSettings?: () => void;
}) {
  const ctx = useJobwise();
  const { profile, registry, user, services, updateProfile, toast } = ctx;
  const [showFiltered, setShowFiltered] = useState(false);
  const [research, setResearch] = useState<{ company: string; role: string } | null>(null);

  const freshJobs = useMemo(() => jobs.filter((j) => isFreshJob(j)), [jobs]);
  const appliedJobIds = useMemo(() => new Set(applications.map((a) => a.jobId).filter(Boolean)), [applications]);
  const dismissed = useMemo(() => new Set(profile.dismissals.map((d) => d.jobId)), [profile.dismissals]);
  const candidates = useMemo(() => freshJobs.filter((j) => !appliedJobIds.has(j.id) && !dismissed.has(j.id)), [freshJobs, appliedJobIds, dismissed]);
  const { analyses, pending, running, paused, stop, run } = useAnalyses(candidates);

  const matches = candidates.filter((j) => analyses[j.id]?.passes);
  const filtered = candidates.filter((j) => analyses[j.id] && !analyses[j.id].passes);
  const unscored = candidates.filter((j) => !analyses[j.id]);
  const noCv = profile.cvText.trim().length < 50;
  const showCvHint = noCv && !profile.hideCvHint;

  async function markApplied(job: Job, analysis?: Analysis) {
    if (!user) return;
    const card = buildCardSnapshot(job, analysis ?? null);
    const app = createApplication({
      company_name: card.company,
      vacancy_title: card.title,
      linkedin_url: job.sourceId === "linkedin" ? job.url : "",
      position_url: card.applyUrl,
      job_description: job.description,
      required_skills: analysis?.parsed.skills ?? [],
      status: "applied",
      card,
      jobId: job.id,
    });
    await createApplicationDoc(services.db, user.uid, app, job.id);
    toast(`Moved “${card.title}” to My applications`, "success");
  }

  async function dismiss(job: Job, reason: string) {
    await updateProfile((p) => ({
      ...p,
      dismissals: [...p.dismissals, { jobId: job.id, title: job.title, company: job.company, reason, at: Date.now() }].slice(-300),
    }));
  }

  const renderCard = (job: Job) => {
    const a = analyses[job.id];
    return (
      <JobCard
        key={job.id}
        card={buildCardSnapshot(job, a ?? null)}
        source={registry.get(job.sourceId)}
        analysis={a}
        isNew={newIds.has(job.id)}
        onApplied={() => markApplied(job, a)}
        onDismiss={(r) => dismiss(job, r)}
        onCompany={() => setResearch({ company: job.company || a?.parsed.company || "", role: job.title || a?.parsed.title || "" })}
      />
    );
  };

  return (
    <section className="jw-feed" aria-labelledby="jw-feed-title">
      <MotivationPanel applications={applications} matches={matches.length} sentToday={freshJobs.length} />
      <header className="panel reading-toolbar jw-feed-toolbar">
        <div>
          <h2 className="panel-title" id="jw-feed-title">
            New positions
          </h2>
          <p className="panel-desc">
            {matches.length} matches today
            {running && pending > 0 && <> · scoring {pending} more…</>}
            {paused && pending > 0 && <> · paused · {pending} left</>}
          </p>
        </div>
        <div className="form-actions">
          {(running || (!paused && pending > 0)) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={stop}>
              Stop scoring
            </button>
          )}
          {(paused || (!running && unscored.length > 0)) && (
            <button type="button" className="btn btn-primary btn-sm" onClick={run}>
              {paused ? `Score ${unscored.length || "today's"} jobs` : `Score ${unscored.length} left`}
            </button>
          )}
          {onOpenSettings && (
            <button type="button" className="icon-btn" onClick={onOpenSettings} aria-label="Settings" title="Settings">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <path
                  d="M19.4 13.5a1.4 1.4 0 0 0 .3 1.5l.1.1a1.8 1.8 0 1 1-2.5 2.5l-.1-.1a1.4 1.4 0 0 0-1.5-.3 1.4 1.4 0 0 0-.8 1.3V18a1.8 1.8 0 1 1-3.6 0v-.1a1.4 1.4 0 0 0-.9-1.3 1.4 1.4 0 0 0-1.5.3l-.1.1a1.8 1.8 0 1 1-2.5-2.5l.1-.1a1.4 1.4 0 0 0 .3-1.5 1.4 1.4 0 0 0-1.3-.8H6a1.8 1.8 0 1 1 0-3.6h.1a1.4 1.4 0 0 0 1.3-.9 1.4 1.4 0 0 0-.3-1.5l-.1-.1a1.8 1.8 0 1 1 2.5-2.5l.1.1a1.4 1.4 0 0 0 1.5.3h.1a1.4 1.4 0 0 0 .8-1.3V6a1.8 1.8 0 1 1 3.6 0v.1a1.4 1.4 0 0 0 .8 1.3 1.4 1.4 0 0 0 1.5-.3l.1-.1a1.8 1.8 0 1 1 2.5 2.5l-.1.1a1.4 1.4 0 0 0-.3 1.5v.1a1.4 1.4 0 0 0 1.3.8H18a1.8 1.8 0 1 1 0 3.6h-.1a1.4 1.4 0 0 0-1.3.8Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
        </div>
      </header>

      {showCvHint && (
        <aside className="panel jw-hint" role="status">
          <span className="jw-hint-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 11v5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="12" cy="8" r="1.1" fill="currentColor" />
            </svg>
          </span>
          <p className="jw-hint-text">
            Import your CV in <strong>Settings</strong> to get match scores, gaps and CV tips. It stays on this device.
          </p>
          <button type="button" className="icon-btn jw-hint-close" aria-label="Dismiss" onClick={() => updateProfile((p) => ({ ...p, hideCvHint: true }))}>
            ×
          </button>
        </aside>
      )}

      <div className="jw-feed-list">
        {matches.map(renderCard)}
        {!matches.length && (
          <div className="panel empty-state">
            <h2 className="empty-title">
              {running || (!paused && pending > 0) ? "Scoring today's jobs on your device…" : paused && pending > 0 ? "Scoring paused" : "No matches from today yet"}
            </h2>
            <p className="empty-text">
              {paused && pending > 0
                ? "Hit Score to continue matching on this device. Only roles posted today are considered."
                : "Only roles posted today from your company feeds appear here. Older postings stay out of the way."}
            </p>
            {paused && unscored.length > 0 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={run}>
                Score {unscored.length} jobs
              </button>
            )}
            {!freshJobs.length && onSeed && (
              <button type="button" className="btn btn-primary btn-sm" onClick={onSeed}>
                Load demo jobs
              </button>
            )}
          </div>
        )}
      </div>

      {filtered.length > 0 && (
        <div className="jw-filtered">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowFiltered((v) => !v)}>
            {showFiltered ? "Hide" : "Show"} {filtered.length} filtered out on-device <WhereBadge where="LOCAL" engine="rules" />
          </button>
          {showFiltered && <div className="jw-feed-list is-filtered">{filtered.map(renderCard)}</div>}
        </div>
      )}

      {research && <ResearchModal company={research.company} role={research.role} onClose={() => setResearch(null)} />}
    </section>
  );
}
