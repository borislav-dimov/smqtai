import assert from 'node:assert/strict';
import test from 'node:test';
import { frame, project, TILE, tiles } from './map.ts';

test('project puts lat/lng where OpenStreetMap tiles have them', () => {
  // Sofia's centre is on tile 13/4626/3019.
  const p = project({ lat: 42.6977, lng: 23.3217 }, 13);
  assert.equal(Math.floor(p.x / TILE), 4626);
  assert.equal(Math.floor(p.y / TILE), 3019);
});

test('frame fits every point inside the padded view at the closest zoom', () => {
  const points = [{ lat: 42.6977, lng: 23.3217 }, { lat: 42.65, lng: 23.25 }, { lat: 42.74, lng: 23.38 }];
  const view = frame(points, 340, 260, 24);
  for (const p of points) {
    const px = project(p, view.z);
    assert.ok(px.x - view.left >= 24 - 1e-6 && px.x - view.left <= 340 - 24 + 1e-6);
    assert.ok(px.y - view.top >= 24 - 1e-6 && px.y - view.top <= 260 - 24 + 1e-6);
  }
  // One zoom closer would no longer fit.
  assert.notDeepEqual(frame(points, 340, 260, 24).z, frame(points, 680, 520, 24).z);
  assert.equal(frame([points[0]], 340, 260, 24).z, 16);
});

test('tiles cover the whole view and nothing more', () => {
  const view = { z: 13, left: 4626 * TILE + 100, top: 3010 * TILE + 200 };
  const t = tiles(view, 340, 260);
  assert.deepEqual(t.map((x) => [x.x, x.y]), [[4626, 3010], [4626, 3011], [4627, 3010], [4627, 3011]]);
  assert.deepEqual([t[0].left, t[0].top], [-100, -200]);
});
