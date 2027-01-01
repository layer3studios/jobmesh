// JSON-LD JobPosting builder (SEO-PLAN §2 — Google for Jobs, critical). Pure.
// Required fields per schema.org/JobPosting + Google Search Central: title,
// description, datePosted, validThrough, employmentType, hiringOrganization,
// jobLocation. Optional baseSalary is emitted ONLY when a salary is present
// (never emit null — Google drops postings with malformed fields).
import { countryName } from '../countries';
import { getApplyUrl } from '../subdomain-urls';

export interface JobPostingSchemaInput {
  title: string;
  descriptionHtml: string;
  postedAt: string;
  validThrough: string;
  /** null when the posting does not state one: nothing is claimed then. */
  employmentType?: string | null;
  companySlug: string;
  location?: string;
  addressRegion?: string;
  /** Two-letter code, or null when the posting names no country. Native postings leave it out: they are in India. */
  countryCode?: string | null;
  /** Countries a remote candidate may live in. Empty when the posting does not say. Native postings leave it out. */
  applicantCountryCodes?: string[];
  salary?: { minValue?: number; maxValue?: number; currency?: string; unitText?: string } | null;
  isRemote?: boolean;
  /**
   * True only when the candidate applies ON JobMesh (native postings). Scraped
   * listings send people to the employer's own site, and Google's guidelines
   * treat a false `directApply: true` as misrepresentation. Default true.
   */
  directApply?: boolean;
}

export interface JobPostingCompanyInput {
  name: string;
  logoUrl?: string;
  /**
   * The organisation's own URL. Defaults to its careers page on apply.jobmesh.in,
   * which only exists for native companies; pass null for scraped ones.
   */
  sameAs?: string | null;
}

const GOOGLE_EMPLOYMENT_TYPES = ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'TEMPORARY', 'INTERN', 'VOLUNTEER', 'PER_DIEM', 'OTHER'];

/**
 * Map a scraped ATS value ("Full-time", "Contract", "Internship"...) onto
 * Google's fixed enum. Anything unrecognised becomes FULL_TIME, the common
 * case, rather than a value Google rejects.
 */
export function normalizeEmploymentType(raw?: string | null): string {
  const value = (raw ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (GOOGLE_EMPLOYMENT_TYPES.includes(value)) return value;
  if (/INTERN/.test(value)) return 'INTERN';
  if (/PART/.test(value)) return 'PART_TIME';
  if (/CONTRACT|FREELANCE/.test(value)) return 'CONTRACTOR';
  if (/TEMP|SEASONAL/.test(value)) return 'TEMPORARY';
  return 'FULL_TIME';
}

const NATIVE_COUNTRY = 'IN';

export function buildJobPostingSchema(job: JobPostingSchemaInput, company: JobPostingCompanyInput) {
  const countryCode = job.countryCode === undefined ? NATIVE_COUNTRY : job.countryCode;
  const locality = job.location ?? (job.countryCode === undefined ? 'India' : null);
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: job.descriptionHtml,
    datePosted: job.postedAt,
    validThrough: job.validThrough,
    ...(job.employmentType === null ? {} : { employmentType: normalizeEmploymentType(job.employmentType) }),
    directApply: job.directApply ?? true,
    hiringOrganization: {
      '@type': 'Organization',
      name: company.name,
      ...(company.sameAs === null ? {} : { sameAs: company.sameAs ?? getApplyUrl(`/${job.companySlug}`) }),
      ...(company.logoUrl ? { logo: company.logoUrl } : {}),
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        ...(locality ? { addressLocality: locality } : {}),
        ...(job.addressRegion ? { addressRegion: job.addressRegion } : {}),
        ...(countryCode ? { addressCountry: countryCode } : {}),
      },
    },
  };

  if (job.salary && (job.salary.minValue != null || job.salary.maxValue != null)) {
    schema.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: job.salary.currency ?? 'INR',
      value: {
        '@type': 'QuantitativeValue',
        ...(job.salary.minValue != null ? { minValue: job.salary.minValue } : {}),
        ...(job.salary.maxValue != null ? { maxValue: job.salary.maxValue } : {}),
        unitText: job.salary.unitText ?? 'YEAR',
      },
    };
  }

  if (job.isRemote) {
    // Google needs BOTH for a remote role: the telecommute flag, and where
    // applicants may live. Without jobLocationType it is listed as on-site.
    schema.jobLocationType = 'TELECOMMUTE';
    const countries = (job.applicantCountryCodes ?? [NATIVE_COUNTRY]).map((code) => ({ '@type': 'Country', name: countryName(code) }));
    if (countries.length > 0) schema.applicantLocationRequirements = countries.length === 1 ? countries[0] : countries;
  }

  return schema;
}
