import { buildCardSnapshot, createApplication, type Analysis, type Application, type Job } from "@jobwise/core";
import { useMemo, useState } from "react";
import { CloudDeclined, compareJobs } from "../services/cloud.ts";
import { createApplicationDoc } from "../services/data.ts";
import { useJobwise } from "../state/JobwiseProvider.tsx";
import { useAnalyses } from "../state/useAnalyses.ts";
import { AddJobModal } from "./AddJobModal.tsx";
import { WhereBadge } from "./Badge.tsx";
import { JobCard } from "./JobCard.tsx";
import { ResearchModal } from "./ResearchModal.tsx";
import { SimpleMarkdown } from "./SimpleMarkdown.tsx";

export function FeedView({
  jobs,
  applications,
  newIds,
  onSeed,
}: {
  jobs: Job[];
  applications: Application[];
  newIds: Set<string>;
  onSeed?: () => void;
}) {
  const ctx = useJobwise();
  const { profile, registry, user, services, updateProfile, toast } = ctx;
  const [showFiltered, setShowFiltered] = useState(false);
  const [adding, setAdding] = useState(false);
  const [research, setResearch] = useState<{ company: string; role: string } | null>(null);
  const [comparison, setComparison] = useState<string | null>(null);

  const appliedJobIds = useMemo(() => new Set(applications.map((a) => a.jobId).filter(Boolean)), [applications]);
  const dismissed = useMemo(() => new Set(profile.dismissals.map((d) => d.jobId)), [profile.dismissals]);
  const candidates = useMemo(() => jobs.filter((j) => !appliedJobIds.has(j.id) && !dismissed.has(j.id)), [jobs, appliedJobIds, dismissed]);
  const { analyses, pending } = useAnalyses(candidates);

  const matches = candidates.filter((j) => analyses[j.id]?.passes);
  const filtered = candidates.filter((j) => analyses[j.id] && !analyses[j.id].passes);
  const noCv = profile.cvText.trim().length < 50;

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
    await updateProfile((p) => ({ ...p, dismissals: [...p.dismissals, { jobId: job.id, title: job.title, reason, at: Date.now() }].slice(-300) }));
  }

  async function runCompare() {
    const top = matches.slice(0, 15).map((j) => ({ title: j.title, company: j.company, location: j.location, skills: analyses[j.id].parsed.skills, score: analyses[j.id].fit.score }));
    if (top.length < 2) return toast("Need at least two matches to compare.", "error");
    try {
      setComparison(await compareJobs(ctx, top));
    } catch (e) {
      if (!(e instanceof CloudDeclined)) toast(e instanceof Error ? e.message : String(e), "error");
    }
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
      <header className="panel reading-toolbar jw-feed-toolbar">
        <div>
          <h2 className="panel-title" id="jw-feed-title">
            New positions
          </h2>
          <p className="panel-desc">
            {matches.length} matches · newest first · scored on this device
            {pending > 0 && <> · scoring {pending} more locally…</>}
          </p>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}>
            + Add a job
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={runCompare} title="Cloud, anonymized profile only">
            Compare top jobs ☁️
          </button>
        </div>
      </header>

      {noCv && (
        <p className="panel jw-hint">
          Import your CV in <strong>Settings</strong> to get match scores, gaps and CV tips. It stays on this device.
        </p>
      )}

      <div className="jw-feed-list">
        {matches.map(renderCard)}
        {!matches.length && (
          <div className="panel empty-state">
            <h2 className="empty-title">{pending ? "Scoring jobs on your device…" : "No matches yet"}</h2>
            <p className="empty-text">New jobs from your company feeds appear here live. Only fits that pass your dealbreakers are shown.</p>
            {!jobs.length && onSeed && (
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

      {adding && <AddJobModal onClose={() => setAdding(false)} />}
      {research && <ResearchModal company={research.company} role={research.role} onClose={() => setResearch(null)} />}
      {comparison && (
        <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setComparison(null)}>
          <section className="panel habit-modal jw-research-modal" role="dialog" aria-modal="true">
            <header className="habit-modal-head">
              <h2 className="panel-title">
                Job comparison <WhereBadge where="CLOUD" engine="cloud" />
              </h2>
              <button type="button" className="icon-btn" onClick={() => setComparison(null)}>
                ×
              </button>
            </header>
            <SimpleMarkdown text={comparison} />
          </section>
        </div>
      )}
    </section>
  );
}
