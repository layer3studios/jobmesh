'use client';
// FILE: src/hooks/seeker/useCareerRequest.ts
// A resume tool that runs when asked for, not when a page opens: some are counted
// per day. Two answers are not failures but steps the user still has to take.
import { useCallback, useRef, useState } from 'react';
import { errorMessage, hasErrorCode } from '../../api/seeker-request';

export type CareerRequestState = 'idle' | 'loading' | 'needs_consent' | 'needs_resume' | 'failed' | 'ready';

export interface CareerRequest<Value> {
  state: CareerRequestState;
  value: Value | null;
  message: string | null;
  start: () => void;
}

export function useCareerRequest<Value>(send: () => Promise<Value>): CareerRequest<Value> {
  const [state, setState] = useState<CareerRequestState>('idle');
  const [value, setValue] = useState<Value | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const isRunning = useRef(false);
  const sendRef = useRef(send);
  sendRef.current = send;

  const start = useCallback(() => {
    if (isRunning.current) return;
    isRunning.current = true;
    setState('loading');
    sendRef.current()
      .then((answer) => { setValue(answer); setState('ready'); })
      .catch((failure: unknown) => {
        setMessage(errorMessage(failure));
        if (hasErrorCode(failure, 'CONSENT_REQUIRED')) setState('needs_consent');
        else if (hasErrorCode(failure, 'NO_PROFILE')) setState('needs_resume');
        else setState('failed');
      })
      .finally(() => { isRunning.current = false; });
  }, []);

  return { state, value, message, start };
}
