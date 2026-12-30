// FILE: src/services/seo/changed-job-pages-service.js
// Tells search engines about job pages whose status just changed.
//
// A bulk write reports how many documents it changed, not which. The write stamps
// a timestamp of its own, so reading that stamp back gives exactly the jobs it
// changed, and leaves out any an admin edited in the meantime.

import { col } from '../../Db/connection.js';
import { notifyIndexNow } from './indexnow-client.js';

/**
 * Submit the pages of the jobs that now match `changedState`. Pages are addressed
 * by _id; an admin-hidden job has no page. Never throws: search engines are not
 * worth failing a sweep for.
 *
 * @param {object[]} jobIds the _ids the write was aimed at
 * @param {object} changedState what only a job changed by that write matches
 * @returns {Promise<number>} pages submitted
 */
export async function notifyChangedJobPages(jobIds, changedState) {
  try {
    const jobs = await col('jobs');
    const changedJobs = await jobs
      .find({ _id: { $in: jobIds }, ...changedState, adminHiddenAt: null }, { projection: { _id: 1 } })
      .toArray();
    if (changedJobs.length > 0) notifyIndexNow(changedJobs.map((job) => `/jobs/${job._id}`));
    return changedJobs.length;
  } catch (error) {
    console.warn(`[indexnow] could not list changed jobs: ${error.message}`);
    return 0;
  }
}
