import assert from 'node:assert/strict';
import test from 'node:test';
import { frame, project, TILE, view } from './map.ts';

const sofia = { lat: 42.6977, lng: 23.3217 };

test('project puts lat/lng where web map tiles have them', () => {
  // Sofia's centre is on tile 13/4626/3019.
  const p = project(sofia, 13);
  assert.equal(Math.floor(p.x / TILE), 4626);
  assert.equal(Math.floor(p.y / TILE), 3019);
});

test('frame fits every point inside the padded view at the closest zoom', () => {
  const points = [sofia, { lat: 42.65, lng: 23.25 }, { lat: 42.74, lng: 23.38 }];
  const cam = frame(points, 340, 260, 24);
  const { at } = view(cam, 340, 260, cam.z);
  for (const p of points) {
    const { left, top } = at(p);
    assert.ok(left >= 24 - 1e-6 && left <= 340 - 24 + 1e-6 && top >= 24 - 1e-6 && top <= 260 - 24 + 1e-6);
  }
  assert.ok(frame(points, 680, 520, 24).z > cam.z);
  assert.equal(frame([sofia], 340, 260, 24).z, 16);
});

test('view covers the whole view with tiles and draws sharper tiles at half size', () => {
  const cam = { ...project(sofia, 0), z: 13 };
  const { tiles, at } = view(cam, 340, 260, 13);
  assert.deepEqual(at(sofia), { left: 170, top: 130 });
  for (const corner of [[0, 0], [339, 259]]) {
    assert.ok(tiles.some((t) => t.left <= corner[0] && corner[0] < t.left + t.size && t.top <= corner[1] && corner[1] < t.top + t.size));
  }
  const sharp = view(cam, 340, 260, 14);
  assert.equal(sharp.tiles[0].size, 128);
  assert.deepEqual(sharp.at(sofia), { left: 170, top: 130 });
  assert.ok(view(cam, 340, 260, 13, 256).tiles.length > tiles.length);
});
