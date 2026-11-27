import { signOut } from "firebase/auth";
import { useState, type ReactNode } from "react";
import { useJobwise } from "../state/JobwiseProvider.tsx";
import { useJobwiseData } from "../state/useJobwiseData.ts";
import { AIStatus } from "./AIStatus.tsx";
import { AuthPanel, type DemoCredentials } from "./AuthPanel.tsx";
import { EmployerView } from "./EmployerView.tsx";
import { FeedView } from "./FeedView.tsx";
import { SettingsView } from "./SettingsView.tsx";
import { TrackerView } from "./tracker/TrackerView.tsx";

export interface ExtraTab {
  id: string;
  label: string;
  render: () => ReactNode;
}

/** Shared app for the web app and the extension side panel. */
export function AppShell({ demo, extraTabs = [], compact = false }: { demo?: DemoCredentials; extraTabs?: ExtraTab[]; compact?: boolean }) {
  const { user, authReady, profileReady, services } = useJobwise();
  if (!authReady || !profileReady) return <div className="jw-loading">Loading…</div>;
  if (!user) return <AuthPanel demo={demo} />;
  return <SignedIn extraTabs={extraTabs} compact={compact} onSignOut={() => signOut(services.auth)} />;
}

const TAB_TONES = ["yellow", "blue", "green", "pink"] as const;

function SignedIn({ extraTabs, compact, onSignOut }: { extraTabs: ExtraTab[]; compact: boolean; onSignOut: () => void }) {
  const { user } = useJobwise();
  const data = useJobwiseData();
  const tabs = [
    ...extraTabs.map((t) => ({ id: t.id, label: t.label })),
    { id: "feed", label: "New positions" },
    { id: "tracker", label: `My applications${data.applications.length ? ` (${data.applications.length})` : ""}` },
    { id: "employer", label: "Employer" },
    { id: "settings", label: "Settings" },
  ];
  const [tab, setTab] = useState(tabs[0].id);
  const extra = extraTabs.find((t) => t.id === tab);

  return (
    <div className={`jw-app${compact ? " is-compact" : ""}`}>
      <header className="jw-header">
        <div className="jw-brand">
          <span className="jw-brand-mark">
            <strong>Jobwise</strong>
            <span className="jw-brand-tag">hybrid AI</span>
          </span>
          {!compact && <span className="jw-brand-sub">private-by-default job copilot</span>}
        </div>
        <AIStatus />
        <div className="jw-user">
          <span className="field-hint">{user?.isAnonymous ? "Guest" : user?.email}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>
      <nav className="jw-tabs" role="tablist">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            data-tone={TAB_TONES[i % TAB_TONES.length]}
            className={`jw-tab${tab === t.id ? " is-active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <main className="jw-main">
        {extra?.render()}
        {tab === "feed" && (
          <FeedView jobs={data.jobs} applications={data.applications} newIds={data.newIds} onSeed={data.seed} onOpenSettings={() => setTab("settings")} />
        )}
        {tab === "tracker" && <TrackerView applications={data.applications} jobsById={data.jobsById} />}
        {tab === "employer" && <EmployerView jobs={data.publicJobs} />}
        {tab === "settings" && <SettingsView feeds={data.feeds} />}
      </main>
    </div>
  );
}
