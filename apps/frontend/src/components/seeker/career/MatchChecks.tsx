// FILE: src/components/seeker/career/MatchChecks.tsx
// Country, visa, experience and degree. The server sorts them worst first.
import type { MatchCheck } from '../../../types/career';
import { Badge } from '../../ui';
import { checkName, checkStatus } from './match-text';

export default function MatchChecks({ checks }: { checks: MatchCheck[] }) {
  return (
    <ul className="ct-list ct-checks">
      {checks.map((check) => {
        const status = checkStatus(check);
        return (
          <li key={`${check.type}-${check.message}`} className="ct-checks__row">
            <span className="ct-checks__name">{checkName(check)}</span>
            <span className="ct-checks__text">
              {check.message}
              {check.quote && <q className="jb-kv__quote" title={`From the posting: “${check.quote}”`}>{check.quote}</q>}
            </span>
            <Badge variant={status.variant} size="sm">{status.label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}
