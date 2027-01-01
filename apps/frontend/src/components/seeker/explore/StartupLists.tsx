'use client';
// FILE: src/components/seeker/explore/StartupLists.tsx
// Funded startups (each round with its source) and Y Combinator companies.
import { Rocket } from 'lucide-react';
import { fetchFundedStartups, fetchYcCompanies } from '../../../api/explore-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import { countryName } from '../../../lib/countries';
import { Badge, Button, Checkbox, EmptyState } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { formatDay } from '../opportunities/programme-text';
import Pagination from '../Pagination';
import { EdSection } from '../today/shared';
import { countOf, describeRound } from './explore-text';
import type { ExploreParams } from './useExploreParams';

interface Props { params: ExploreParams; onOpenCompany: (companyKey: string) => void }
const outside = { target: '_blank', rel: 'noopener noreferrer' };

export function FundedStartups({ params: { country, page, change }, onOpenCompany }: Props) {
  const { value, error, isLoading, reload } = useLoad(`${country}/${page}`, (signal) => fetchFundedStartups({ country, page }, signal));
  return (
    <EdSection id="funded" number="01" kicker="Funded startups" title={value?.totalStartups ? countOf(value.totalStartups, 'funding round') : 'Newest funding rounds'}>
      {isLoading ? <ListSkeleton label="Loading funded startups" />
        : error || !value ? <LoadError title="The startups did not load" message={error?.message ?? ''} onRetry={reload} />
          : value.startups.length === 0 ? <div style={{ paddingTop: 18 }}><EmptyState icon={<Rocket size={28} />} title="No funding rounds here yet" body="We add a round only with a link to the announcement or a news report." /></div>
            : (
              <ul className="ct-list">
                {value.startups.map((startup) => (
                  <li key={startup._id} className="ct-row">
                    <div className="ct-row__main">
                      <h3 className="ct-row__title">{startup.companyName}</h3>
                      <p className="ct-row__text">{describeRound(startup)}</p>
                      <p className="ct-meta">
                        <span>{formatDay(startup.announcedAt)}</span><span>{startup.countryCodes.map(countryName).join(', ') || 'Country not stated'}</span>
                        <a className="ct-link" href={startup.sourceUrl} {...outside}>{startup.sourceName ?? 'Source'}</a>
                      </p>
                    </div>
                    <div className="ct-row__actions"><Button variant="secondary" size="sm" onClick={() => onOpenCompany(startup.companyKey)} aria-label={`Details of ${startup.companyName}`}>Details</Button></div>
                  </li>
                ))}
              </ul>
            )}
      {value && <Pagination page={page} totalPages={value.totalPages} onPageChange={(next) => change({ page: String(next) }, 'push')} />}
    </EdSection>
  );
}

export function YcStartups({ params: { country, page, read, change }, onOpenCompany }: Props) {
  const isHiring = read('hiring') === 'yes';
  const hasJobBoard = read('board') === 'yes';
  const { value, error, isLoading, reload } = useLoad(
    [country, page, isHiring, hasJobBoard].join(), (signal) => fetchYcCompanies({ country, page, isHiring, hasJobBoard }, signal),
  );
  return (
    <EdSection id="yc" number="01" kicker="Y Combinator" title={value ? countOf(value.totalCompanies, 'startup') : 'Startups backed by Y Combinator'}>
      <div className="ex-checks">
        <Checkbox label="Hiring, says YC" checked={isHiring} onChange={() => change({ hiring: isHiring ? '' : 'yes', page: '' })} />
        <Checkbox label="Jobs on JobMesh" checked={hasJobBoard} onChange={() => change({ board: hasJobBoard ? '' : 'yes', page: '' })} />
      </div>
      {isLoading ? <ListSkeleton label="Loading YC startups" />
        : error || !value ? <LoadError title="The startups did not load" message={error?.message ?? ''} onRetry={reload} />
          : value.companies.length === 0 ? <p className="ed__empty">No YC startup matches. Try another country or clear a filter.</p>
            : (
              <ul className="ct-list">
                {value.companies.map((company) => (
                  <li key={company.slug} className="ct-row">
                    <div className="ct-row__main">
                      <h3 className="ct-row__title">{company.name}</h3>
                      {company.oneLiner && <p className="ct-row__text">{company.oneLiner}</p>}
                      <p className="ct-meta">
                        {company.batch && <span>{company.batch}</span>}{company.industry && <span>{company.industry}</span>}
                        <span>{company.locations || 'Place not stated'}</span>
                        {company.isHiring && <Badge variant="success" size="sm">Hiring, says YC</Badge>}
                      </p>
                    </div>
                    <div className="ct-row__actions">
                      {company.hasJobBoard && <Button variant="secondary" size="sm" onClick={() => onOpenCompany(company.companyKey)} aria-label={`Jobs at ${company.name}`}>Jobs</Button>}
                      <Button as="a" href={company.ycUrl} {...outside} variant="ghost" size="sm" aria-label={`${company.name} on Y Combinator`}>YC page</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
      {value && <Pagination page={page} totalPages={value.totalPages} onPageChange={(next) => change({ page: String(next) }, 'push')} />}
    </EdSection>
  );
}
