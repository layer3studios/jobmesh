// FILE: src/services/explore/company-site-reader.js
// Reads a company's own website for its published hiring addresses: the home page, and
// the careers, jobs or contact pages it links to on the same site.
//
// Polite by design: robots.txt is respected, at most four requests per company with a
// pause between them, and a site that answers with an error is left alone.

import { requestBoard } from '../../core/board-request-helpers.js';
import { sleep } from '../../utils.js';
import { readHiringEmails } from './hiring-email-reader.js';
import { readWebsiteHost } from './yc-board-matcher.js';

const REQUEST_OPTIONS = {
  isText: true, timeoutMilliseconds: 10_000, maximumBytes: 2_000_000,
  headers: { 'User-Agent': 'Mozilla/5.0 (compatible; careers-page-reader/1.0)', Accept: 'text/html' },
};
const REQUEST_DELAY_MILLISECONDS = 500;
const MAXIMUM_LINKED_PAGES = 2;
const HIRING_PAGE = /career|jobs?\b|join[-_ ]?us|hiring|work[-_ ]with|contact/i;

/** The paths robots.txt closes to every robot. Allow lines are not read, so this errs on closed. */
export function readClosedPaths(robotsText) {
  const closedPaths = [];
  let isForEveryone = false;
  let isAgentList = false;
  for (const line of String(robotsText ?? '').split(/\r?\n/)) {
    const [, field, value] = /^\s*(user-agent|disallow)\s*:\s*([^#]*)/i.exec(line) ?? [];
    if (!field) continue;
    if (field.toLowerCase() === 'user-agent') {
      isForEveryone = (isAgentList && isForEveryone) || value.trim() === '*';
      isAgentList = true;
    } else {
      isAgentList = false;
      if (isForEveryone && value.trim()) closedPaths.push(value.trim().replace(/\*.*$/, ''));
    }
  }
  return closedPaths;
}

/** Links on the page to the same site's careers, jobs or contact pages. */
export function findHiringPages(html, pageUrl) {
  const host = readWebsiteHost(pageUrl);
  const links = [...String(html ?? '').matchAll(/<a\b[^>]*?href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)]
    .filter(([, href, label]) => HIRING_PAGE.test(href) || HIRING_PAGE.test(label.replace(/<[^>]*>/g, ' ')))
    .map(([, href]) => URL.parse(href, pageUrl))
    .filter((url) => url && /^https?:$/.test(url.protocol) && readWebsiteHost(url.href) === host && url.href !== pageUrl);
  return [...new Set(links.map((url) => url.href))].slice(0, MAXIMUM_LINKED_PAGES);
}

/** [{ email, quote, sourceUrl }]. Throws when the home page cannot be read. */
export async function readCompanySite({ name, website }, { request = requestBoard, wait = sleep } = {}) {
  const websiteHost = readWebsiteHost(website);
  // A public name only: never an address inside our own network.
  if (!websiteHost || !/\.[a-z]{2,}$/i.test(websiteHost)) return [];
  const homeUrl = new URL(website).href;
  const closedPaths = readClosedPaths(await request(new URL('/robots.txt', homeUrl).href, REQUEST_OPTIONS).catch(() => null));
  const isOpen = (url) => !closedPaths.some((path) => new URL(url).pathname.startsWith(path));

  const found = new Map();
  const readPage = async (url) => {
    const html = await request(url, REQUEST_OPTIONS);
    for (const hit of readHiringEmails(html, { companyName: name, websiteHost })) {
      if (!found.has(hit.email)) found.set(hit.email, { ...hit, sourceUrl: url });
    }
    return html;
  };

  if (!isOpen(homeUrl)) return [];
  const homePage = await readPage(homeUrl);
  for (const url of findHiringPages(homePage, homeUrl).filter(isOpen)) {
    await wait(REQUEST_DELAY_MILLISECONDS);
    await readPage(url).catch(() => null); // one page less
  }
  return [...found.values()];
}
