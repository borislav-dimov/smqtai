import type { Point } from './offers';

// Web Mercator, the projection of web map tiles: 256 pixels a tile, 2^z tiles across at zoom z.
export const TILE = 256;
export const MIN_ZOOM = 6;
export const MAX_ZOOM = 18;

/** Where the map looks: x, y on the whole world map at zoom 0 (0-256), and a zoom that may be fractional. */
export type Camera = { x: number; y: number; z: number };

/** Position of a point in pixels on the whole world map at zoom `z`. */
export function project(p: Point, z: number) {
  const size = TILE * 2 ** z;
  const sin = Math.sin((p.lat * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}

/** The closest whole zoom (up to 16) that fits every point into a `width` x `height` view with `pad` pixels to spare. */
export function frame(points: Point[], width: number, height: number, pad: number): Camera {
  for (let z = 16; z >= MIN_ZOOM; z--) {
    const px = points.map((p) => project(p, z));
    const xs = px.map((p) => p.x), ys = px.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    if (maxX - minX <= width - 2 * pad && maxY - minY <= height - 2 * pad) return { x: (minX + maxX) / 2 / 2 ** z, y: (minY + maxY) / 2 / 2 ** z, z };
  }
  const c = project(points[0] ?? { lat: 42.7, lng: 25.3 }, 0);
  return { ...c, z: MIN_ZOOM };
}

/**
 * The tiles of zoom `tz` that cover a `width` x `height` view of the camera, plus `margin` pixels around it for
 * dragging, and where a point lands in the view.
 */
export function view(cam: Camera, width: number, height: number, tz: number, margin = 0) {
  const s = 2 ** (cam.z - tz);
  const n = 2 ** tz;
  const cx = cam.x * n, cy = cam.y * n;
  const left = (x: number) => (x - cx) * s + width / 2;
  const top = (y: number) => (y - cy) * s + height / 2;
  const tiles: { key: string; x: number; y: number; z: number; left: number; top: number; size: number }[] = [];
  const reachX = (width / 2 + margin) / s, reachY = (height / 2 + margin) / s;
  for (let x = Math.floor((cx - reachX) / TILE); x <= Math.floor((cx + reachX) / TILE); x++) {
    for (let y = Math.max(0, Math.floor((cy - reachY) / TILE)); y <= Math.min(n - 1, Math.floor((cy + reachY) / TILE)); y++) {
      tiles.push({ key: `${tz}/${x}/${y}`, x: ((x % n) + n) % n, y, z: tz, left: left(x * TILE), top: top(y * TILE), size: TILE * s });
    }
  }
  const at = (p: Point) => {
    const q = project(p, tz);
    return { left: left(q.x), top: top(q.y) };
  };
  return { tiles, at };
}
