// FILE: src/api/career-api.ts
import type {
  AiTask, ColdEmail, InterviewPrep, JobMatch, JobSuggestions, ResumeFixes, WorkCountries,
} from '../types/career';
import { requestData, sendJson } from './seeker-request';

const jobPath = (jobId: string, tool: string): string => `/seeker/career/jobs/${encodeURIComponent(jobId)}/${tool}`;

export const fetchJobMatch = (jobId: string, signal?: AbortSignal) => requestData<JobMatch>(jobPath(jobId, 'match'), { signal });
export const requestSuggestions = (jobId: string) => requestData<JobSuggestions>(jobPath(jobId, 'suggestions'), sendJson('POST', {}));
export const requestResumeFixes = () => requestData<ResumeFixes>('/seeker/career/resume-fixes', sendJson('POST', {}));
export const requestColdEmail = (jobId: string) => requestData<ColdEmail>('/seeker/career/cold-emails', sendJson('POST', { jobId }));
export const requestInterviewPrep = (jobId: string) => requestData<InterviewPrep>(jobPath(jobId, 'interview-prep'), sendJson('POST', {}));

export const saveWorkCountries = (countryCodes: string[]) =>
  requestData<WorkCountries>('/seeker/career/work-countries', sendJson('PUT', { countryCodes }));

export const fetchRecruiterSearch = (companyName: string, signal?: AbortSignal) =>
  requestData<{ url: string }>(`/seeker/career/recruiter-search?companyName=${encodeURIComponent(companyName)}`, { signal });

export const fetchAiTask = <Result>(taskId: string) =>
  requestData<AiTask<Result>>(`/seeker/career/ai-tasks/${encodeURIComponent(taskId)}`);
