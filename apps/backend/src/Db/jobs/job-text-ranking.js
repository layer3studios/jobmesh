// FILE: src/Db/jobs/job-text-ranking.js
// When a text search may be ordered by relevance, and how. To rank, Mongo first holds
// every matching job in memory. That is quick for a few thousand jobs, but:
//   - a word that most jobs contain would take many seconds and hundreds of megabytes,
//     so such a wide search is shown newest first instead;
//   - several ranked searches at once slow each other down a hundredfold (ten took 10
//     seconds, one takes 0.1), so they run one after another.

import { hasTextSearch } from './jobs-query-builder.js';

export const MAXIMUM_RANKED_JOBS = 5_000;
const RANKING_TIMEOUT_MILLISECONDS = 8_000; // one slow search must not hold up the others

let lastRanking = Promise.resolve();

export async function canRankByRelevance(jobs, query) {
  if (!hasTextSearch(query)) return false;
  // The words alone: Mongo holds their matches before it looks at the other filters.
  const words = query.$and.find((clause) => clause.$text);
  return await jobs.countDocuments(words, { limit: MAXIMUM_RANKED_JOBS + 1 }) <= MAXIMUM_RANKED_JOBS;
}

/** Runs `read(options)` once every ranked search asked for earlier has ended, well or badly. */
export function readRanked(read) {
  const ranking = lastRanking.then(() => read({ maxTimeMS: RANKING_TIMEOUT_MILLISECONDS }));
  lastRanking = ranking.catch(() => {});
  return ranking;
}
