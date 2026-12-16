import assert from 'node:assert/strict';
import test from 'node:test';
import { boundsOf } from './map.ts';

test('boundsOf frames every point, and gives a lone shop some room', () => {
  assert.deepEqual(boundsOf([{ lat: 42.7, lng: 23.3 }, { lat: 42.65, lng: 23.35 }, { lat: 42.68, lng: 23.25 }]), [23.25, 42.65, 23.35, 42.7]);
  const [west, south, east, north] = boundsOf([{ lat: 42.7, lng: 23.3 }]);
  assert.ok(Math.abs(east - west - 0.01) < 1e-9 && Math.abs(north - south - 0.01) < 1e-9);
  assert.ok(Math.abs((west + east) / 2 - 23.3) < 1e-9 && Math.abs((south + north) / 2 - 42.7) < 1e-9);
});
