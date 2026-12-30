// FILE: src/tasks/cleanup-schedule.js
// Schedules the nightly clean-up tasks, at hours when neither the 06:00 scrape
// nor the 09:00 liveness sweep is running.
//
// ONE AT A TIME. The tasks share a queue, so one that runs long delays the next
// instead of overlapping it, and a task still waiting is not queued twice.
//
// The tasks run inside the server, on its shared database connection. Each only
// closes that connection when its file is run directly from the command line.

import { isFeatureEnabled as defaultIsFeatureEnabled } from '../models/admin/feature-flags-model.js';
import { checkPostingDeadlines } from './check-posting-deadlines.js';
import { autoArchiveStale } from './auto-archive-stale.js';
import { processErasureRequests } from './process-erasure-requests.js';

/** Server time, like every other schedule in server.js. */
export const CLEANUP_TASKS = Object.freeze([
  {
    name: 'posting deadlines', schedule: '0 2 * * *', flagName: 'postingDeadlineCronEnabled',
    run: () => checkPostingDeadlines(),
  },
  {
    name: 'stale candidate archive', schedule: '30 2 * * *', flagName: 'autoArchiveCronEnabled',
    run: () => autoArchiveStale(),
  },
  {
    // Permanently deletes personal data, so its flag stays off until an admin turns it on.
    name: 'erasure requests', schedule: '0 3 * * *', flagName: 'erasureCronEnabled',
    run: () => processErasureRequests(),
  },
]);

/**
 * Register every clean-up task with `cron`. Returns the task handlers by name,
 * each resolving once that run is finished or skipped. No handler ever rejects.
 */
export function scheduleCleanupTasks(cron, {
  tasks = CLEANUP_TASKS, isFeatureEnabled = defaultIsFeatureEnabled,
} = {}) {
  const waitingTaskNames = new Set();
  let queue = Promise.resolve();

  const runTask = async ({ name, flagName, run }) => {
    try {
      // Read when the task starts, not when it was queued, so a flag switched off
      // in the meantime is respected.
      if (!(await isFeatureEnabled(flagName))) {
        console.log(`[cron] ${name} SKIPPED (${flagName}=false)`);
        return;
      }
      console.log(`[cron] ${name}`);
      await run();
    } catch (error) {
      console.error(`[cron] ${name} failed: ${error.message}`);
    }
  };

  const handlers = {};
  for (const task of tasks) {
    handlers[task.name] = () => {
      if (waitingTaskNames.has(task.name)) {
        console.log(`[cron] ${task.name} is still waiting or running — skipping this trigger`);
        return queue;
      }
      waitingTaskNames.add(task.name);
      queue = queue.then(() => runTask(task)).finally(() => waitingTaskNames.delete(task.name));
      return queue;
    };
    cron.schedule(task.schedule, handlers[task.name]);
  }
  console.log(`[cron] ${tasks.length} clean-up tasks scheduled`);
  return handlers;
}
