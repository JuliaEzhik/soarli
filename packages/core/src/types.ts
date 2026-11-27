/** Where an AI result was produced. Derived from `response.inferenceSource` or from local rules. */
export type Where = "LOCAL" | "CLOUD";

/** Which engine produced a result: Gemini Nano, the deterministic local fallback, or cloud Gemini. */
export type Engine = "nano" | "rules" | "cloud";

export type ContractType =
  | "permanent"
  | "fixed_term"
  | "freelance"
  | "internship"
  | "working_student"
  | "unknown";

export type GermanLevel = "none" | "A1" | "A2" | "B1" | "B2" | "C1" | "C2" | "native";

export type Seniority = "junior" | "mid" | "senior" | "staff" | "lead" | "unknown";

export type RemoteMode = "onsite" | "hybrid" | "remote" | "unknown";

export interface HrContact {
  name: string;
  role: string;
  url: string;
}

/** A job posting as stored in Firestore `jobs/`. Public data only. */
export interface Job {
  id: string;
  /** JobSource plugin id (greenhouse, lever, personio, rss, linkedin, xing, employer, ...). */
  sourceId: string;
  feedId?: string;
  externalId?: string;
  title: string;
  company: string;
  location: string;
  /** Link to the post on its platform. */
  url: string;
  /** Employer's application form when known. */
  applyUrl?: string;
  /** Plain-text description. */
  description: string;
  /** Epoch ms. */
  postedAt: number;
  createdAt?: number;
  salaryText?: string;
  contractType?: ContractType;
  hrContact?: HrContact | null;
  postedBy?: "ingest" | "employer" | "user" | "seed";
  /** Auth uid of the employer/seeder that wrote the public doc. */
  createdBy?: string;
  salaryBand?: string;
  directApply?: boolean;
}

/** Structured JD extracted on-device (or by local rules). */
export interface ParsedJob {
  title: string;
  company: string;
  location: string;
  skills: string[];
  seniority: Seniority;
  contractType: ContractType;
  language: "en" | "de" | "other";
  germanLevel: GermanLevel;
  remote: RemoteMode;
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  visaSponsorship: "yes" | "no" | "unknown";
  hrContact: HrContact | null;
}

/** Personal preferences. Stored only locally (IndexedDB / chrome.storage.local). */
export interface Preferences {
  salaryFloor: number;
  permanentOnly: boolean;
  needsVisaSponsorship: boolean;
  germanLevel: GermanLevel;
  cities: string[];
  remoteOk: boolean;
}

export interface FitResult {
  score: number;
  fitSummary: string;
  missing: string;
  cvTip: string;
  linkedinMessage: string;
}

export interface DealbreakerHit {
  rule: "salary" | "contract" | "visa" | "german" | "city";
  reason: string;
}

export interface Analysis {
  jobId: string;
  cvHash: string;
  parsed: ParsedJob;
  parsedBy: Where;
  parseEngine: Engine;
  fit: FitResult;
  fitBy: Where;
  fitEngine: Engine;
  messageBy: Where;
  dealbreakers: DealbreakerHit[];
  passes: boolean;
  analyzedAt: number;
}

/** Facts extracted from the CV on-device; the only input to the anonymized profile. */
export interface ProfileFacts {
  years: number;
  roleFamily: string;
  skills: string[];
  city: string;
}

/** Snapshot of the job card stored with a tracked application. */
export interface JobCardSnapshot {
  jobId: string;
  sourceId: string;
  title: string;
  url: string;
  company: string;
  location: string;
  summary: string;
  missing: string;
  cvTip: string;
  hrContact: HrContact | null;
  linkedinMessage: string;
  matchScore: number;
  matchBy: Where;
  applyUrl: string;
}
