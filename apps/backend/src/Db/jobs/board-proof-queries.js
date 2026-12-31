// FILE: src/Db/jobs/board-proof-queries.js
// Does one of a board's saved postings name this website? Open and closed jobs both count.

import { col } from '../connection.js';

const escapePattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "hive.co" is found in "https://jobs.hive.co/x" and "hr@hive.co", not in "hive.com" or "beehive.co". */
export const createWebsitePattern = (host) => new RegExp(`(^|[^a-z0-9-])${escapePattern(host)}(?![a-z0-9-]|\\.[a-z0-9])`, 'i');

/** The posting, or null. `board` is what a site config's describeBoard returns. */
export async function findPostingNamingWebsite({ sourceSite, savedJobField, savedJobPrefix }, websiteHost) {
  const jobs = await col('jobs');
  const website = createWebsitePattern(websiteHost);
  return jobs.findOne({
    $and: [
      { sourceSite, [savedJobField]: new RegExp(`^${escapePattern(savedJobPrefix)}`) },
      { $or: [{ ApplicationURL: website }, { DirectApplyURL: website }, { Description: website }] },
    ],
  }, { projection: { ApplicationURL: 1 } });
}
