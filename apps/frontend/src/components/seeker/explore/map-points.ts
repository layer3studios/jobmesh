// FILE: src/components/seeker/explore/map-points.ts
// Places with jobs as map data: one circle each, its area showing the open jobs.

export interface MapPoint { id: string; name: string; latitude: number; longitude: number; openJobs: number }

const SMALLEST_RADIUS = 7;
const LARGEST_RADIUS = 30;

export function circleRadius(openJobs: number, mostJobs: number): number {
  if (mostJobs <= 0) return SMALLEST_RADIUS;
  return SMALLEST_RADIUS + (LARGEST_RADIUS - SMALLEST_RADIUS) * Math.sqrt(openJobs / mostJobs);
}

export function toPointFeatures(points: MapPoint[], selectedId: string) {
  const mostJobs = Math.max(0, ...points.map((point) => point.openJobs));
  return {
    type: 'FeatureCollection' as const,
    features: points.map(({ id, name, latitude, longitude, openJobs }) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [longitude, latitude] },
      properties: { id, name, openJobs, label: openJobs.toLocaleString('en-US'), radius: circleRadius(openJobs, mostJobs), isSelected: id === selectedId },
    })),
  };
}

/** [[west, south], [east, north]] around every point, or null without points. */
export function boundsOf(points: MapPoint[]): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  const longitudes = points.map((point) => point.longitude);
  const latitudes = points.map((point) => point.latitude);
  return [[Math.min(...longitudes), Math.min(...latitudes)], [Math.max(...longitudes), Math.max(...latitudes)]];
}
