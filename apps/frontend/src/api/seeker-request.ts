// FILE: src/api/seeker-request.ts
// The one fetch for the newer seeker and public routes. They all answer
// `{ data }`, and errors carry a message for people and a stable code.
import { apiUrl } from '../lib/api-base';
import { SeekerApiError } from './seeker-api';

export { SeekerApiError };

const CONNECTION_MESSAGE = 'Could not reach JobMesh. Check your connection and try again.';

/** The whole answer. Use it for the routes that answer without `data`. */
export async function requestJson<Answer>(path: string, init?: RequestInit): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      credentials: 'include',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      ...init,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new SeekerApiError(0, 'NO_CONNECTION', CONNECTION_MESSAGE);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new SeekerApiError(response.status, body?.code ?? null, body?.error || `Something went wrong (${response.status}). Try again.`);
  }
  return body as Answer;
}

export async function requestData<Data>(path: string, init?: RequestInit): Promise<Data> {
  return (await requestJson<{ data: Data }>(path, init)).data;
}

export const sendJson = (method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): RequestInit =>
  ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/** The message to show for any failure. */
export const errorMessage = (error: unknown): string =>
  (error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.');

export const hasErrorCode = (error: unknown, code: string): boolean =>
  error instanceof SeekerApiError && error.code === code;
