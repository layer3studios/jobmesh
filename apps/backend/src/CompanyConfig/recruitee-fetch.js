// FILE: src/CompanyConfig/recruitee-fetch.js
// Recruitee's HTTP layer: jitter, the optional proxy hop and the offer fetch
// itself. Split out of recruiteeConfig.js (section 2) -- this is transport, and it
// changes for network reasons rather than for job-shape reasons.

import { requestBoard } from '../core/board-request-helpers.js';

const REQUEST_HEADERS = {
  Accept: 'application/json, text/plain, */*',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

/** Milliseconds to wait between companies: 3-7 seconds. */
export function randomDelay() {
  return 3000 + Math.floor(Math.random() * 4000);
}

function buildProxyUrl(targetUrl) {
  const proxyBase = process.env.WORKABLE_PROXY_URL;
  if (!proxyBase) return null;
  const separator = proxyBase.includes('?') ? '&' : '?';
  return `${proxyBase}${separator}url=${encodeURIComponent(targetUrl)}`;
}

/** The company's whole board, or null on a 404. Throws when it cannot be read. */
export async function fetchRecruiteeBoard(slug) {
  const targetUrl = `https://${slug}.recruitee.com/api/offers/`;
  return requestBoard(buildProxyUrl(targetUrl) || targetUrl, { headers: REQUEST_HEADERS });
}
