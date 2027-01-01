'use client';
// FILE: src/components/seeker/dashboard/useJobFacets.ts
// Fetches the filter choices, each with its number of open jobs, once per session.
// Module-level cache so remounts and route transitions don't refetch.

import { useState, useEffect } from 'react';

export interface ChoiceCount { value: string; count: number }

export interface JobFacets {
  techStack: { tag: string; count: number }[];
  cities: { city: string; countryCode: string | null; count: number }[];
  countries: { countryCode: string; name: string; count: number }[];
  workModes: ChoiceCount[];
  visaSponsorship: ChoiceCount[];
  entryLevels: ChoiceCount[];
  opportunityTypes: ChoiceCount[];
}

export const EMPTY_FACETS: JobFacets = {
  techStack: [], cities: [], countries: [], workModes: [], visaSponsorship: [], entryLevels: [], opportunityTypes: [],
};

/** An older backend leaves some lists out: those filters then show no counts. */
function readFacets(body: Partial<JobFacets>): JobFacets {
  return Object.fromEntries(Object.entries(EMPTY_FACETS).map(([key, empty]) => {
    const choices = body[key as keyof JobFacets];
    return [key, Array.isArray(choices) ? choices : empty];
  })) as unknown as JobFacets;
}

let cached: JobFacets | null = null;
let inFlight: Promise<JobFacets> | null = null;

function loadFacets(): Promise<JobFacets> {
  if (cached) return Promise.resolve(cached);
  if (!inFlight) {
    inFlight = fetch('/api/seeker/jobs/facets', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : EMPTY_FACETS))
      .then((d: JobFacets) => {
        cached = readFacets(d ?? {});
        return cached;
      })
      .catch(() => EMPTY_FACETS)
      .finally(() => { inFlight = null; });
  }
  return inFlight;
}

export function useJobFacets(): JobFacets {
  const [facets, setFacets] = useState<JobFacets>(cached ?? EMPTY_FACETS);

  useEffect(() => {
    let cancelled = false;
    loadFacets().then(f => { if (!cancelled) setFacets(f); });
    return () => { cancelled = true; };
  }, []);

  return facets;
}
