// FILE: src/components/seeker/JobDetailPanel/Overview.tsx
// The job's facts as a key / value table. Each answer that was read from the
// posting carries the posting's own words under it, as proof. A missing fact
// says "Not stated" rather than vanishing — the seeker should know we looked.
import { Banknote, MapPin, Laptop, Layers, CalendarDays, CalendarClock, Globe2, Link2, Briefcase, GraduationCap, Sprout, Stamp } from 'lucide-react';
import type { ReactNode } from 'react';
import type { IJob } from '../../../types';
import { getAutoTags, relTime } from './job-detail-helpers';
import {
  NOT_STATED, closingFact, entryLevelFact, payFact, typeFact, visaFact, whoCanApplyFact, workModeFact, type StatedFact,
} from './job-fact-text';

interface Row { key: string; icon: ReactNode; label: string; fact: StatedFact; isAlwaysShown?: boolean }

const plain = (text: string | null | undefined): StatedFact => ({ text: text || null, quote: null });

function buildRows(job: IJob): Row[] {
  const auto = getAutoTags(job);
  const rows: Row[] = [
    { key: 'loc', icon: <MapPin size={11} />, label: 'Location', fact: plain(job.Location) },
    { key: 'mode', icon: <Laptop size={11} />, label: 'Work mode', fact: workModeFact(job), isAlwaysShown: true },
    { key: 'apply', icon: <Globe2 size={11} />, label: 'Can apply', fact: whoCanApplyFact(job), isAlwaysShown: true },
    { key: 'visa', icon: <Stamp size={11} />, label: 'Visa', fact: visaFact(job), isAlwaysShown: true },
    { key: 'entry', icon: <Sprout size={11} />, label: 'Level', fact: entryLevelFact(job), isAlwaysShown: true },
    { key: 'exp', icon: <Layers size={11} />, label: 'Experience', fact: plain(auto.experienceBand), isAlwaysShown: true },
    { key: 'pay', icon: <Banknote size={11} />, label: 'Pay', fact: payFact(job), isAlwaysShown: true },
    { key: 'role', icon: <Briefcase size={11} />, label: 'Role', fact: plain(auto.roleCategory ?? job.Department) },
    { key: 'type', icon: <GraduationCap size={11} />, label: 'Type', fact: typeFact(job) },
    { key: 'closes', icon: <CalendarClock size={11} />, label: 'Closes', fact: closingFact(job) },
    { key: 'posted', icon: <CalendarDays size={11} />, label: 'Posted', fact: plain(relTime(job.PostedDate || job.createdAt || job.scrapedAt || null)) },
    { key: 'src', icon: <Link2 size={11} />, label: 'Source', fact: plain(job.ATSPlatform || job.sourceSite) },
  ];
  return rows.filter((row) => row.fact.text !== null || row.isAlwaysShown);
}

export default function Overview({ job }: { job: IJob }) {
  return (
    <dl className="jb-kv" aria-label="Overview">
      {buildRows(job).map(({ key, icon, label, fact }) => (
        <div key={key} className="jb-kv__row">
          <dt className="jb-kv__k">{icon}{label}</dt>
          <dd className={`jb-kv__v${fact.text ? '' : ' jb-kv__v--muted'}`} style={{ margin: 0 }}>
            {fact.text ?? NOT_STATED}
            {fact.quote && <q className="jb-kv__quote" title={`From the posting: “${fact.quote}”`}>{fact.quote}</q>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
