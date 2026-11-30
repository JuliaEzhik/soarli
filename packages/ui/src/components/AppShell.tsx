import { signOut } from "firebase/auth";
import { useEffect, useState, type ReactNode } from "react";
import { useSoarli } from "../state/SoarliProvider.tsx";
import { useSoarliData } from "../state/useSoarliData.ts";
import { SoarliAssistantView } from "./assistant/SoarliAssistantView.tsx";
import { AIStatus } from "./AIStatus.tsx";
import { AuthPanel, type DemoCredentials } from "./AuthPanel.tsx";
import { BrandMark } from "./BrandMark.tsx";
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
  const { user, authReady, profileReady, services } = useSoarli();
  if (!authReady || !profileReady) return <div className="jw-loading">Loading…</div>;
  if (!user) return <AuthPanel demo={demo} />;
  return <SignedIn extraTabs={extraTabs} compact={compact} onSignOut={() => signOut(services.auth)} />;
}

const TAB_TONES = ["yellow", "blue", "green", "pink"] as const;

function SignedIn({ extraTabs, compact, onSignOut }: { extraTabs: ExtraTab[]; compact: boolean; onSignOut: () => void }) {
  const { user } = useSoarli();
  const data = useSoarliData();
  const tabs = [
    ...extraTabs.map((t) => ({ id: t.id, label: t.label })),
    { id: "feed", label: "New positions" },
    { id: "tracker", label: `My applications${data.applications.length ? ` (${data.applications.length})` : ""}` },
    { id: "soarli", label: "Soarli" },
    { id: "settings", label: "Settings" },
  ];
  const [tab, setTab] = useState(tabs[0].id);
  const [keepSoarli, setKeepSoarli] = useState(false);
  const extra = extraTabs.find((t) => t.id === tab);

  useEffect(() => {
    if (tab === "soarli") setKeepSoarli(true);
  }, [tab]);

  return (
    <div className={`jw-app${compact ? " is-compact" : ""}`}>
      <header className="jw-header">
        <div className="jw-brand">
          <span className="jw-brand-mark">
            <strong>
              <BrandMark />
            </strong>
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
        {/* Keep Soarli mounted after first visit so composer draft + chat survive tab switches. */}
        {keepSoarli ? (
          <div hidden={tab !== "soarli"}>
            <SoarliAssistantView applications={data.applications} feeds={data.feeds} jobs={data.jobs} />
          </div>
        ) : null}
        {tab === "settings" && <SettingsView feeds={data.feeds} />}
      </main>
      {!compact && (
        <footer className="jw-footer">
          <p className="jw-footer-claim">Your CV stays home. The AI comes to it.</p>
          <div className="jw-footer-dots" aria-hidden="true">
            <span data-tone="yellow" />
            <span data-tone="blue" />
            <span data-tone="green" />
            <span data-tone="pink" />
          </div>
          <p className="jw-footer-copy">
            © {new Date().getFullYear()} <BrandMark className="jw-footer-brand" /> · private-by-default
          </p>
        </footer>
      )}
    </div>
  );
}
