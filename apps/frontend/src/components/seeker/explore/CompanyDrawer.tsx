'use client';
// FILE: src/components/seeker/explore/CompanyDrawer.tsx
// What we know about one company, each fact with the page it comes from.
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { fetchCompanyProfile } from '../../../api/explore-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import { countryName } from '../../../lib/countries';
import type { CompanyProfile } from '../../../types/explore';
import { Button, Drawer } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { formatDay } from '../opportunities/programme-text';
import { describeCounts, describeRound, describeTrend } from './explore-text';

const outside = { target: '_blank', rel: 'noopener noreferrer' };

function YcFacts({ yc }: { yc: NonNullable<CompanyProfile['yc']> }) {
  return (
    <section>
      <p className="jb-section__label">Y Combinator</p>
      {yc.oneLiner && <p className="ct-row__text">{yc.oneLiner}</p>}
      <p className="ct-meta" style={{ margin: '8px 0' }}>
        {yc.batch && <span>{yc.batch}</span>}{yc.industry && <span>{yc.industry}</span>}{yc.teamSize && <span>Team of {yc.teamSize}</span>}{yc.locations && <span>{yc.locations}</span>}
      </p>
      <p className="ct-note"><a href={yc.ycUrl} {...outside}>YC page</a>{yc.website && <> · <a href={yc.website} {...outside}>Website</a></>}</p>
    </section>
  );
}

function CompanyFacts({ company }: { company: CompanyProfile }) {
  return (
    <div className="ct-form" style={{ gap: 28 }}>
      <section className="ct-form">
        <p className="ct-meta"><b>{describeCounts(company)}</b><span>{describeTrend(company.hiringTrend)}</span></p>
        {company.countries.length > 0 && <p className="ct-row__text">{company.countries.map((entry) => `${entry.name} (${entry.openJobs})`).join(', ')}</p>}
        {company.openJobs > 0 && <div><Button as="a" href={`/jobs?company=${encodeURIComponent(company.companyName)}`} variant="secondary" size="sm">See all jobs</Button></div>}
      </section>
      {company.latestJobs.length > 0 && (
        <section>
          <p className="jb-section__label">Newest jobs</p>
          <ul className="ct-list">
            {company.latestJobs.map((job) => (
              <li key={job._id} className="ct-row" style={{ padding: '10px 0' }}>
                <div className="ct-row__main">
                  <h3 className="ct-row__title"><Link href={`/jobs/${job._id}`}>{job.JobTitle}</Link></h3>
                  <p className="ct-meta">{[job.city, job.countryCode && countryName(job.countryCode)].filter(Boolean).join(', ') || 'Place not stated'}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {company.yc && <YcFacts yc={company.yc} />}
      {company.fundingRounds.length > 0 && (
        <section>
          <p className="jb-section__label">Funding</p>
          {company.fundingRounds.map((round) => (
            <p key={round._id} className="ct-note">{describeRound(round)}, {formatDay(round.announcedAt)}. <a href={round.sourceUrl} {...outside}>{round.sourceName ?? 'Source'}</a></p>
          ))}
        </section>
      )}
      {company.hiringEmails.length > 0 && (
        <section>
          <p className="jb-section__label">Hiring address they publish</p>
          {company.hiringEmails.map(({ email, sourceUrl }) => (
            <p key={email} className="ct-note"><a href={`mailto:${email}`}>{email}</a> · <a href={sourceUrl} {...outside}>where it is published <ArrowUpRight size={11} /></a></p>
          ))}
        </section>
      )}
    </div>
  );
}

export default function CompanyDrawer({ companyKey, onClose }: { companyKey: string; onClose: () => void }) {
  const { value, error, isLoading, reload } = useLoad(companyKey, (signal) => fetchCompanyProfile(companyKey, signal));
  return (
    <Drawer isOpen onClose={onClose} title={value?.companyName ?? 'Company'}>
      {isLoading ? <ListSkeleton label="Loading the company" />
        : error || !value ? <LoadError title="The company did not load" message={error?.message ?? ''} onRetry={reload} />
          : <CompanyFacts company={value} />}
    </Drawer>
  );
}
