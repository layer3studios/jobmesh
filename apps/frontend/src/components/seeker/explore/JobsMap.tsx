'use client';
// FILE: src/components/seeker/explore/JobsMap.tsx
// Draws the places on the map. Everything the map offers is also in the list below it.
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../../context/theme/ThemeProvider';
import type { JobsMapHandle } from './create-jobs-map';
import type { MapPoint } from './map-points';

interface Props {
  points: MapPoint[];
  selectedId: string;
  isWorld: boolean;
  onSelect: (placeId: string) => void;
}

const STATUS_TEXT = { loading: 'Loading the map', failed: 'The map did not load here. The list below has every place.', ready: '' };

export default function JobsMap({ points, selectedId, isWorld, onSelect }: Props) {
  const { isDark } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<JobsMapHandle | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const viewRef = useRef({ points, selectedId, isWorld });
  viewRef.current = { points, selectedId, isWorld };
  const [status, setStatus] = useState<keyof typeof STATUS_TEXT>('loading');

  useEffect(() => {
    let isCancelled = false;
    setStatus('loading');
    import('./create-jobs-map')
      .then(({ createJobsMap }) => {
        if (isCancelled || !containerRef.current) return;
        handleRef.current = createJobsMap({
          container: containerRef.current, isDark,
          onSelect: (placeId) => onSelectRef.current(placeId),
          onReady: () => setStatus('ready'),
          onFailed: () => setStatus('failed'),
        });
        handleRef.current.show(viewRef.current.points, viewRef.current.selectedId, viewRef.current.isWorld);
      })
      .catch(() => { if (!isCancelled) setStatus('failed'); });
    return () => { isCancelled = true; handleRef.current?.remove(); handleRef.current = null; };
  }, [isDark]);

  useEffect(() => { handleRef.current?.show(points, selectedId, isWorld); }, [points, selectedId, isWorld]);

  return (
    <div className="ex-map" data-status={status}>
      <div ref={containerRef} className="ex-map__canvas" role="region" aria-label="Map of open jobs. The same places are in the list below." />
      {status !== 'ready' && <p className="ex-map__status" role="status">{STATUS_TEXT[status]}</p>}
    </div>
  );
}
