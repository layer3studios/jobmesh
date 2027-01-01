// FILE: src/components/seeker/explore/PlaceList.tsx
// Countries, cities or companies with their open jobs. Each opens the next step.
import { describeCounts } from './explore-text';

export interface PlaceItem { id: string; name: string; openJobs: number; entryLevelJobs: number }

interface Props {
  label: string;
  items: PlaceItem[];
  selectedId?: string;
  onSelect: (itemId: string) => void;
}

export default function PlaceList({ label, items, selectedId, onSelect }: Props) {
  return (
    <ul className="ex-places" aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          <button type="button" className="ex-places__button" aria-current={item.id === selectedId || undefined} onClick={() => onSelect(item.id)}>
            <span className="ex-places__name">{item.name}</span>
            <span className="ct-meta">{describeCounts(item)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
