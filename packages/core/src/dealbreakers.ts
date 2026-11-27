import { canonicalCity, germanLevelRank } from "./parseLocal.ts";
import type { DealbreakerHit, ParsedJob, Preferences } from "./types.ts";

export const DEFAULT_PREFERENCES: Preferences = {
  salaryFloor: 0,
  permanentOnly: false,
  needsVisaSponsorship: false,
  germanLevel: "none",
  cities: [],
  remoteOk: true,
};

/**
 * Dealbreaker filter. Runs on-device only: it is the one place where salary floor,
 * visa status and language level meet the job, so it never touches the network.
 */
export function checkDealbreakers(job: ParsedJob, prefs: Preferences): DealbreakerHit[] {
  const hits: DealbreakerHit[] = [];

  if (prefs.salaryFloor > 0) {
    const top = job.salaryMax || job.salaryMin;
    if (top > 0 && top < prefs.salaryFloor) {
      hits.push({ rule: "salary", reason: `Salary up to ${Math.round(top / 1000)}k is below your floor` });
    }
  }

  if (prefs.permanentOnly && job.contractType !== "permanent" && job.contractType !== "unknown") {
    const label = job.contractType.replace("_", "-");
    hits.push({ rule: "contract", reason: `${label[0].toUpperCase()}${label.slice(1)} contract` });
  }

  if (prefs.needsVisaSponsorship && job.visaSponsorship === "no") {
    hits.push({ rule: "visa", reason: "No visa sponsorship" });
  }

  const need = germanLevelRank(job.germanLevel);
  const have = germanLevelRank(prefs.germanLevel);
  if (need > have && need >= germanLevelRank("B1")) {
    hits.push({ rule: "german", reason: `Requires German ${job.germanLevel}` });
  }

  if (prefs.cities.length) {
    const wanted = prefs.cities.map((c) => canonicalCity(c).toLowerCase());
    const loc = job.location.toLowerCase();
    const cityOk = wanted.some((c) => loc.includes(c)) || (loc && wanted.some((c) => canonicalCity(job.location).toLowerCase().includes(c)));
    const countryWide = /^\s*(germany|deutschland|de|dach|remote[^a-z]*(germany|de)?)\s*$/i.test(job.location);
    const remoteOk = prefs.remoteOk && (job.remote === "remote" || countryWide);
    if (!cityOk && !remoteOk && loc) {
      hits.push({ rule: "city", reason: `Location ${job.location} is not in your cities` });
    }
  }

  return hits;
}
