'use client';
// FILE: src/components/seeker/opportunities/OpportunitiesPage.tsx
// /opportunities: internships, apprenticeships, research and fellowships. Public.
// The tab and the country live in the URL, so a view can be shared.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { COUNTRY_OPTIONS } from '../../../lib/countries';
import { Select } from '../../ui';
import { Chips } from '../DashboardFilterSheetParts';
import SeekerWorkspace from '../SeekerWorkspace';
import { PostingSection, ProgrammeSection } from './OpportunitySections';
import { OPPORTUNITY_GROUPS, findGroup } from './opportunity-groups';

export default function OpportunitiesPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const group = findGroup(searchParams.get('type'));
  const countryParam = searchParams.get('from') ?? '';
  const applyFrom = COUNTRY_OPTIONS.some((option) => option.value === countryParam) ? countryParam : '';

  const changeParam = (name: 'type' | 'from', value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value && value !== 'all') next.set(name, value); else next.delete(name);
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };

  return (
    <SeekerWorkspace
      label="Opportunities" title="Start somewhere good"
      lede="Internships, apprenticeships, research and fellowships around the world, with the deadline when the official page states one."
    >
      <div className="ws-sections">
        <div className="ct-filters">
          <div role="group" aria-label="Type of opportunity">
            <Chips value={group.value} options={OPPORTUNITY_GROUPS} onChange={(type) => changeParam('type', type)} />
          </div>
          <div className="ct-filters__field">
            <Select
              aria-label="Country you apply from" value={applyFrom} options={[{ value: '', label: 'I apply from: any country' }, ...COUNTRY_OPTIONS]}
              onChange={(event) => changeParam('from', event.target.value)}
            />
          </div>
          {applyFrom && <p className="ct-note">Pages that do not say who can apply are left out. Clear the country to see them too.</p>}
        </div>
        <ProgrammeSection group={group} applyFrom={applyFrom} />
        <PostingSection group={group} applyFrom={applyFrom} />
      </div>
    </SeekerWorkspace>
  );
}
