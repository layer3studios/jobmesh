// FILE: src/types/opportunities.ts
// Programmes added by hand from their official page (docs/api-all.md).
import type { ApplyScope, OpportunityType } from './job-facts';

export type ProgrammeKind = 'research-programme' | 'fellowship' | 'internship-programme' | 'government-portal';

export interface Programme {
  _id: string;
  title: string;
  organization: string;
  kind: ProgrammeKind;
  /** null: none of the four, as with Google Summer of Code. */
  opportunityType: OpportunityType | null;
  officialUrl: string;
  summary: string;
  eligibility: string | null;
  countryCodes: string[];
  isRemote: boolean;
  applyScope: ApplyScope;
  applyCountryCodes: string[];
  opensAt: string | null;
  deadlineAt: string | null;
  deadlineNote: string | null;
  lastCheckedAt: string;
}
