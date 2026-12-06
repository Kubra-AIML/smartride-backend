const test = require('node:test');
const assert = require('node:assert/strict');
const {
  haversineDistanceKm,
  estimateEtaMinutes,
  getGpsFreshness
} = require('../src/utils/haversine');

test('haversineDistanceKm returns 0 for identical coordinates', () => {
  const distance = haversineDistanceKm(12.9716, 77.5946, 12.9716, 77.5946);
  assert.equal(distance, 0);
});

test('haversineDistanceKm computes realistic distance between Bus Stand and Court Stop', () => {
  const distance = haversineDistanceKm(12.9716, 77.5946, 12.9852, 77.6054);
  assert.ok(distance > 1.5 && distance < 2.5, `Expected ~1.9 km, got ${distance}`);
});

test('estimateEtaMinutes calculates approximate ETA from distance and speed', () => {
  assert.equal(estimateEtaMinutes(5, 25), 12);
  assert.equal(estimateEtaMinutes(2.5, 30), 5);
});

test('getGpsFreshness flags stale coordinates and missing timestamps', () => {
  const now = new Date('2026-12-06T10:00:00.000Z');

  const fresh = getGpsFreshness('2026-12-06T09:59:30.000Z', 60, now);
  assert.equal(fresh.isStale, false);
  assert.equal(fresh.secondsSinceUpdate, 30);
  assert.equal(fresh.warning, null);

  const stale = getGpsFreshness('2026-12-06T09:57:00.000Z', 60, now);
  assert.equal(stale.isStale, true);
  assert.equal(stale.secondsSinceUpdate, 180);
  assert.match(stale.warning, /stale/i);

  const missing = getGpsFreshness(null, 60, now);
  assert.equal(missing.isStale, true);
  assert.match(missing.warning, /no gps/i);
});
