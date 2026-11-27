import { analyzeJob, cvHash, type Analysis, type Job } from "@jobwise/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadAnalysis, saveAnalysis } from "../services/profile.ts";
import { useJobwise } from "./JobwiseProvider.tsx";

/**
 * Scores jobs one at a time on-device (Gemini Nano allows one prompt at a time per session)
 * and caches results locally keyed by CV + preferences hash.
 */
export function useAnalyses(jobs: Job[]): { analyses: Record<string, Analysis>; pending: number } {
  const ctx = useJobwise();
  const { profile, profileReady, services, runner, cfg, online, device } = ctx;
  const hash = useMemo(() => cvHash(profile.cvText, profile.prefs), [profile.cvText, profile.prefs]);
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({});
  const queued = useRef(new Set<string>());
  const running = useRef(false);
  const queue = useRef<Job[]>([]);
  const gen = useRef(0);
  const hashRef = useRef(hash);
  hashRef.current = hash;
  const live = useRef({ profile, cfg, online });
  live.current = { profile, cfg, online };

  const nanoReady = device === "available";
  useEffect(() => {
    gen.current++;
    queued.current.clear();
    queue.current = [];
    setAnalyses({});
  }, [hash, nanoReady]);

  useEffect(() => {
    if (!profileReady) return;
    const myGen = gen.current;
    const todo = jobs.filter((j) => !queued.current.has(j.id));
    todo.forEach((j) => queued.current.add(j.id));
    if (!todo.length) return;

    (async () => {
      const misses: Job[] = [];
      for (const j of todo) {
        const cached = await loadAnalysis(services.local, j.id, hash);
        if (gen.current !== myGen) return;
        // Re-score rule-based results once Gemini Nano becomes available.
        const stale = cached && nanoReady && cached.fitEngine === "rules" && live.current.profile.cvText.length > 50;
        if (cached && !stale) setAnalyses((a) => ({ ...a, [j.id]: cached }));
        else misses.push(j);
      }
      queue.current.push(...misses.sort((a, b) => (b.createdAt ?? b.postedAt) - (a.createdAt ?? a.postedAt)));
      if (running.current) return;
      running.current = true;
      try {
        while (queue.current.length) {
          const job = queue.current.shift()!;
          const { profile: p, cfg: c, online: o } = live.current;
          const analysis = await analyzeJob(job, {
            cvText: p.cvText,
            prefs: p.prefs,
            runner,
            cfg: c,
            allowCloudParse: p.allowCloudParse,
            online: o,
            dismissReasons: p.dismissals.map((d) => d.reason).filter(Boolean),
            skipTriage: job.postedBy === "user" || job.postedBy === "employer",
          });
          if (analysis.cvHash !== hashRef.current) continue;
          await saveAnalysis(services.local, analysis);
          setAnalyses((a) => ({ ...a, [job.id]: analysis }));
        }
      } finally {
        running.current = false;
      }
    })();
  }, [jobs, hash, nanoReady, profileReady, services.local, runner]);

  const pending = jobs.filter((j) => !analyses[j.id]).length;
  return { analyses, pending };
}
