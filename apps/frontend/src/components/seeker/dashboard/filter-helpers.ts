// FILE: src/components/seeker/dashboard/filter-helpers.ts
import type { IJob } from '../../../types';

/** Leave out what only this user hides. Everything else is filtered by the server. */
export function applyClientFilters(
  jobs: IJob[],
  dismissedJobIds: Set<string>,
  appliedJobIds: Set<string>,
  hideApplied: boolean,
): IJob[] {
  return jobs.filter((job) => !dismissedJobIds.has(job._id) && !(hideApplied && appliedJobIds.has(job._id)));
}
