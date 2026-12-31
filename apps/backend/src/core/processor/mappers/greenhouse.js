// FILE: src/core/processor/mappers/greenhouse.js
// NOTE on PostedDate: `updated_at` is bumped by every edit and made old jobs look new.
// `first_published` is the real date, and is the only one read.

import { validatePostedDate } from '../filters.js';
import { readGreenhouseLocations } from '../../../CompanyConfig/greenhouseConfig.js';
import { normalizePayPeriod, toSalary } from './mapper-helpers.js';

export function mapGreenhouseJob(raw, companyName, sourceSite) {
  let salaryInfo = null;
  if (Array.isArray(raw.metadata)) {
    const meta = raw.metadata.find(m =>
      m.name && (m.name.toLowerCase().includes('salary') || m.name.toLowerCase().includes('compensation')),
    );
    if (meta?.value) salaryInfo = String(meta.value);
  }

  const depts = Array.isArray(raw.departments) ? raw.departments : [];
  const offices = Array.isArray(raw.offices) ? raw.offices : [];
  const locations = readGreenhouseLocations(raw);

  // Greenhouse has no work-mode field. "Pune" alone does not say on-site, so only a
  // place that says remote or hybrid sets one here.
  const locationText = (raw.location?.name || '').toLowerCase();
  let workplaceType = null;
  if (locationText.includes('hybrid')) workplaceType = 'hybrid';
  else if (locationText.includes('remote')) workplaceType = 'remote';

  const salaryRanges = (raw.pay_input_ranges ?? []).map((range) => ({
    min: range.min_cents / 100, max: range.max_cents / 100, currency: range.currency_type, period: normalizePayPeriod(range.title),
  }));
  const descPlain = raw.content
    ? raw.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    : null;

  return {
    JobID: String(raw.id || ''),
    JobTitle: raw.title || null,
    Company: companyName,
    ApplicationURL: raw.absolute_url || null,
    DirectApplyURL: null,
    Location: raw.location?.name || locations[0] || null,
    AllLocations: locations,
    Department: depts[0]?.name || null,
    Team: null,
    Office: offices[0]?.name || null,
    ContractType: null,
    WorkplaceType: workplaceType,
    IsRemote: workplaceType ? workplaceType === 'remote' : null,
    Tags: [],
    Description: raw.content || null,
    DescriptionPlain: descPlain,
    AdditionalInfo: null,
    ...toSalary(salaryRanges),
    SalaryInfo: salaryInfo,
    PostedDate: validatePostedDate(raw.first_published, `Greenhouse/${raw.id}`),
    sourceLanguage: raw.language || null,
    sourceClosingDate: raw.application_deadline || null,
    sourceSite,
    ATSPlatform: 'greenhouse',
    Status: 'active',
    scrapedAt: new Date(),
  };
}
