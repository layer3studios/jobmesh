// FILE: src/core/processor/mappers/ashby.js
import { validatePostedDate } from '../filters.js';
import { readAshbyLocations } from '../../../CompanyConfig/ashby-extractors.js';
import { normalizeWorkMode, normalizePayPeriod, toSalary } from './mapper-helpers.js';

const EMPLOYMENT_MAP = {
  FullTime: 'Full-time', PartTime: 'Part-time', Intern: 'Internship',
  Temporary: 'Temporary', Contract: 'Contract',
};

export function mapAshbyJob(raw, companyName, sourceSite) {
  const locations = readAshbyLocations(raw);
  const team = raw.team?.name ?? raw.team ?? null;
  const salaryRanges = (raw.compensation?.summaryComponents ?? [])
    .filter((component) => component.compensationType === 'Salary')
    .map(({ minValue, maxValue, currencyCode, interval }) => ({
      min: minValue, max: maxValue, currency: currencyCode, period: normalizePayPeriod(interval),
    }));
  // isRemote is true for hybrid jobs too, so it only decides when workplaceType is absent.
  const workplaceType = normalizeWorkMode(raw.workplaceType)
    ?? (raw.isRemote === true ? 'remote' : null);

  return {
    JobID: raw.id || null,
    JobTitle: raw.title || null,
    Company: companyName,
    ApplicationURL: raw.jobUrl || null,
    DirectApplyURL: raw.applyUrl || null,
    Location: locations[0] ?? null,
    AllLocations: locations,
    Department: raw.department || team,
    Team: team,
    Office: null,
    ContractType: EMPLOYMENT_MAP[raw.employmentType] || raw.employmentType || null,
    WorkplaceType: workplaceType,
    IsRemote: workplaceType ? workplaceType === 'remote' : null,
    Tags: [],
    Description: raw.descriptionHtml || null,
    DescriptionPlain: raw.descriptionPlain || null,
    AdditionalInfo: null,
    ...toSalary(salaryRanges),
    SalaryInfo: raw.compensation?.compensationTierSummary || null,
    PostedDate: validatePostedDate(raw.publishedAt, `Ashby/${raw.id}`),
    sourceSite,
    ATSPlatform: 'ashby',
    Status: 'active',
    scrapedAt: new Date(),
  };
}
