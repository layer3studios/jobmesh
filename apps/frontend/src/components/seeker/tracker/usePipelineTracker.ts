'use client';
// FILE: src/components/seeker/tracker/usePipelineTracker.ts
// What the tracker adds to the pipeline page: which follow-ups are due, and the
// application whose details are open. The page still loads its list as before; if
// this part fails, the pipeline works without it.
import { useCallback, useMemo, useState } from 'react';
import { fetchTrackedApplications } from '../../../api/tracker-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import { useSeeker } from '../../../context/seeker/SeekerContext';
import type { AppliedJobEntry } from '../../../types';
import type { TrackedApplication, TrackerList } from '../../../types/tracker';

interface OpenedApplication { jobId: string; jobTitle: string }

export function usePipelineTracker(appliedJobs: AppliedJobEntry[]) {
  const { updateStage } = useSeeker();
  const [openedApplication, setOpenedApplication] = useState<OpenedApplication | null>(null);
  const stages = useMemo(() => new Map(appliedJobs.map((entry) => [entry.jobId, entry.stage])), [appliedJobs]);
  const key = appliedJobs.length > 0 ? appliedJobs.map((entry) => `${entry.jobId}:${entry.stage ?? ''}`).join() : null;
  const { value: list, setValue } = useLoad<TrackerList>(key, fetchTrackedApplications);

  const dueApplications = useMemo(() => list?.applications.filter((application) => application.followUp.isDue) ?? [], [list]);
  const stageOf = useCallback((jobId: string) => stages.get(jobId), [stages]);

  const replace = useCallback((changed: TrackedApplication) => {
    setValue((current) => current && {
      ...current, applications: current.applications.map((application) => (application.jobId === changed.jobId ? changed : application)),
    } as TrackerList);
    // Keeps the board's own list of stages in step. The server keeps a repeated stage as it is.
    if (stages.get(changed.jobId) !== changed.stage) void updateStage(changed.jobId, changed.stage);
  }, [setValue, stages, updateStage]);

  const open = useCallback(({ jobId, jobTitle }: OpenedApplication) => setOpenedApplication({ jobId, jobTitle }), []);
  const close = useCallback(() => setOpenedApplication(null), []);
  return { dueApplications, stageOf, replace, openedApplication, open, close };
}
