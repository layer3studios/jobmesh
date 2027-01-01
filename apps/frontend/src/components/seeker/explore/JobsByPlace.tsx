'use client';
// FILE: src/components/seeker/explore/JobsByPlace.tsx
// World → country → city → companies, on the map and in a list.
import { useMemo } from 'react';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { fetchCityMap, fetchCountryMap, fetchWorldMap } from '../../../api/explore-api';
import { useLoad } from '../../../hooks/shared/useLoad';
import { countryName } from '../../../lib/countries';
import { EmptyState } from '../../ui';
import ListSkeleton from '../common/ListSkeleton';
import LoadError from '../common/LoadError';
import { Chips } from '../DashboardFilterSheetParts';
import { EdSection } from '../today/shared';
import JobsMap from './JobsMap';
import PlaceList, { type PlaceItem } from './PlaceList';
import { countOf, jobsLink } from './explore-text';
import type { MapPoint } from './map-points';
import type { ExploreParams } from './useExploreParams';
import { usePrefersList } from './usePrefersList';

const SHOW_OPTIONS = [{ value: 'map', label: 'Map' }, { value: 'list', label: 'List only' }];

type Place = PlaceItem & MapPoint;

async function loadPlaces(country: string, signal: AbortSignal): Promise<{ places: Place[]; jobsWithoutCity: number }> {
  if (!country) return { places: (await fetchWorldMap(signal)).countries.map((entry) => ({ ...entry, id: entry.countryCode })), jobsWithoutCity: 0 };
  const { cities, jobsWithoutCity } = await fetchCountryMap(country, signal);
  return { places: cities.map((entry) => ({ ...entry, id: entry.city, name: entry.city })), jobsWithoutCity };
}

function CityCompanies({ country, city, onOpenCompany }: { country: string; city: string; onOpenCompany: (companyKey: string) => void }) {
  const { value, error, isLoading, reload } = useLoad(`${country}/${city}`, (signal) => fetchCityMap(country, city, signal));
  return (
    <EdSection id="companies" number="02" kicker={city} title={value ? `${countOf(value.companyCount, 'company', 'companies')} hiring here` : 'Companies hiring here'} link={{ label: 'See the jobs', to: jobsLink({ country, city }) }}>
      {isLoading ? <ListSkeleton rowHeight={48} label="Loading companies" />
        : error || !value ? <LoadError title="The companies did not load" message={error?.message ?? ''} onRetry={reload} />
          : value.companies.length === 0 ? <p className="ed__empty">No open jobs in this city right now.</p>
            : <PlaceList label={`Companies hiring in ${city}`} onSelect={onOpenCompany} items={value.companies.map((company) => ({ ...company, id: company.companyKey, name: company.companyName }))} />}
    </EdSection>
  );
}

export default function JobsByPlace({ params, onOpenCompany }: { params: ExploreParams; onOpenCompany: (companyKey: string) => void }) {
  const { country, read, change } = params;
  const city = country ? read('city') : '';
  const prefersList = usePrefersList();
  const show = read('show') || (prefersList === null ? '' : prefersList ? 'list' : 'map');
  const { value, error, isLoading, reload } = useLoad(country || 'world', (signal) => loadPlaces(country, signal));
  const places = useMemo(() => value?.places ?? [], [value]);
  const openPlace = (placeId: string) => change(country ? { city: placeId } : { country: placeId, city: '' }, 'push');

  return (
    <>
      <div className="ct-filters">
        <nav aria-label="Place" className="ex-crumbs">
          {country ? <button type="button" className="ct-button-link" onClick={() => change({ country: '', city: '' }, 'push')}>World</button> : <b>World</b>}
          {country && <span aria-hidden>/</span>}
          {country && (city ? <button type="button" className="ct-button-link" onClick={() => change({ city: '' }, 'push')}>{countryName(country)}</button> : <b>{countryName(country)}</b>)}
          {city && <><span aria-hidden>/</span><b>{city}</b></>}
        </nav>
        <div role="group" aria-label="Map or list"><Chips value={show} options={SHOW_OPTIONS} onChange={(next) => change({ show: next })} /></div>
        {!read('show') && prefersList && <p className="ct-note">Your connection is slow or saving data, so the list comes first. The map is one tap away.</p>}
      </div>

      <EdSection id="places" number="01" kicker={country ? countryName(country) : 'World'} title={country ? 'Cities with open jobs' : 'Countries with open jobs'} link={country ? { label: 'See the jobs', to: jobsLink({ country }) } : undefined}>
        {show === 'map' && !error && <JobsMap points={places} selectedId={city} isWorld={!country} onSelect={openPlace} />}
        {isLoading ? <ListSkeleton rowHeight={48} label="Loading places" />
          : error || !value ? <LoadError title="The places did not load" message={error?.message ?? ''} onRetry={reload} />
            : places.length === 0 ? <div style={{ paddingTop: 18 }}><EmptyState icon={<MapPin size={28} />} title="No city to show" body="No open job here names a city we know." /></div>
              : <PlaceList label={country ? 'Cities' : 'Countries'} items={places} selectedId={city} onSelect={openPlace} />}
        {value && value.jobsWithoutCity > 0 && (
          <p className="ct-note" style={{ marginTop: 14 }}>{countOf(value.jobsWithoutCity, 'more job')} {value.jobsWithoutCity === 1 ? 'names' : 'name'} the country but no city. <Link href={jobsLink({ country })}>See all jobs here</Link></p>
        )}
        <p className="ct-note" style={{ marginTop: 14 }}>City data © <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>, CC BY 4.0. A job open in two cities counts once in each.</p>
      </EdSection>
      {city && <CityCompanies country={country} city={city} onOpenCompany={onOpenCompany} />}
    </>
  );
}
