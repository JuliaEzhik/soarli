import { truncate } from "./text.ts";
import type { Job, ParsedJob } from "./types.ts";

export function parseJdPrompt(job: Pick<Job, "title" | "company" | "location" | "description">, maxChars: number): string {
  return [
    "Extract structured facts from this job posting. Use only what the posting says.",
    'Use "unknown", "" or 0 when a fact is not stated. Skills: short canonical names (e.g. "SQL", "BigQuery", "A/B testing").',
    "germanLevel: the German level REQUIRED for the role (none if not required or only a plus).",
    "contractType: fixed_term if the contract is limited/temporary/befristet.",
    "hrContact*: only a recruiter or hiring manager explicitly NAMED in the posting; otherwise empty strings. Never invent a person.",
    "",
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    `Location: ${job.location}`,
    "Posting:",
    truncate(job.description, maxChars),
  ].join("\n");
}

/** Runs only on-device: contains the full CV. */
export function fitPrompt(
  cvText: string,
  job: Pick<Job, "title" | "company" | "location">,
  parsed: ParsedJob,
  jdExcerpt: string,
  dismissReasons: string[],
  prefsBlock = "",
): string {
  const lang = parsed.language === "de" ? "German" : "English";
  return [
    "You are a candid career coach. Compare the candidate CV with the job and answer in JSON.",
    "score: 0-100 fit. fitSummary: one sentence starting with the seniority track, e.g. 'Senior track fits: expert SQL on BigQuery, Python, KPI dashboards.'",
    "missing: required things NOT shown on the CV, marked (required) or (nice to have); separate with '; '.",
    "cvTip: one concrete sentence on how to tailor the CV opening for this job.",
    `linkedinMessage: 2-3 sentences in ${lang}, first person, to the HR contact${parsed.hrContact ? ` ${parsed.hrContact.name}` : ""}, saying I'm interested in this position and why I fit. No placeholders.`,
    prefsBlock,
    dismissReasons.length
      ? `The candidate pressed “Not for me” on earlier roles for: ${dismissReasons.slice(-8).join("; ")}. Lower the score when this job looks similar; respect those exclusions.`
      : "",
    "",
    `JOB: ${job.title} at ${job.company} (${job.location})`,
    `Skills: ${parsed.skills.join(", ")}; seniority ${parsed.seniority}; contract ${parsed.contractType}; language ${parsed.language}; German ${parsed.germanLevel}.`,
    "Excerpt:",
    jdExcerpt,
    "",
    "CV:",
    cvText,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Runs only on-device: extracts the non-identifying facts used for the anonymized profile. */
export function profileFactsPrompt(cvText: string): string {
  return [
    "From this CV extract ONLY non-identifying facts: total years of professional experience (number),",
    "role family (e.g. 'data engineering', 'product analytics'), up to 8 top hard skills (tools/technologies),",
    "and the city they are based in. Never output names, employers, schools, emails, phone numbers or links.",
    "",
    cvText,
  ].join("\n");
}

/** Cloud fallback for the LinkedIn message: receives only the anonymized profile. */
export function cloudMessagePrompt(anonProfile: string, job: Pick<Job, "title" | "company">, language: ParsedJob["language"], contactFirstName: string): string {
  return [
    `Write a 2-3 sentence LinkedIn message in ${language === "de" ? "German" : "English"} from a candidate to ${contactFirstName || "the recruiter"},`,
    `saying they are interested in the "${job.title}" position at ${job.company} and why they fit.`,
    "Use first person, no placeholders, no name signature.",
    `Candidate profile: ${anonProfile}`,
  ].join("\n");
}

export function researchPrompt(company: string, role: string): string {
  return [
    `Give a concise, current briefing on the company "${company}" for a candidate considering the role "${role}".`,
    "Use these sections with short bullet points: Recent news (last 6 months), Tech stack & data tooling, Hiring signals, Culture & work model, Questions to ask in the interview.",
    "Be factual; say 'not found' when unsure.",
  ].join("\n");
}

export function compareJobsPrompt(anonProfile: string, jobs: Array<Pick<Job, "title" | "company" | "location"> & { skills: string[]; score: number }>): string {
  return [
    `Candidate profile: ${anonProfile}`,
    "Compare these jobs for this candidate. Rank the top 3 with one-line reasons, then list 2 patterns across the set (common missing skills, seniority mismatches).",
    ...jobs.map((j, i) => `${i + 1}. ${j.title} — ${j.company}, ${j.location}. Skills: ${j.skills.join(", ")}. Local fit ${j.score}%.`),
  ].join("\n");
}

export function interviewPrepSystem(anonProfile: string, job: { title: string; company: string }): string {
  return [
    `You are an interview coach. The candidate (${anonProfile}) is interviewing for "${job.title}" at ${job.company}.`,
    "Ask one question at a time, give short feedback on answers, and suggest stronger phrasing. Keep replies under 120 words.",
  ].join(" ");
}

export function jdQualityPrompt(jd: { title: string; description: string; salaryBand: string; contractType: string }): string {
  return [
    "Review this job description for clarity and inclusive language. Do not rank or evaluate candidates.",
    "Return short bullet points under: Clarity, Inclusive language (flag gendered/ageist/exclusionary wording and suggest replacements), Missing info (salary, contract, location, language requirements), Suggested rewrite of the first paragraph.",
    "",
    `Title: ${jd.title}`,
    `Salary band: ${jd.salaryBand || "not provided"}`,
    `Contract: ${jd.contractType || "not provided"}`,
    jd.description,
  ].join("\n");
}
