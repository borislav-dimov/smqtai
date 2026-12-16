import type { Point } from './offers';

// OpenFreeMap's vector map styles (free, no key): Liberty in light mode, Dark in dark mode.
export const MAP_STYLE = { light: 'https://tiles.openfreemap.org/styles/liberty', dark: 'https://tiles.openfreemap.org/styles/dark' } as const;

/** [west, south, east, north] around the points, at least `min` degrees across so one shop isn't zoomed in to the door. */
export function boundsOf(points: Point[], min = 0.01): [number, number, number, number] {
  const lngs = points.map((p) => p.lng), lats = points.map((p) => p.lat);
  const grow = (lo: number, hi: number): [number, number] => (hi - lo >= min ? [lo, hi] : [(lo + hi) / 2 - min / 2, (lo + hi) / 2 + min / 2]);
  const [west, east] = grow(Math.min(...lngs), Math.max(...lngs));
  const [south, north] = grow(Math.min(...lats), Math.max(...lats));
  return [west, south, east, north];
}
