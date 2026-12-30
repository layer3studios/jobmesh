// FILE: src/services/explore/yc-board-matcher.js
// Finds the job boards we scrape that belong to a YC company.
//
// A board's name is only a word: the board "cohere" belongs to cohere.com, not to the YC
// company at cohere.io. So a name that fits only makes a board a candidate. It is matched
// when one of the board's own postings names the company's exact website, and that
// posting is kept as the proof.

import { findPostingNamingWebsite } from '../../Db/jobs/board-proof-queries.js';

/** "FurtherAI" → "furtherai" */
export const toCompanyKey = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "https://www.gusto.com/jobs" → "gusto.com" */
export const readWebsiteHost = (website) => (URL.parse(website ?? '')?.hostname ?? '').replace(/^www\./, '') || null;

/** Every board of every source that has one board per company, by key. */
export function indexBoards(siteConfigs) {
  const boardsByKey = new Map();
  for (const siteConfig of siteConfigs) {
    for (const board of siteConfig.listBoards?.() ?? []) {
      const key = toCompanyKey(board.name.split('/')[0]); // Workday: "amgen/Careers"
      const boards = boardsByKey.get(key) ?? [];
      // The lists name a few boards twice, in different capitals.
      if (!boards.some((other) => other.savedJobPrefix === board.savedJobPrefix)) boards.push({ sourceSite: siteConfig.siteName, ...board });
      boardsByKey.set(key, boards);
    }
  }
  return boardsByKey;
}

/** The company's boards, each with the `proofUrl` of a posting that names its website. */
export async function matchBoards({ name, website }, boardsByKey) {
  const websiteHost = readWebsiteHost(website);
  if (!websiteHost) return [];
  const keys = new Set([toCompanyKey(name), toCompanyKey(websiteHost.split('.').at(-2))]);
  const candidates = [...keys].flatMap((key) => boardsByKey.get(key) ?? []);
  const matched = [];
  for (const board of candidates) {
    const posting = await findPostingNamingWebsite(board, websiteHost);
    if (posting) matched.push({ ...board, proofUrl: posting.ApplicationURL });
  }
  return matched;
}
