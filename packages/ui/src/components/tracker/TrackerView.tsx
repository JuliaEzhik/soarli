import {
  APP_RESULTS,
  APP_STATUSES,
  changeStatus,
  createApplication,
  deleteStatusEvent,
  deleteStep,
  todayIso,
  trackerTotals,
  updateStatusEventDate,
  upsertStep,
  type Application,
  type AppResult,
  type AppStatus,
  type InterviewStep,
  type Job,
} from "@jobwise/core";
import { useEffect, useMemo, useState } from "react";
import { createApplicationDoc, deleteApplication, saveApplication } from "../../services/data.ts";
import { useJobwise } from "../../state/JobwiseProvider.tsx";
import { ApplicationAiTools } from "./ApplicationAiTools.tsx";
import { JobCardBody } from "../JobCard.tsx";
import { T } from "./labels.ts";
import { Roadmap, roadmapSummary } from "./Roadmap.tsx";
import { StepModal } from "./StepModal.tsx";

type Filter = "all" | AppStatus;
const FILTERS: Filter[] = ["all", "pre_applied", "applied", "interviewing", "offer", "rejected"];

/**
 * "My applications" — the Memoway job-applications tracker (templates/pages/job_applications.html),
 * same layout, classes, statuses, roadmap and interview steps, backed by Firestore under the signed-in user.
 */
export function TrackerView({ applications, jobsById }: { applications: Application[]; jobsById: Map<string, Job> }) {
  const { services, user, registry, toast } = useJobwise();
  const [filter, setFilter] = useState<Filter>("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [stepModal, setStepModal] = useState<{ step: InterviewStep | null } | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 980px)").matches);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 980px)");
    const fn = () => setIsMobile(mq.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);

  const totals = useMemo(() => trackerTotals(applications), [applications]);
  const rows = applications.filter((a) => filter === "all" || a.status === filter);
  const active = applications.find((a) => a.id === activeId) ?? null;

  async function persist(next: Application) {
    if (!user) return;
    try {
      await saveApplication(services.db, user.uid, next);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    }
  }

  function guarded(fn: () => Application) {
    try {
      return persist(fn());
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    }
  }

  return (
    <section className={`reading-layout jobs-layout fade-in${isMobile && active ? " is-detail-open" : ""}`} aria-labelledby="jw-tracker-title">
      <header className="panel reading-toolbar">
        <div>
          <h2 className="panel-title" id="jw-tracker-title">
            My applications
          </h2>
          <p className="panel-desc">{applications.length ? T.note_items(applications.length) : T.note_empty}</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setNewOpen(true)}>
          {T.new}
        </button>
      </header>

      <div className="reading-stats panel">
        <div className="stats-card"><strong>{totals.all}</strong><span>{T.stat_all}</span></div>
        <div className="stats-card"><strong>{totals.pre_applied}</strong><span>{T.filter.pre_applied}</span></div>
        <div className="stats-card"><strong>{totals.applied}</strong><span>{T.filter.applied}</span></div>
        <div className="stats-card"><strong>{totals.interviewing}</strong><span>{T.filter.interviewing}</span></div>
        <div className="stats-card"><strong>{totals.offer}</strong><span>{T.filter.offer}</span></div>
        <div className="stats-card"><strong>{totals.rejected}</strong><span>{T.filter.rejected}</span></div>
      </div>

      <div className="reading-body">
        <article className="panel reading-board">
          <div className="reading-filters">
            {FILTERS.map((f) => (
              <button key={f} type="button" className={`btn btn-ghost btn-sm${filter === f ? " is-active" : ""}`} onClick={() => setFilter(f)}>
                {T.filter[f as keyof typeof T.filter]}
              </button>
            ))}
          </div>
          {rows.length ? (
            <ul className="book-list" id="jobs-list">
              {rows.map((it) => (
                <li key={it.id}>
                  <button type="button" className={`file-row jobs-app-row${it.id === activeId ? " is-active" : ""}`} onClick={() => setActiveId(it.id)}>
                    <span className="file-row-title">{it.company_name}</span>
                    <span className="jobs-app-vacancy">{it.vacancy_title}</span>
                    <span className="file-row-meta">
                      {[it.applied_on ? `${T.applied_on} ${it.applied_on}` : "", T.statusLabel[it.status], it.card ? `🎯 ${it.card.matchScore}% ${it.card.matchBy}` : ""].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div id="jobs-empty" className="empty-state">
              <h2 className="empty-title">{T.empty_title}</h2>
              <p className="empty-text">{T.empty_text} Tap ✅ Applied on a job card to add it here.</p>
            </div>
          )}
        </article>

        <aside className="panel reading-side">
          {active ? (
            <div id="job-detail" key={active.id}>
              <header className="section-head jobs-detail-head">
                <button type="button" className="btn btn-ghost btn-sm jobs-back-btn" onClick={() => setActiveId(null)}>
                  ← {T.back}
                </button>
                <div className="jobs-detail-titles">
                  <p className="habit-detail-kicker">{T.detail_kicker}</p>
                  <h3>
                    {active.company_name} — {active.vacancy_title}
                  </h3>
                </div>
              </header>
              <p className="field-hint">{active.applied_on ? `${T.applied_on} ${active.applied_on}` : ""}</p>

              {active.card && (
                <div className="jw-tracker-card">
                  <JobCardBody card={active.card} source={registry.get(active.card.sourceId)} />
                  <p className="jw-apply-line">
                    📝{" "}
                    <a href={active.card.applyUrl || active.card.url} target="_blank" rel="noopener noreferrer">
                      Application form
                    </a>
                  </p>
                  <p className="field-hint">
                    📅 {T.applied_date}: {active.applied_on ?? "—"}
                  </p>
                </div>
              )}

              <DetailForm
                app={active}
                msg={msg}
                onSave={async (patch) => {
                  await persist({ ...active, ...patch });
                  setMsg(T.saved);
                }}
                onDelete={async () => {
                  if (!user || !confirm(T.confirm_delete)) return;
                  await deleteApplication(services.db, user.uid, active.id);
                  setActiveId(null);
                }}
                roadmap={
                  <div className="jobs-roadmap-block">
                    <div className="jobs-roadmap-head jobs-roadmap-head-actions">
                      <div>
                        <h4 style={{ margin: 0 }}>{T.roadmap.title}</h4>
                        <p className="field-hint" style={{ margin: 0 }}>
                          {roadmapSummary(active)}
                        </p>
                        {active.status === "rejected" && <p className="field-hint">{T.steps_rejected_locked}</p>}
                      </div>
                      <div className="jobs-roadmap-add">
                        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={menuOpen} aria-haspopup="menu" onClick={() => setMenuOpen((v) => !v)}>
                          {T.roadmap.add}
                          <span className="jobs-roadmap-add-caret" aria-hidden="true" />
                        </button>
                        {menuOpen && (
                          <div className="jobs-roadmap-add-menu" role="menu">
                            <button type="button" className="jobs-roadmap-add-item" role="menuitem" onClick={() => (setMenuOpen(false), setStatusOpen(true))}>
                              {T.roadmap.change_status}
                            </button>
                            {active.status !== "rejected" && (
                              <button type="button" className="jobs-roadmap-add-item" role="menuitem" onClick={() => (setMenuOpen(false), setStepModal({ step: null }))}>
                                {T.add_step}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <Roadmap
                      app={active}
                      onEditStep={(s) => setStepModal({ step: s })}
                      onDeleteStep={(id) => guarded(() => deleteStep(active, id))}
                      onDeleteStatus={(id) => guarded(() => deleteStatusEvent(active, id))}
                      onStatusDate={(id, date) => guarded(() => updateStatusEventDate(active, id, date))}
                      onStepDate={(id, iso) => guarded(() => ({ ...active, interview_steps: active.interview_steps.map((s) => (s.id === id ? { ...s, scheduled_at: iso } : s)) }))}
                    />
                  </div>
                }
              />

              <ApplicationAiTools app={active} job={active.jobId ? jobsById.get(active.jobId) : undefined} onUpdate={persist} />
            </div>
          ) : (
            <p className="field-hint">{T.select_hint}</p>
          )}
        </aside>
      </div>

      {newOpen && (
        <NewApplicationModal
          onClose={() => setNewOpen(false)}
          onCreate={async (data) => {
            if (!user) return;
            const id = await createApplicationDoc(services.db, user.uid, createApplication(data));
            setNewOpen(false);
            setActiveId(id);
          }}
        />
      )}
      {statusOpen && active && (
        <StatusModal
          app={active}
          onClose={() => setStatusOpen(false)}
          onSave={async (status, date, result) => {
            await persist(changeStatus(active, status, { date, result }));
            setStatusOpen(false);
          }}
        />
      )}
      {stepModal && active && (
        <StepModal
          step={stepModal.step}
          sortOrder={active.interview_steps.length + 1}
          onClose={() => setStepModal(null)}
          onDelete={stepModal.step ? () => (guarded(() => deleteStep(active, stepModal.step!.id)), setStepModal(null)) : undefined}
          onSave={async (step) => {
            try {
              await persist(upsertStep(active, step));
              return null;
            } catch (e) {
              return e instanceof Error ? e.message : String(e);
            }
          }}
        />
      )}
    </section>
  );
}

function DetailForm({
  app,
  msg,
  roadmap,
  onSave,
  onDelete,
}: {
  app: Application;
  msg: string;
  roadmap: React.ReactNode;
  onSave: (patch: Partial<Application>) => Promise<void>;
  onDelete: () => void;
}) {
  const [company, setCompany] = useState(app.company_name);
  const [vacancy, setVacancy] = useState(app.vacancy_title);
  const [linkedin, setLinkedin] = useState(app.linkedin_url);
  const [position, setPosition] = useState(app.position_url);
  const [appliedOn, setAppliedOn] = useState(app.applied_on ?? "");
  const [description, setDescription] = useState(app.job_description || app.required_skills.join("\n"));
  const [notes, setNotes] = useState(app.notes);

  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ company_name: company, vacancy_title: vacancy, linkedin_url: linkedin, position_url: position, applied_on: appliedOn || null, job_description: description, notes });
      }}
    >
      <label className="field">
        <span className="field-label">{T.company}</span>
        <input className="input" required value={company} onChange={(e) => setCompany(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">{T.vacancy}</span>
        <input className="input" required value={vacancy} onChange={(e) => setVacancy(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">{T.linkedin}</span>
        <input className="input" type="url" placeholder="https://www.linkedin.com/jobs/view/..." value={linkedin} onChange={(e) => setLinkedin(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">{T.position_url}</span>
        <span className="field-hint">{T.position_url_hint}</span>
        <input className="input" type="url" placeholder={T.position_url_placeholder} value={position} onChange={(e) => setPosition(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">{T.applied_date}</span>
        <input className="input" type="date" value={appliedOn} onChange={(e) => setAppliedOn(e.target.value)} />
      </label>
      {roadmap}
      <label className="field">
        <span className="field-label">{T.description}</span>
        <span className="field-hint">{T.description_hint}</span>
        <textarea className="input textarea jobs-description-field" rows={8} placeholder={T.description_placeholder} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="field">
        <span className="field-label">{T.notes}</span>
        <textarea className="input textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary btn-sm">
          {T.save}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete}>
          {T.delete}
        </button>
        <span className="form-status">{msg}</span>
      </div>
    </form>
  );
}

function StatusModal({ app, onClose, onSave }: { app: Application; onClose: () => void; onSave: (s: AppStatus, date: string, r: AppResult) => void }) {
  const [status, setStatus] = useState<AppStatus>(app.status);
  const [date, setDate] = useState(todayIso());
  const [result, setResult] = useState<AppResult>(app.result || "pending");
  return (
    <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel habit-modal jobs-modal jobs-status-modal" role="dialog" aria-modal="true">
        <header className="habit-modal-head">
          <h2 className="panel-title">{T.roadmap.change_status}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            ×
          </button>
        </header>
        <form className="form-stack" onSubmit={(e) => (e.preventDefault(), onSave(status, date, result))}>
          <label className="field">
            <span className="field-label">{T.status}</span>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as AppStatus)} autoFocus>
              {APP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {T.statusLabel[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{T.status_changed_on}</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{T.result}</span>
            <select className="input" value={result} onChange={(e) => setResult(e.target.value as AppResult)}>
              {APP_RESULTS.map((r) => (
                <option key={r} value={r}>
                  {T.resultLabel[r]}
                </option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              {T.save}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function NewApplicationModal({ onClose, onCreate }: { onClose: () => void; onCreate: (data: Parameters<typeof createApplication>[0]) => void }) {
  const [f, setF] = useState({ linkedin_url: "", position_url: "", company_name: "", vacancy_title: "", applied_on: todayIso(), status: "applied" as AppStatus, job_description: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <div className="habit-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="panel habit-modal jobs-modal" role="dialog" aria-modal="true">
        <header className="habit-modal-head">
          <h2 className="panel-title">{T.new_title}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            ×
          </button>
        </header>
        <form className="form-stack" onSubmit={(e) => (e.preventDefault(), onCreate({ ...f, applied_on: f.applied_on || todayIso() }))}>
          <label className="field">
            <span className="field-label">{T.linkedin}</span>
            <input className="input" type="url" placeholder="https://www.linkedin.com/jobs/view/..." value={f.linkedin_url} onChange={set("linkedin_url")} />
          </label>
          <label className="field">
            <span className="field-label">{T.position_url}</span>
            <span className="field-hint">{T.position_url_hint}</span>
            <input className="input" type="url" placeholder={T.position_url_placeholder} value={f.position_url} onChange={set("position_url")} />
          </label>
          <label className="field">
            <span className="field-label">{T.company}</span>
            <input className="input" required value={f.company_name} onChange={set("company_name")} />
          </label>
          <label className="field">
            <span className="field-label">{T.vacancy}</span>
            <input className="input" required value={f.vacancy_title} onChange={set("vacancy_title")} />
          </label>
          <label className="field">
            <span className="field-label">{T.applied_date}</span>
            <input className="input" type="date" value={f.applied_on} onChange={set("applied_on")} />
          </label>
          <label className="field">
            <span className="field-label">{T.status}</span>
            <select className="input" value={f.status} onChange={set("status")}>
              {APP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {T.statusLabel[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{T.description}</span>
            <span className="field-hint">{T.description_hint}</span>
            <textarea className="input textarea jobs-description-field" rows={8} placeholder={T.description_placeholder} value={f.job_description} onChange={set("job_description")} />
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              {T.create}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
