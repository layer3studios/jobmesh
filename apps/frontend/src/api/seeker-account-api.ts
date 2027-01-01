// FILE: src/api/seeker-account-api.ts
// Saved answers and connected apps of the signed-in seeker.
import type { ConnectedApp, SavedAnswer, SavedAnswerList } from '../types/seeker-account';
import { requestData, sendJson } from './seeker-request';

const answerPath = (answerKey: string): string => `/seeker/saved-answers/${encodeURIComponent(answerKey)}`;

export const fetchSavedAnswers = (signal?: AbortSignal) => requestData<SavedAnswerList>('/seeker/saved-answers', { signal });
export const saveAnswer = ({ answerKey, question, answer }: Pick<SavedAnswer, 'answerKey' | 'question' | 'answer'>) =>
  requestData<SavedAnswer>(answerPath(answerKey), sendJson('PUT', { question, answer }));
export const deleteSavedAnswer = (answerKey: string) => requestData<{ isDeleted: boolean }>(answerPath(answerKey), sendJson('DELETE'));

export const fetchConnectedApps = (signal?: AbortSignal) => requestData<ConnectedApp[]>('/seeker/connected-apps', { signal });
export const disconnectApp = (appId: string) =>
  requestData<{ isDisconnected: boolean }>(`/seeker/connected-apps/${encodeURIComponent(appId)}`, sendJson('DELETE'));
