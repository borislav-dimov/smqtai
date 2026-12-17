import assert from 'node:assert/strict';
import test from 'node:test';
import { boundsOf, cluster } from './map.ts';

test('boundsOf frames every point, and gives a lone shop some room', () => {
  assert.deepEqual(boundsOf([{ lat: 42.7, lng: 23.3 }, { lat: 42.65, lng: 23.35 }, { lat: 42.68, lng: 23.25 }]), [23.25, 42.65, 23.35, 42.7]);
  const [west, south, east, north] = boundsOf([{ lat: 42.7, lng: 23.3 }]);
  assert.ok(Math.abs(east - west - 0.01) < 1e-9 && Math.abs(north - south - 0.01) < 1e-9);
  assert.ok(Math.abs((west + east) / 2 - 23.3) < 1e-9 && Math.abs((south + north) / 2 - 42.7) < 1e-9);
});

test('cluster groups pins that would overlap and splits them when zoomed in', () => {
  const pins = [{ lat: 42.7, lng: 23.3 }, { lat: 42.7005, lng: 23.3005 }, { lat: 42.65, lng: 23.4 }];
  // Zoom 10: about 1.4 screen points per 0.001°, so the first two overlap; the third is ~140 points away.
  assert.deepEqual(cluster(pins, 10, 40, 36).map((g) => g.length), [2, 1]);
  assert.deepEqual(cluster(pins, 17, 40, 36).map((g) => g.length), [1, 1, 1]);
  assert.deepEqual(cluster(pins, 3, 40, 36), [pins]);
});
