import type { Point } from './offers';

// OpenFreeMap's Liberty vector style (free, no key), the same in light and dark mode.
export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

/** [west, south, east, north] around the points, at least `min` degrees across so one shop isn't zoomed in to the door. */
export function boundsOf(points: Point[], min = 0.01): [number, number, number, number] {
  const lngs = points.map((p) => p.lng), lats = points.map((p) => p.lat);
  const grow = (lo: number, hi: number): [number, number] => (hi - lo >= min ? [lo, hi] : [(lo + hi) / 2 - min / 2, (lo + hi) / 2 + min / 2]);
  const [west, east] = grow(Math.min(...lngs), Math.max(...lngs));
  const [south, north] = grow(Math.min(...lats), Math.max(...lats));
  return [west, south, east, north];
}

/**
 * Points that would overlap on screen at `zoom` as groups, each drawn at its first point: a pin within `width` x
 * `height` screen points of a group's first pin joins it. Groups and their points keep the order of `points`.
 */
export function cluster<T extends Point>(points: T[], zoom: number, width: number, height: number): T[][] {
  // Web Mercator with MapLibre's 512-point tiles: screen points per degree of longitude.
  const scale = (512 * 2 ** zoom) / 360;
  const at = (p: Point) => ({ x: p.lng * scale, y: (Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) * 180 * scale) / Math.PI });
  const groups: { x: number; y: number; points: T[] }[] = [];
  for (const p of points) {
    const { x, y } = at(p);
    const g = groups.find((g) => Math.abs(g.x - x) < width && Math.abs(g.y - y) < height);
    if (g) g.points.push(p);
    else groups.push({ x, y, points: [p] });
  }
  return groups.map((g) => g.points);
}
