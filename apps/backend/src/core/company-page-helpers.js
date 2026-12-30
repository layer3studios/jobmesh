// FILE: src/core/company-page-helpers.js
// Paging for sources that publish one job board per company.
//
// Each "page" is one company, read when the engine asks for it and released once
// its jobs are saved. Nothing is kept between pages or between runs, so every
// scrape sees today's boards and memory never holds more than one company.

import { sleep } from '../utils.js';

const resolveDelay = (delay) => (typeof delay === 'function' ? delay() : delay);

/**
 * Build the paging half of a site config.
 *
 * @param {object} options
 * @param {Array} options.companies one entry per board
 * @param {(company: any) => Promise<Array|object|null>} options.readCompany returns
 *   the company's matching jobs, or null when the board no longer exists. Must throw
 *   when the board could not be read. A board that broke off partway returns
 *   { jobs, readError }, so the jobs it did list are still saved.
 * @param {(company: any) => object} options.describeBoard returns
 *   { name, savedJobField, savedJobPrefix }: how to recognise this company's jobs
 *   among the ones already saved, so a failed read can leave them alone.
 * @param {number|(() => number)} [options.delayMilliseconds] pause between companies
 */
export function createCompanyPages({ companies, readCompany, describeBoard, delayMilliseconds = 0 }) {
  return {
    limit: 1,
    ignoreLengthCheck: true, // a company with no jobs must not end the run
    getTotal: () => companies.length,

    async fetchPage(companyIndex) {
      if (companyIndex >= companies.length) return { jobs: [], readError: null };
      if (companyIndex > 0) await sleep(resolveDelay(delayMilliseconds));
      const board = await readCompany(companies[companyIndex]);
      if (Array.isArray(board) || !board) return { jobs: board ?? [], readError: null };
      return { jobs: board.jobs, readError: board.readError };
    },

    getJobs: (page) => page.jobs,
    describeBoard: (companyIndex) => describeBoard(companies[companyIndex]),
  };
}
