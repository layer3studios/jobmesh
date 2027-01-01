'use client';
// FILE: src/components/seeker/explore/ExplorePage.tsx
// /explore: jobs by place, funded startups, YC startups and salaries. Public.
import { useState } from 'react';
import { COUNTRY_OPTIONS } from '../../../lib/countries';
import { Select } from '../../ui';
import { Chips } from '../DashboardFilterSheetParts';
import SeekerWorkspace from '../SeekerWorkspace';
import CompanyDrawer from './CompanyDrawer';
import JobsByPlace from './JobsByPlace';
import SalaryList from './SalaryList';
import { FundedStartups, YcStartups } from './StartupLists';
import { EXPLORE_VIEWS, useExploreParams } from './useExploreParams';

const ANY_COUNTRY = [{ value: '', label: 'Any country' }, ...COUNTRY_OPTIONS];

export default function ExplorePage() {
  const params = useExploreParams();
  const { view, country, change } = params;
  const [companyKey, setCompanyKey] = useState<string | null>(null);

  // A new view starts clean, but keeps the country: that is usually still the question.
  const openView = (next: string) => change({
    view: next === 'map' ? '' : next, city: '', page: '', role: '', hiring: '', board: '', entry: '',
  }, 'push');

  return (
    <SeekerWorkspace label="Explore" title="Where the work is" lede="Open jobs by country and city, startups with fresh funding, and what postings say they pay.">
      <div className="ws-sections">
        <div className="ct-filters">
          <div role="group" aria-label="What to explore"><Chips value={view} options={EXPLORE_VIEWS} onChange={openView} /></div>
          {view !== 'map' && (
            <div className="ct-filters__field">
              <Select aria-label="Country" value={country} options={ANY_COUNTRY} onChange={(event) => change({ country: event.target.value, page: '' })} />
            </div>
          )}
        </div>
        {view === 'map' && <JobsByPlace params={params} onOpenCompany={setCompanyKey} />}
        {view === 'funded' && <FundedStartups params={params} onOpenCompany={setCompanyKey} />}
        {view === 'yc' && <YcStartups params={params} onOpenCompany={setCompanyKey} />}
        {view === 'salaries' && <SalaryList params={params} />}
      </div>
      {companyKey && <CompanyDrawer companyKey={companyKey} onClose={() => setCompanyKey(null)} />}
    </SeekerWorkspace>
  );
}
