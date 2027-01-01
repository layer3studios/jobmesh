'use client';
// FILE: src/hooks/shared/useLoad.ts
// Loads something once, and again when `key` changes. Keeps the three states a
// page has to draw — loading, failed, loaded — and drops answers that come late.
import { useCallback, useEffect, useRef, useState } from 'react';

export interface LoadState<Value> {
  value: Value | null;
  error: Error | null;
  isLoading: boolean;
  reload: () => void;
  /** Replace the value after a change, without asking the server again. */
  setValue: (next: Value | ((current: Value | null) => Value | null)) => void;
}

/** A null key means "not yet": nothing is asked until there is one. */
export function useLoad<Value>(key: string | null, load: (signal: AbortSignal) => Promise<Value>): LoadState<Value> {
  const [value, setValue] = useState<Value | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(key !== null);
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (key === null) { setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    loadRef.current(controller.signal)
      .then((loaded) => { if (!controller.signal.aborted) setValue(loaded); })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setValue(null);
        setError(failure instanceof Error ? failure : new Error('Something went wrong. Try again.'));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return { value, error, isLoading, reload, setValue: setValue as LoadState<Value>['setValue'] };
}
