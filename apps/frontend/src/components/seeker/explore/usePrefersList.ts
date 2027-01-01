'use client';
// FILE: src/components/seeker/explore/usePrefersList.ts
// Slow connections and data savers start with the list: the map costs about 1 MB.
import { useEffect, useState } from 'react';

interface NetworkInformation { saveData?: boolean; effectiveType?: string }
const SLOW_CONNECTIONS = ['slow-2g', '2g', '3g'];

/** null until the browser has been asked. */
export function usePrefersList(): boolean | null {
  const [prefersList, setPrefersList] = useState<boolean | null>(null);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    setPrefersList(Boolean(connection?.saveData) || SLOW_CONNECTIONS.includes(connection?.effectiveType ?? ''));
  }, []);
  return prefersList;
}
