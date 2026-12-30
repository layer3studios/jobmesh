// FILE: src/core/processor/mappers/lever.js
import { validatePostedDate } from '../filters.js';
import { readLeverLocations } from '../../../CompanyConfig/lever-extractors.js';
import { normalizeWorkMode, normalizePayPeriod } from './mapper-helpers.js';

/** The requirements are in `lists`, outside `description`: join them or they are lost. */
function joinDescription(raw) {
  const lists = (Array.isArray(raw.lists) ? raw.lists : [])
    .map(({ text, content }) => `<h3>${text ?? ''}</h3><ul>${content ?? ''}</ul>`);
  return [raw.description, ...lists].filter(Boolean).join('\n') || null;
}

export function mapLeverJob(raw, companyName, sourceSite) {
  const cats = raw.categories || {};
  const salary = raw.salaryRange || {};
  const locations = readLeverLocations(raw);
  const workplaceType = normalizeWorkMode(raw.workplaceType);
  const postedDate = raw.createdAt ? validatePostedDate(raw.createdAt, `Lever/${raw.id}`) : null;

  return {
    JobID: raw.id || null,
    JobTitle: raw.text || null,
    Company: companyName,
    ApplicationURL: raw.hostedUrl || raw.applyUrl || null,
    DirectApplyURL: raw.applyUrl || null,
    Location: locations[0] ?? null,
    AllLocations: locations,
    Department: cats.department || null,
    Team: cats.team || null,
    ContractType: cats.commitment || null,
    WorkplaceType: workplaceType,
    IsRemote: workplaceType ? workplaceType === 'remote' : null,
    Tags: Array.isArray(raw.tags) ? raw.tags : [],
    Description: joinDescription(raw),
    DescriptionPlain: null, // built from Description, so the lists are included
    AdditionalInfo: raw.additional || null,
    SalaryMin: salary.min ?? null,
    SalaryMax: salary.max ?? null,
    SalaryCurrency: salary.currency || null,
    SalaryInterval: normalizePayPeriod(salary.interval),
    SalaryInfo: null,
    PostedDate: postedDate,
    sourceSite,
    ATSPlatform: 'lever',
    Status: 'active',
    scrapedAt: new Date(),
  };
}
