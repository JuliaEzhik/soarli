import {
  buildAnonymizedProfile,
  DEFAULT_PREFERENCES,
  extractFacts,
  hashString,
  SEARCH_COUNTRIES,
  SEED_FEEDS,
  slug,
  type CompanySize,
  type FeedType,
  type Gender,
  type GermanLevel,
  type Preferences,
  type RemotePreference,
} from "@jobwise/core";
import { useState } from "react";
import demoCv from "../../../../demo/cv_demo.txt?raw";
import { approveCloudParse } from "../services/cloud.ts";
import { extractCvText } from "../services/cvImport.ts";
import { addFeed, setFeedSubscription, type FeedDoc } from "../services/data.ts";
import { EMPTY_PROFILE } from "../services/profile.ts";
import { useJobwise } from "../state/JobwiseProvider.tsx";
import { WhereBadge } from "./Badge.tsx";

/** Preferences of the fictional demo candidate (demo/cv_demo.txt). */
const DEMO_PREFS: Preferences = {
  ...DEFAULT_PREFERENCES,
  salaryFloor: 65000,
  permanentOnly: true,
  needsVisaSponsorship: false,
  germanLevel: "B1",
  countries: ["DE"],
  cities: ["Berlin"],
  remotePreference: "ok",
  remoteOk: true,
  gender: "woman",
};

const GERMAN: GermanLevel[] = ["none", "A1", "A2", "B1", "B2", "C1", "C2", "native"];
const GENDERS: { value: Gender; label: string }[] = [
  { value: "unspecified", label: "Prefer not to say" },
  { value: "woman", label: "Woman" },
  { value: "man", label: "Man" },
  { value: "nonbinary", label: "Non-binary" },
];
const COMPANY_SIZES: { value: CompanySize; label: string }[] = [
  { value: "startup", label: "Startup" },
  { value: "smb", label: "Small / SMB" },
  { value: "mid", label: "Mid-size" },
  { value: "large", label: "Large / enterprise" },
];
const REMOTE_OPTS: { value: RemotePreference; label: string }[] = [
  { value: "ok", label: "Remote is fine" },
  { value: "only", label: "Remote only" },
  { value: "no", label: "On-site / hybrid only" },
];

function splitList(value: string): string[] {
  return value
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function SettingsView({ feeds }: { feeds: FeedDoc[] }) {
  return (
    <div className="jw-settings">
      <CvSection />
      <PrefsSection />
      <AiSection />
      <FeedsSection feeds={feeds} />
      <PlatformsSection />
      <DismissalsSection />
      <DangerSection />
    </div>
  );
}

function CvSection() {
  const ctx = useJobwise();
  const { profile, updateProfile, runner, device, toast } = ctx;
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState("");

  async function importText(text: string, fileName: string, prefs?: Preferences) {
    if (text.trim().length < 50) return toast("That CV looks empty. Try another file or paste the text.", "error");
    setBusy(true);
    try {
      const { facts, engine } = await extractFacts(text, device === "available" ? runner : null);
      await updateProfile({ cvText: text, cvFileName: fileName, facts, factsEngine: engine === "nano" ? "nano" : "rules", ...(prefs ? { prefs } : {}) });
      toast("CV imported. It stays on this device.", "success");
      setPaste("");
    } finally {
      setBusy(false);
    }
  }

  const anon = profile.facts ? buildAnonymizedProfile(profile.facts) : "";
  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">Your CV</h2>
      <p className="panel-desc">Read and analysed on this device only (IndexedDB / chrome.storage.local). Never stored in Firestore, never sent to the cloud.</p>
      {profile.cvText ? (
        <p className="field-hint">
          📄 {profile.cvFileName || "Pasted CV"} · {profile.cvText.length.toLocaleString()} characters · facts by <WhereBadge where="LOCAL" engine={profile.factsEngine ?? "rules"} />
        </p>
      ) : (
        <p className="field-hint">No CV yet.</p>
      )}
      <div className="form-actions">
        <label className="btn btn-primary btn-sm jw-file-btn">
          {busy ? "Reading…" : "Import PDF or .txt"}
          <input
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain"
            hidden
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) importText(await extractCvText(f), f.name);
            }}
          />
        </label>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => importText(demoCv, "cv_demo.txt (fictional)", DEMO_PREFS)}>
          Use demo CV &amp; preferences
        </button>
      </div>
      <label className="field">
        <span className="field-label">…or paste it</span>
        <textarea className="input textarea" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} />
      </label>
      {paste.trim() && (
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => importText(paste, "Pasted CV")}>
          Use pasted text
        </button>
      )}
      {anon && (
        <div className="jw-anon-preview">
          <span className="field-label">This is all the cloud ever sees about you</span>
          <pre className="jw-preview-text">{anon}</pre>
          <span className="field-hint">Built on-device from your CV: years, role family, tools, city. No name, contacts, employers, salary or visa status.</span>
        </div>
      )}
    </section>
  );
}

function PrefsSection() {
  const { profile, updateProfile } = useJobwise();
  const p = profile.prefs;
  const set = (patch: Partial<Preferences>) =>
    updateProfile((prev) => {
      const next = { ...prev.prefs, ...patch };
      if (patch.remotePreference) next.remoteOk = patch.remotePreference !== "no";
      return { ...prev, prefs: next };
    });
  const toggleCountry = (code: string) => {
    const has = p.countries.includes(code);
    const countries = has ? p.countries.filter((c) => c !== code) : [...p.countries, code];
    set({ countries: countries.length ? countries : ["DE"] });
  };
  const toggleSize = (size: CompanySize) => {
    const has = p.companySizes.includes(size);
    set({ companySizes: has ? p.companySizes.filter((s) => s !== size) : [...p.companySizes, size] });
  };
  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">Search preferences</h2>
      <p className="panel-desc">Used on-device when scoring jobs (and in the fit prompt). Default scope is Germany; widen to Europe below. Stored only on this device.</p>

      <fieldset className="jw-pref-set">
        <legend className="field-label">Countries</legend>
        <p className="field-hint">Ingest covers Europe; matching keeps only the countries you tick. Germany is the default.</p>
        <div className="jw-country-grid">
          {SEARCH_COUNTRIES.map((c) => (
            <label key={c.code} className="checkbox-field">
              <input type="checkbox" checked={p.countries.includes(c.code)} onChange={() => toggleCountry(c.code)} />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span className="field-label">Cities</span>
        <span className="field-hint">Optional. Comma-separated. Empty = anywhere in your selected countries.</span>
        <input className="input" value={p.cities.join(", ")} onChange={(e) => set({ cities: splitList(e.target.value) })} />
      </label>

      <label className="field">
        <span className="field-label">Remote</span>
        <select className="input" value={p.remotePreference ?? "ok"} onChange={(e) => set({ remotePreference: e.target.value as RemotePreference })}>
          {REMOTE_OPTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <div className="form-row">
        <label className="field">
          <span className="field-label">Salary floor (€/year)</span>
          <input className="input" type="number" min={0} step={1000} value={p.salaryFloor || ""} placeholder="0 = no floor" onChange={(e) => set({ salaryFloor: Number(e.target.value) || 0 })} />
        </label>
        <label className="field">
          <span className="field-label">Salary ceiling (€/year)</span>
          <input className="input" type="number" min={0} step={1000} value={p.salaryCeiling || ""} placeholder="0 = no ceiling" onChange={(e) => set({ salaryCeiling: Number(e.target.value) || 0 })} />
        </label>
      </div>

      <fieldset className="jw-pref-set">
        <legend className="field-label">Company size</legend>
        <p className="field-hint">Optional. Leave all unchecked for any size. Detected from the posting when it says so.</p>
        <div className="jw-country-grid">
          {COMPANY_SIZES.map((s) => (
            <label key={s.value} className="checkbox-field">
              <input type="checkbox" checked={p.companySizes.includes(s.value)} onChange={() => toggleSize(s.value)} />
              <span>{s.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span className="field-label">Include companies</span>
        <span className="field-hint">Optional allow-list. Comma or new line. Empty = no allow-list.</span>
        <textarea className="input textarea" rows={2} value={p.companiesInclude.join(", ")} onChange={(e) => set({ companiesInclude: splitList(e.target.value) })} placeholder="e.g. Zalando, Shopify" />
      </label>
      <label className="field">
        <span className="field-label">Exclude companies</span>
        <span className="field-hint">Always hide these. “Not for me” reasons are also fed into scoring.</span>
        <textarea className="input textarea" rows={2} value={p.companiesExclude.join(", ")} onChange={(e) => set({ companiesExclude: splitList(e.target.value) })} placeholder="e.g. Amazon, Meta" />
      </label>

      <div className="form-row">
        <label className="field">
          <span className="field-label">My German level</span>
          <select className="input" value={p.germanLevel} onChange={(e) => set({ germanLevel: e.target.value as GermanLevel })}>
            {GERMAN.map((g) => (
              <option key={g} value={g}>
                {g === "none" ? "None" : g === "native" ? "Native" : g}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">How should Jobwise address you?</span>
          <select className="input" value={p.gender ?? "unspecified"} onChange={(e) => set({ gender: e.target.value as Gender })}>
            {GENDERS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="checkbox-field">
        <input type="checkbox" checked={p.permanentOnly} onChange={(e) => set({ permanentOnly: e.target.checked })} />
        <span>Permanent contracts only</span>
      </label>
      <label className="checkbox-field">
        <input type="checkbox" checked={p.needsVisaSponsorship} onChange={(e) => set({ needsVisaSponsorship: e.target.checked })} />
        <span>I need visa sponsorship</span>
      </label>
    </section>
  );
}

function AiSection() {
  const ctx = useJobwise();
  const { device, downloadProgress, enableDevice, profile, updateProfile } = ctx;
  const label: Record<string, string> = {
    available: "Gemini Nano is ready on this device.",
    downloadable: "Gemini Nano can be downloaded. Click “Enable” to start.",
    downloading: "Gemini Nano is downloading…",
    unavailable: "Gemini Nano isn't available in this browser. Local rules are used instead.",
    "no-api": "This browser has no Prompt API. Use Chrome 139+ on desktop (see README). Local rules are used instead.",
  };
  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">On-device AI</h2>
      <p className="panel-desc">
        {label[device]} {downloadProgress != null && downloadProgress < 1 && `(${Math.round(downloadProgress * 100)}%)`}
      </p>
      {(device === "downloadable" || device === "downloading") && (
        <button type="button" className="btn btn-primary btn-sm" onClick={enableDevice}>
          Enable Gemini Nano
        </button>
      )}
      <label className="checkbox-field">
        <input
          type="checkbox"
          checked={profile.allowCloudParse}
          onChange={async (e) => {
            if (!e.target.checked) return updateProfile({ allowCloudParse: false });
            if (await approveCloudParse(ctx)) updateProfile({ allowCloudParse: true });
          }}
        />
        <span>When Nano isn't available, parse public job posts in the cloud (job text only — never your CV). Fit and dealbreakers always stay local.</span>
      </label>
      {ctx.services.platform === "web" && (
        <p className="field-hint">
          Chrome extension: <a href="/jobwise-extension.zip">download</a>, unzip, then load it at chrome://extensions → Developer mode → Load unpacked.
        </p>
      )}
    </section>
  );
}

function FeedsSection({ feeds }: { feeds: FeedDoc[] }) {
  const { services, user, toast } = useJobwise();
  const [type, setType] = useState<FeedType>("greenhouse");
  const [company, setCompany] = useState("");
  const [value, setValue] = useState("");
  const uid = user?.uid ?? "";

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!uid || !value.trim()) return;
    const v = value.trim();
    const isRss = type === "rss";
    if (isRss && !/^https?:\/\//i.test(v)) return toast("RSS/Atom feeds need a full https:// URL.", "error");
    const token = isRss ? undefined : slug(v).replace(/-/g, "");
    const id = isRss ? `rss-${hashString(v)}` : `${type}-${token}`;
    await addFeed(services.db, uid, { id, type, company: company.trim() || token || v, token, url: isRss ? v : undefined, enabled: true });
    toast("Feed added. New jobs from it arrive with the next hourly check.", "success");
    setCompany("");
    setValue("");
  }

  async function seed() {
    for (const f of SEED_FEEDS) if (!feeds.some((x) => x.id === f.id)) await addFeed(services.db, uid, f);
  }

  const hint: Record<FeedType, string> = {
    greenhouse: "Board token, e.g. “n26” from boards.greenhouse.io/n26",
    lever: "Company slug, e.g. “researchgate” from jobs.lever.co/researchgate",
    personio: "Subdomain, e.g. “personio” from personio.jobs.personio.de",
    rss: "Full RSS or Atom URL",
  };

  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">Company feeds</h2>
      <p className="panel-desc">Official public job feeds (Greenhouse, Lever, Personio, RSS). Checked at most once an hour. LinkedIn and XING are never polled.</p>
      {!feeds.length && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={seed}>
          Add the German tech starter list
        </button>
      )}
      <ul className="jw-feed-settings">
        {feeds.map((f) => {
          const on = !!f.subscribers?.includes(uid);
          return (
            <li key={f.id}>
              <label className="checkbox-field">
                <input type="checkbox" checked={on} onChange={(e) => setFeedSubscription(services.db, uid, f.id, e.target.checked)} />
                <span>
                  {f.company} <span className="field-hint">· {f.type}{f.city ? ` · ${f.city}` : ""}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <form className="form-row" onSubmit={add}>
        <label className="field">
          <span className="field-label">Type</span>
          <select className="input" value={type} onChange={(e) => setType(e.target.value as FeedType)}>
            <option value="greenhouse">Greenhouse</option>
            <option value="lever">Lever</option>
            <option value="personio">Personio</option>
            <option value="rss">RSS / Atom</option>
          </select>
        </label>
        <label className="field">
          <span className="field-label">Company</span>
          <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Display name" />
        </label>
        <label className="field">
          <span className="field-label">{type === "rss" ? "Feed URL" : "Token"}</span>
          <span className="field-hint">{hint[type]}</span>
          <input className="input" required value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-sm">
            Add feed
          </button>
        </div>
      </form>
    </section>
  );
}

function PlatformsSection() {
  const { registry, profile, updateProfile } = useJobwise();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🔗");
  const [domain, setDomain] = useState("");
  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">Job platforms</h2>
      <p className="panel-desc">Where you find jobs yourself. Paste a link or use “Analyze this page” in the extension; we never scrape these sites.</p>
      <ul className="jw-platforms">
        {registry.platforms().map((s) => (
          <li key={s.id}>
            {s.icon} {s.name}
            {profile.customSources.some((c) => c.id === s.id) && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateProfile((p) => ({ ...p, customSources: p.customSources.filter((c) => c.id !== s.id) }))}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="form-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !domain.trim()) return;
          const id = `custom-${slug(name)}`;
          updateProfile((p) => ({ ...p, customSources: [...p.customSources.filter((c) => c.id !== id), { id, name: name.trim(), icon: icon || "🔗", domains: domain.split(",").map((d) => d.trim()).filter(Boolean) }] }));
          setName("");
          setDomain("");
        }}
      >
        <label className="field">
          <span className="field-label">Name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Berlin Startup Jobs" />
        </label>
        <label className="field">
          <span className="field-label">Icon</span>
          <input className="input" value={icon} maxLength={4} onChange={(e) => setIcon(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Domain(s)</span>
          <input className="input" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="berlinstartupjobs.com" />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-sm">
            Add platform
          </button>
        </div>
      </form>
    </section>
  );
}

function DismissalsSection() {
  const { profile, updateProfile } = useJobwise();
  if (!profile.dismissals.length) return null;
  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">“Not for me” history</h2>
      <p className="panel-desc">Your reasons stay on this device and are used to improve on-device matching.</p>
      <ul className="jw-dismissals">
        {[...profile.dismissals].reverse().map((d) => (
          <li key={d.jobId}>
            <span>
              {d.title}
              {d.reason && <span className="field-hint"> — “{d.reason}”</span>}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateProfile((p) => ({ ...p, dismissals: p.dismissals.filter((x) => x.jobId !== d.jobId) }))}>
              Show again
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DangerSection() {
  const { services, updateProfile, toast } = useJobwise();
  return (
    <section className="panel jw-settings-section">
      <h2 className="panel-title">Local data</h2>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={async () => {
          if (!confirm("Delete your CV, preferences and cached analyses from this device?")) return;
          await services.local.clear();
          await updateProfile(EMPTY_PROFILE);
          toast("Local data deleted.", "success");
        }}
      >
        Delete CV, preferences &amp; local analyses
      </button>
    </section>
  );
}
