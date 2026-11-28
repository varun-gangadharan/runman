import { strict as assert } from 'node:assert';
import { describe, test } from 'node:test';

import { findDuplicates, isSameActivity } from '../src/dedup.ts';

const strava = { id: '11223344', startDate: '2026-09-02T14:00:00.000Z', distanceMeters: 10700, movingTimeSeconds: 2915 };

describe('isSameActivity', () => {
  test('matches the same run reported by two platforms', () => {
    const intervals = { id: 'icu:i1', startDate: '2026-09-02T14:00:04.000Z', distanceMeters: 10688, movingTimeSeconds: 2913 };
    assert.equal(isSameActivity(strava, intervals), true);
  });

  test('does not match a run on the same day at a different time', () => {
    const later = { ...strava, id: 'icu:i2', startDate: '2026-09-02T18:00:00.000Z' };
    assert.equal(isSameActivity(strava, later), false);
  });

  test('does not match a different distance at the same time', () => {
    // A warm-up logged separately from a race that starts a minute later.
    const warmup = { ...strava, id: 'icu:i3', startDate: '2026-09-02T14:01:00.000Z', distanceMeters: 3000 };
    assert.equal(isSameActivity(strava, warmup), false);
  });

  test('matches distance-less activities on duration', () => {
    const a = { id: 'a', startDate: strava.startDate, distanceMeters: 0, movingTimeSeconds: 1800 };
    const b = { id: 'b', startDate: strava.startDate, distanceMeters: 0, movingTimeSeconds: 1790 };
    assert.equal(isSameActivity(a, b), true);
    assert.equal(isSameActivity(a, { ...b, distanceMeters: 5000 }), false);
  });

  test('never matches an activity with itself', () => {
    assert.equal(isSameActivity(strava, strava), false);
  });
});

describe('findDuplicates', () => {
  test('keeps the stored copy canonical and marks the newcomer', () => {
    const incoming = [{ id: 'icu:i1', startDate: '2026-09-02T14:00:30.000Z', distanceMeters: 10650, movingTimeSeconds: 2920 }];
    assert.deepEqual([...findDuplicates([strava], incoming)], [['icu:i1', '11223344']]);
  });

  test('treats an already-stored id as an update, not a duplicate', () => {
    assert.equal(findDuplicates([strava], [{ ...strava, distanceMeters: 10710 }]).size, 0);
  });

  test('catches duplicates inside a single incoming batch', () => {
    const a = { id: 'x', startDate: strava.startDate, distanceMeters: 5000, movingTimeSeconds: 1500 };
    const b = { ...a, id: 'y', startDate: '2026-09-02T14:00:10.000Z' };
    assert.deepEqual([...findDuplicates([], [b, a])], [['y', 'x']]);
  });
});
