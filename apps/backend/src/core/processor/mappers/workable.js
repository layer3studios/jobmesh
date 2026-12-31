// FILE: src/core/processor/mappers/workable.js
import { validatePostedDate } from '../filters.js';
import { readWorkableLocations, joinWorkableDescription } from '../../../CompanyConfig/workable-extractors.js';
import { normalizeWorkMode, NO_SALARY } from './mapper-helpers.js';

export function mapWorkableJob(raw, companyName, sourceSite) {
  const locations = readWorkableLocations(raw);
  const workplaceType = normalizeWorkMode(raw.workplace);

  return {
    JobID: raw.id || null,
    JobTitle: raw.title || null,
    Company: companyName,
    ApplicationURL: raw.url || null,
    DirectApplyURL: raw.url || null,
    Location: locations[0] ?? null,
    AllLocations: locations,
    Department: raw.department || null,
    Team: null,
    Office: null,
    ContractType: raw.employmentType || null,
    WorkplaceType: workplaceType,
    IsRemote: workplaceType ? workplaceType === 'remote' : null,
    Tags: [],
    Description: joinWorkableDescription(raw) || null,
    DescriptionPlain: null, // built from Description
    AdditionalInfo: null,
    ...NO_SALARY, // the public search has no pay fields
    SalaryInfo: null,
    PostedDate: validatePostedDate(raw.created, `Workable/${raw.id}`),
    sourceLanguage: raw.language || null,
    sourceSite,
    ATSPlatform: 'workable',
    Status: 'active',
    scrapedAt: new Date(),
  };
}
