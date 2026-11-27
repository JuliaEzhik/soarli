import type { Application, Job } from "@jobwise/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import seedJobs from "../../../../demo/jobs_seed.json";
import { seedPublicJobs, subscribeApplications, subscribeFeeds, subscribePublicJobs, subscribeUserJobs, type FeedDoc } from "../services/data.ts";
import { useJobwise } from "./JobwiseProvider.tsx";

/** Live Firestore data for the signed-in user: public feed + private manual jobs + feeds + tracker. */
export function useJobwiseData() {
  const { services, user, toast } = useJobwise();
  const [publicJobs, setPublicJobs] = useState<Job[]>([]);
  const [userJobs, setUserJobs] = useState<Job[]>([]);
  const [feeds, setFeeds] = useState<FeedDoc[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    const unsubs = [
      subscribePublicJobs(
        services.db,
        setPublicJobs,
        (added) => {
          setNewIds((s) => new Set([...s, ...added.map((j) => j.id)]));
          toast(added.length === 1 ? `New position: ${added[0].title} at ${added[0].company}` : `${added.length} new positions`, "new");
        },
        (e) => toast(`Feed: ${e.message}`, "error"),
      ),
      subscribeUserJobs(services.db, uid, setUserJobs),
      subscribeFeeds(services.db, setFeeds),
      subscribeApplications(services.db, uid, setApplications),
    ];
    return () => unsubs.forEach((u) => u());
  }, [services.db, uid, toast]);

  const jobs = useMemo(() => {
    const subscribed = new Set(feeds.filter((f) => uid && f.subscribers?.includes(uid)).map((f) => f.id));
    const fromFeeds = (j: Job) => !j.feedId || subscribed.size === 0 || subscribed.has(j.feedId);
    const byId = new Map<string, Job>();
    [...userJobs, ...publicJobs.filter(fromFeeds)].forEach((j) => byId.has(j.id) || byId.set(j.id, j));
    return [...byId.values()].sort((a, b) => b.postedAt - a.postedAt);
  }, [publicJobs, userJobs, feeds, uid]);

  const jobsById = useMemo(() => new Map([...publicJobs, ...userJobs].map((j) => [j.id, j])), [publicJobs, userJobs]);

  const seed = useCallback(async () => {
    if (!uid) return;
    const n = await seedPublicJobs(services.db, uid, seedJobs as Array<Job & { postedMinutesAgo?: number }>);
    toast(n ? `Loaded ${n} demo jobs` : "Demo jobs are already loaded", "success");
  }, [services.db, uid, toast]);

  return { jobs, publicJobs, jobsById, feeds, applications, newIds, seed };
}
