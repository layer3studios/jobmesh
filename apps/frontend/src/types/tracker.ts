// FILE: src/types/tracker.ts
// The application tracker (docs/api-all.md, "Application tracker").
import type { StageName } from '../components/seeker/pipeline-stages';

export interface TrackerEvent {
  at: string;
  type: 'stage_changed' | 'note_saved' | 'date_set' | 'followed_up';
  from?: string;
  to?: string;
  field?: string;
  value?: string | null;
}

export interface TrackedApplication {
  jobId: string;
  jobTitle: string;
  company: string;
  location: string | null;
  applicationUrl: string | null;
  stage: StageName;
  appliedAt: string | null;
  stageUpdatedAt: string | null;
  notes: string;
  interviewAt: string | null;
  offerDeadlineAt: string | null;
  followUp: { dueAt: string | null; isDue: boolean; lastSentAt: string | null };
  /** Only when one application is read. Newest first. */
  history?: TrackerEvent[];
}

export interface TrackerList {
  applications: TrackedApplication[];
  stageCounts: Record<string, number>;
  followUpDueCount: number;
}

/** null clears a date. */
export interface TrackerUpdate {
  stage?: StageName;
  notes?: string;
  followUpDueAt?: string | null;
  interviewAt?: string | null;
  offerDeadlineAt?: string | null;
}
