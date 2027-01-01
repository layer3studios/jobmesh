// FILE: src/components/seeker/explore/create-jobs-map.ts
// The only file that touches MapLibre. Loaded on demand, so no other page pays for it.
// Map data and tiles: OpenFreeMap (OpenStreetMap), credited by the map itself.
import { Map as MapLibreMap, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { boundsOf, toPointFeatures, type MapPoint } from './map-points';

setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).toString());

const STYLE_URL = { dark: 'https://tiles.openfreemap.org/styles/dark', light: 'https://tiles.openfreemap.org/styles/positron' };
const SOURCE_ID = 'places';
const CIRCLE_LAYER_ID = 'place-circles';
const WORLD_VIEW = { center: [12, 24] as [number, number], zoom: 1 };
// Below 0, so a phone can show every country at once.
const SMALLEST_ZOOM = -1;
const LARGEST_FIT_ZOOM = { world: 1.4, country: 6 };

interface Options {
  container: HTMLElement;
  isDark: boolean;
  onSelect: (placeId: string) => void;
  onReady: () => void;
  onFailed: () => void;
}

export interface JobsMapHandle {
  show: (points: MapPoint[], selectedId: string, isWorld: boolean) => void;
  remove: () => void;
}

/** Map colours cannot be CSS variables, so the current theme's values are read once. */
const themeColor = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function createJobsMap({ container, isDark, onSelect, onReady, onFailed }: Options): JobsMapHandle {
  const hasReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map = new MapLibreMap({ container, style: isDark ? STYLE_URL.dark : STYLE_URL.light, ...WORLD_VIEW, minZoom: SMALLEST_ZOOM, attributionControl: { compact: false }, cooperativeGestures: true });
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  const popup = new Popup({ closeButton: false, closeOnClick: false, className: 'ex-popup' });
  let isLoaded = false;
  let waiting: (() => void) | null = null;

  const addLayers = () => {
    map.addSource(SOURCE_ID, { type: 'geojson', data: toPointFeatures([], '') });
    map.addLayer({
      id: CIRCLE_LAYER_ID, type: 'circle', source: SOURCE_ID,
      paint: {
        'circle-radius': ['get', 'radius'], 'circle-color': themeColor('--accent'),
        'circle-opacity': ['case', ['get', 'isSelected'], 0.95, 0.6],
        'circle-stroke-width': ['case', ['get', 'isSelected'], 2.5, 1], 'circle-stroke-color': themeColor('--ink'),
      },
    });
    map.addLayer({
      id: 'place-counts', type: 'symbol', source: SOURCE_ID,
      layout: { 'text-field': ['get', 'label'], 'text-size': 11, 'text-font': ['Noto Sans Bold'] },
      paint: { 'text-color': themeColor('--ink'), 'text-halo-color': themeColor('--paper'), 'text-halo-width': 1 },
    });
  };

  const showPopup = ({ features, lngLat }: MapLayerMouseEvent) => {
    const place = features?.[0]?.properties;
    if (!place) return;
    map.getCanvas().style.cursor = 'pointer';
    popup.setLngLat(lngLat).setText(`${place.name}: ${place.label} open`).addTo(map);
  };

  map.on('load', () => { isLoaded = true; addLayers(); waiting?.(); onReady(); });
  // A missing tile is no reason to give up; a style that never came is.
  map.on('error', () => { if (!isLoaded && !map.isStyleLoaded()) onFailed(); });
  map.on('mousemove', CIRCLE_LAYER_ID, showPopup);
  map.on('mouseleave', CIRCLE_LAYER_ID, () => { map.getCanvas().style.cursor = ''; popup.remove(); });
  map.on('click', CIRCLE_LAYER_ID, ({ features }) => { popup.remove(); const placeId = features?.[0]?.properties.id; if (placeId) onSelect(placeId); });

  return {
    show(points, selectedId, isWorld) {
      const draw = () => {
        map.getSource<GeoJSONSource>(SOURCE_ID)?.setData(toPointFeatures(points, selectedId));
        const bounds = boundsOf(points);
        const duration = hasReducedMotion ? 0 : 900;
        if (bounds) map.fitBounds(bounds, { padding: 40, maxZoom: isWorld ? LARGEST_FIT_ZOOM.world : LARGEST_FIT_ZOOM.country, duration });
        else map.easeTo({ ...WORLD_VIEW, duration });
      };
      if (isLoaded) draw(); else waiting = draw;
    },
    remove: () => map.remove(),
  };
}
