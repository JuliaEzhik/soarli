// Seeds the demo: creates the demo user, the German tech company feeds and the fictional jobs in demo/jobs_seed.json.
//   npm run seed            → add what's missing
//   npm run seed -- --fresh → also re-date the demo jobs to "just now" (for recording the demo)
import { readFileSync } from "node:fs";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { SEED_FEEDS, type Job } from "../packages/core/src/index.ts";
import { connectAsDemoUser } from "./firebaseClient.ts";

const fresh = process.argv.includes("--fresh");
const seeds = JSON.parse(readFileSync(new URL("../demo/jobs_seed.json", import.meta.url), "utf8")) as Array<Job & { postedMinutesAgo?: number }>;

const { db, user } = await connectAsDemoUser();
console.log(`Signed in as ${user.email} (${user.uid})`);

let feeds = 0;
for (const f of SEED_FEEDS) {
  const ref = doc(db, "feeds", f.id);
  if ((await getDoc(ref)).exists()) continue;
  await setDoc(ref, { ...JSON.parse(JSON.stringify(f)), subscribers: f.enabled ? [user.uid] : [], addedBy: user.uid, createdAt: serverTimestamp() });
  feeds++;
}

let created = 0;
let redated = 0;
for (const s of seeds) {
  const { postedMinutesAgo = 0, ...job } = s;
  const ref = doc(db, "jobs", job.id);
  const postedAt = Date.now() - postedMinutesAgo * 60_000;
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { ...JSON.parse(JSON.stringify(job)), postedAt, postedBy: "seed", createdBy: user.uid, createdAt: serverTimestamp() });
    created++;
  } else if (fresh && (snap.get("createdBy") === user.uid || snap.get("postedBy") === "seed")) {
    // Re-date demo posts to "today" so the feed (today-only) stays useful for recording.
    await updateDoc(ref, { postedAt, createdAt: serverTimestamp(), createdBy: user.uid });
    redated++;
  }
}

console.log(`Feeds added: ${feeds}. Demo jobs added: ${created}${fresh ? `, re-dated: ${redated}` : ""}.`);
process.exit(0);
