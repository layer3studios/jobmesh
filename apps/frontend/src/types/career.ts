// FILE: src/types/career.ts
// Resume match, suggestions and email drafts (docs/api-all.md, "Resume tools").

export type AiStatus = 'queued' | 'done' | 'failed' | 'unavailable' | 'limit_reached' | 'not_needed';

export interface AiTask<Result> {
  status: AiStatus;
  taskId: string | null;
  result: Result | null;
  errorCode: string | null;
}

export type MatchCheckStatus = 'blocked' | 'check' | 'ok' | 'unknown';

export interface MatchCheck {
  type: 'country' | 'visa' | 'experience' | 'degree';
  status: MatchCheckStatus;
  message: string;
  quote: string | null;
}

export interface SkillSet {
  found: string[];
  missing: string[];
  foundCount: number;
  totalCount: number;
}

export interface WorkCountries {
  countryCodes: string[];
  source: 'saved' | 'resume_location' | 'none';
}

export interface JobMatch {
  blockers: MatchCheck[];
  checks: MatchCheck[];
  skills: SkillSet & { label: string | null; source: 'job_requirements' | 'job_text'; niceToHave: SkillSet };
  workCountries: WorkCountries;
}

export interface JobSuggestions {
  match: JobMatch;
  ai: AiTask<{ suggestions: { action: string; reason: string }[] }>;
}

export interface ResumeLine {
  lineId: string;
  text: string;
  entryName: string | null;
  issues: { code: string; advice: string }[];
}

export interface ResumeFixes {
  lines: ResumeLine[];
  ai: AiTask<{ rewrites: { lineId: string; originalText: string; suggestedText: string }[]; rejectedCount: number }>;
}

export interface EmailText {
  subject: string;
  body: string;
}

export interface PublishedContact {
  quote: string | null;
  sourceType: string;
  sourceUrl: string | null;
  lastSeenAt: string;
}

export interface EmailDraft {
  to: string | null;
  recipientSource: 'typed' | 'published' | null;
  publishedContact?: PublishedContact | null;
  draft: EmailText;
}

export interface ColdEmail extends EmailDraft {
  ai: AiTask<EmailText>;
  remainingToday: number;
}

export interface InterviewQuestion {
  type: 'technical' | 'project' | 'behavioural' | 'company';
  question: string;
  howToAnswer: string;
}

export interface InterviewPrep {
  basic: { questions: InterviewQuestion[]; topics: { name: string; isOnResume: boolean }[] };
  ai: AiTask<{ questions: InterviewQuestion[]; topics: { name: string; whatToRevise: string[] }[] }>;
}
