// FILE: tests/_helpers/job-board-fixtures.js
// One entry per source: how its board answers for a list of job numbers, and the
// JobID each of those jobs must be saved under. The JobIDs are spelled out rather
// than computed, because changing one would re-import every job already stored.

import { useCompanies } from './fake-job-boards.js';
import { companyBoardTokens } from '../../src/CompanyConfig/greenhouse-boards.js';
import { companyBoardNames } from '../../src/CompanyConfig/ashby-boards.js';
import { companySiteNames } from '../../src/CompanyConfig/lever-companies.js';
import { companySlugs } from '../../src/CompanyConfig/recruitee-companies.js';
import { companyBoards } from '../../src/CompanyConfig/workday-boards.js';
import { companyTargets } from '../../src/CompanyConfig/personio-companies.js';
import { companyIdentifiers } from '../../src/CompanyConfig/smartrecruiters-companies.js';

export const JOB_TITLE = 'Backend Engineer';
const DESCRIPTION = '<p>Build and run the payments services.</p>';

const workdayList = (jobNumbers) => ({
  total: jobNumbers.length,
  jobPostings: jobNumbers.map((number) => ({
    title: JOB_TITLE, externalPath: `/job/Pune/Engineer_R${number}`, locationsText: 'Pune, India', bulletFields: [`R${number}`],
  })),
});

export const JOB_BOARD_FIXTURES = {
  'Greenhouse Jobs': {
    useOneCompany: () => useCompanies(companyBoardTokens, 'acme'),
    jobIdFor: (number) => `greenhouse_acme_${number}`,
    respond: (jobNumbers) => ({
      json: {
        jobs: jobNumbers.map((number) => ({
          id: number, title: JOB_TITLE, location: { name: 'Pune, India' }, content: DESCRIPTION,
          absolute_url: `https://boards.greenhouse.io/acme/jobs/${number}`,
        })),
      },
    }),
  },
  'Ashby Jobs': {
    useOneCompany: () => useCompanies(companyBoardNames, 'acme'),
    jobIdFor: (number) => `ashby_acme_job-${number}`,
    respond: (jobNumbers) => ({
      json: {
        jobs: jobNumbers.map((number) => ({
          id: `job-${number}`, title: JOB_TITLE, location: 'Bengaluru, India', descriptionHtml: DESCRIPTION,
          jobUrl: `https://jobs.ashbyhq.com/acme/job-${number}`,
        })),
      },
    }),
  },
  'Lever Jobs': {
    useOneCompany: () => useCompanies(companySiteNames, 'acme'),
    jobIdFor: (number) => `lever_job-${number}`,
    respond: (jobNumbers) => ({
      json: jobNumbers.map((number) => ({
        id: `job-${number}`, text: JOB_TITLE, country: 'IN', categories: { location: 'Pune, India' },
        description: DESCRIPTION, hostedUrl: `https://jobs.lever.co/acme/job-${number}`,
      })),
    }),
  },
  'Workable Jobs': {
    useOneCompany: () => {},
    jobIdFor: (number) => `workable_job-${number}`,
    respond: (jobNumbers) => ({
      json: {
        jobs: jobNumbers.map((number) => ({
          id: `job-${number}`, title: JOB_TITLE, description: DESCRIPTION, company: { title: 'Acme' },
          location: { city: 'Pune', countryName: 'India' }, url: `https://jobs.workable.com/view/job-${number}`,
        })),
        nextPageToken: null,
      },
    }),
  },
  'Recruitee Jobs': {
    useOneCompany: () => useCompanies(companySlugs, 'acme'),
    jobIdFor: (number) => `recruitee_acme_${number}`,
    respond: (jobNumbers) => ({
      json: {
        offers: jobNumbers.map((number) => ({
          id: number, title: JOB_TITLE, description: DESCRIPTION, company_name: 'Acme',
          locations: [{ city: 'Pune', country: 'India', country_code: 'IN' }],
          careers_url: `https://acme.recruitee.com/o/job-${number}`,
        })),
      },
    }),
  },
  'Workday Jobs': {
    useOneCompany: () => useCompanies(companyBoards, { company: 'acme', instance: 'wd1', site: 'Careers', name: 'Acme' }),
    jobIdFor: (number) => `workday_acme_R${number}`,
    respond: (jobNumbers, { method, path }) => (method === 'POST'
      ? { json: workdayList(jobNumbers) }
      : { json: { jobPostingInfo: { jobDescription: DESCRIPTION, externalUrl: `https://acme.wd1.myworkdayjobs.com${path}` } } }),
  },
  'Personio Jobs': {
    useOneCompany: () => useCompanies(companyTargets, { subdomain: 'acme', tld: 'de' }),
    jobIdFor: (number) => `personio_acme_${number}`,
    respond: (jobNumbers) => ({
      text: `<?xml version="1.0"?><workzag-jobs>${jobNumbers.map((number) => `<position><id>${number}</id>`
        + `<name>${JOB_TITLE}</name><office>Pune, India</office><jobDescriptions><jobDescription><name>Tasks</name>`
        + '<value>Build the payments services</value></jobDescription></jobDescriptions></position>').join('')}</workzag-jobs>`,
    }),
  },
  'SmartRecruiters Jobs': {
    useOneCompany: () => useCompanies(companyIdentifiers, 'Acme'),
    jobIdFor: (number) => `sr_Acme_${number}`,
    respond: (jobNumbers, { path }) => {
      const detailMatch = path.match(/\/postings\/(\d+)/);
      if (detailMatch) {
        return {
          json: {
            id: detailMatch[1], postingUrl: `https://jobs.smartrecruiters.com/Acme/${detailMatch[1]}-backend-engineer`,
            jobAd: { sections: { jobDescription: { title: 'Job Description', text: DESCRIPTION } } },
          },
        };
      }
      return {
        json: {
          content: jobNumbers.map((number) => ({
            id: String(number), name: JOB_TITLE, company: { name: 'Acme' }, location: { fullLocation: 'Pune, India' },
          })),
        },
      };
    },
  },
};
