import {
  assertCloudSafe,
  buildAnonymizedProfile,
  buildCloudPreview,
  cloudMessagePrompt,
  compareJobsPrompt,
  extractProfileFacts,
  interviewPrepSystem,
  jdQualityPrompt,
  researchPrompt,
  type Job,
  type ParsedJob,
} from "@jobwise/core";
import type { ChatSession } from "firebase/ai";
import type { JobwiseContext } from "../state/JobwiseProvider.tsx";
import type { GroundedResult } from "./runner.ts";

export class CloudDeclined extends Error {
  constructor() {
    super("You declined the cloud request. Nothing was sent.");
  }
}

export function anonymizedProfile(ctx: Pick<JobwiseContext, "profile">): string {
  const facts = ctx.profile.facts ?? extractProfileFacts(ctx.profile.cvText);
  return buildAnonymizedProfile(facts);
}

function leakCtx(ctx: Pick<JobwiseContext, "profile">) {
  return { cvText: ctx.profile.cvText, salaryFloor: ctx.profile.prefs.salaryFloor, needsVisa: ctx.profile.prefs.needsVisaSponsorship };
}

async function gate(ctx: JobwiseContext, preview: ReturnType<typeof buildCloudPreview>) {
  if (!ctx.online) throw new Error("You're offline. Cloud features need a connection; on-device features keep working.");
  if (!(await ctx.approve(preview))) throw new CloudDeclined();
  assertCloudSafe(preview);
}

export async function researchCompany(ctx: JobwiseContext, company: string, role: string): Promise<GroundedResult> {
  const prompt = researchPrompt(company, role);
  await gate(
    ctx,
    buildCloudPreview({
      task: "companyResearch",
      title: `Research ${company}`,
      fields: [
        { label: "Company", value: company },
        { label: "Role", value: role },
      ],
      prompt,
      model: ctx.cfg.researchModel,
      notes: ["Grounding with Google Search is enabled for this request.", "No CV, profile, salary or visa data is included."],
      ctx: leakCtx(ctx),
    }),
  );
  return ctx.runner.grounded(prompt);
}

export async function cloudLinkedInMessage(ctx: JobwiseContext, job: Pick<Job, "title" | "company">, parsed: Pick<ParsedJob, "language" | "hrContact">): Promise<string> {
  const anon = anonymizedProfile(ctx);
  const first = parsed.hrContact?.name.split(" ")[0] ?? "";
  const prompt = cloudMessagePrompt(anon, job, parsed.language, first);
  await gate(
    ctx,
    buildCloudPreview({
      task: "draftMessage",
      title: "Draft LinkedIn message in the cloud",
      fields: [
        { label: "Anonymized profile", value: anon },
        { label: "Job", value: `${job.title} at ${job.company}` },
        { label: "Recipient first name", value: first || "(none)" },
      ],
      prompt,
      model: ctx.cfg.cloudModel,
      ctx: leakCtx(ctx),
    }),
  );
  return (await ctx.runner.text("ONLY_IN_CLOUD", prompt)).text.trim();
}

export async function compareJobs(ctx: JobwiseContext, jobs: Array<Pick<Job, "title" | "company" | "location"> & { skills: string[]; score: number }>): Promise<string> {
  const anon = anonymizedProfile(ctx);
  const prompt = compareJobsPrompt(anon, jobs);
  await gate(
    ctx,
    buildCloudPreview({
      task: "compareJobs",
      title: `Compare ${jobs.length} jobs in the cloud`,
      fields: [
        { label: "Anonymized profile", value: anon },
        { label: "Jobs", value: `${jobs.length} public postings (title, company, location, skills, local fit %)` },
      ],
      prompt,
      model: ctx.cfg.cloudModel,
      ctx: leakCtx(ctx),
    }),
  );
  return (await ctx.runner.text("ONLY_IN_CLOUD", prompt)).text;
}

export async function startInterviewPrep(ctx: JobwiseContext, job: { title: string; company: string }): Promise<ChatSession> {
  const anon = anonymizedProfile(ctx);
  const system = interviewPrepSystem(anon, job);
  await gate(
    ctx,
    buildCloudPreview({
      task: "interviewPrep",
      title: "Start interview prep chat",
      fields: [
        { label: "Anonymized profile", value: anon },
        { label: "Job", value: `${job.title} at ${job.company}` },
      ],
      prompt: system,
      model: ctx.cfg.cloudModel,
      notes: ["Your chat answers are also sent to the cloud. Avoid personal details in them."],
      ctx: leakCtx(ctx),
    }),
  );
  return ctx.runner.chat(system);
}

export async function jdQualityHints(ctx: JobwiseContext, jd: { title: string; description: string; salaryBand: string; contractType: string }): Promise<string> {
  const prompt = jdQualityPrompt(jd);
  await gate(
    ctx,
    buildCloudPreview({
      task: "jdQuality",
      title: "JD quality hints",
      fields: [
        { label: "Job title", value: jd.title },
        { label: "Job description", value: `${jd.description.length} characters of your draft` },
      ],
      prompt,
      model: ctx.cfg.cloudModel,
      notes: ["No candidate data is involved. We never rank candidates."],
    }),
  );
  return (await ctx.runner.text("ONLY_IN_CLOUD", prompt)).text;
}

/** One-time approval for parsing public postings in the cloud when Gemini Nano isn't available. */
export async function approveCloudParse(ctx: JobwiseContext, example?: Job): Promise<boolean> {
  try {
    await gate(
      ctx,
      buildCloudPreview({
        task: "parseJD",
        title: "Allow cloud fallback for parsing job posts",
        fields: [
          { label: "What is sent", value: "Only the public job posting text (title, company, location, description)." },
          { label: "Never sent", value: "Your CV, preferences, salary floor, visa status or match scores." },
        ],
        prompt: example ? `Title: ${example.title}\nCompany: ${example.company}\nLocation: ${example.location}\nPosting:\n${example.description.slice(0, 600)}…` : "(public job posting text)",
        model: ctx.cfg.cloudModel,
        notes: ["Fit scoring and dealbreakers always stay on this device."],
      }),
    );
    return true;
  } catch {
    return false;
  }
}
