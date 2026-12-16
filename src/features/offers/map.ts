import type { Point } from './offers';

// Web Mercator, the projection of OpenStreetMap's 256-pixel map tiles.
export const TILE = 256;
const MAX_ZOOM = 16;

/** Position of a point in pixels on the whole world map at zoom `z`. */
export function project(p: Point, z: number) {
  const size = TILE * 2 ** z;
  const sin = Math.sin((p.lat * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}

/**
 * The closest zoom that fits every point into a `width` x `height` view with `pad` pixels to spare on each side,
 * and the world pixel at the view's top left corner.
 */
export function frame(points: Point[], width: number, height: number, pad: number) {
  for (let z = MAX_ZOOM; z >= 2; z--) {
    const px = points.map((p) => project(p, z));
    const xs = px.map((p) => p.x), ys = px.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    if (maxX - minX <= width - 2 * pad && maxY - minY <= height - 2 * pad) {
      return { z, left: (minX + maxX) / 2 - width / 2, top: (minY + maxY) / 2 - height / 2 };
    }
  }
  const c = project(points[0] ?? { lat: 0, lng: 0 }, 2);
  return { z: 2, left: c.x - width / 2, top: c.y - height / 2 };
}

/** The tiles that cover the view. */
export function tiles(view: { z: number; left: number; top: number }, width: number, height: number) {
  const out: { x: number; y: number; left: number; top: number }[] = [];
  for (let x = Math.floor(view.left / TILE); x * TILE < view.left + width; x++) {
    for (let y = Math.floor(view.top / TILE); y * TILE < view.top + height; y++) out.push({ x, y, left: x * TILE - view.left, top: y * TILE - view.top });
  }
  return out;
}
