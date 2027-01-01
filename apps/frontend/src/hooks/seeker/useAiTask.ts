'use client';
// FILE: src/hooks/seeker/useAiTask.ts
// Follows an AI task until it is finished. Asks every few seconds, and gives up
// after a while so that a page never says "working" for ever.
import { useEffect, useRef, useState } from 'react';
import { fetchAiTask } from '../../api/career-api';
import type { AiTask } from '../../types/career';

const POLL_DELAY_MILLISECONDS = 2500;
const MAXIMUM_POLLS = 48;

export function useAiTask<Result>(startedTask: AiTask<Result> | null): AiTask<Result> | null {
  const [task, setTask] = useState(startedTask);
  const pollCount = useRef(0);

  useEffect(() => {
    pollCount.current = 0;
    setTask(startedTask);
  }, [startedTask]);

  useEffect(() => {
    const taskId = task?.taskId;
    if (task?.status !== 'queued' || !taskId) return;
    let isStale = false;
    const keepWaiting = (latest: AiTask<Result>) => {
      if (isStale) return;
      pollCount.current += 1;
      // A new object, so that this effect runs again.
      setTask(pollCount.current >= MAXIMUM_POLLS && latest.status === 'queued' ? { ...latest, status: 'failed' } : { ...latest });
    };
    const timer = setTimeout(() => {
      fetchAiTask<Result>(taskId).then(keepWaiting, () => keepWaiting(task));
    }, POLL_DELAY_MILLISECONDS);
    return () => { isStale = true; clearTimeout(timer); };
  }, [task]);

  return task;
}
