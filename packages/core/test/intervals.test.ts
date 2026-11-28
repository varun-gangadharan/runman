import { strict as assert } from 'node:assert';
import { describe, test } from 'node:test';

import { normalizeIntervalsActivities, normalizeIntervalsActivity } from '../src/intervals.ts';

const garminRun = {
  id: 'i98765',
  name: 'Montgomery County Running',
  type: 'Run',
  start_date: '2026-11-27T22:22:59Z',
  start_date_local: '2026-11-27T17:22:59',
  distance: 8508.99,
  moving_time: 2578,
  elapsed_time: 2584,
  total_elevation_gain: 126,
  average_heartrate: 146,
  max_heartrate: 181,
  average_speed: 3.3,
  source: 'GARMIN_CONNECT',
};

describe('normalizeIntervalsActivity', () => {
  test('maps a Garmin-sourced run onto the domain shape with a namespaced id', () => {
    const result = normalizeIntervalsActivity(garminRun);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.activity.id, 'icu:i98765');
    assert.equal(result.activity.type, 'Run');
    assert.equal(result.activity.startDate, '2026-11-27T22:22:59.000Z');
    assert.equal(result.activity.distanceMeters, 8508.99);
    assert.equal(result.activity.averageHeartrate, 146);
    assert.equal(result.activity.isRace, false);
  });

  test('never uses an offset-less local time as the instant', () => {
    // Treating 17:22 local as UTC would move this run five hours and, near
    // midnight, into a different day and week.
    const result = normalizeIntervalsActivity({ ...garminRun, start_date: null });
    assert.deepEqual(result, { ok: false, reason: 'unparseable_date' });
  });

  test('skips Strava stubs instead of storing a zero-load activity', () => {
    const result = normalizeIntervalsActivity({ id: 'i1', source: 'STRAVA', start_date: '2026-11-01T10:00:00Z' });
    assert.deepEqual(result, { ok: false, reason: 'strava_stub' });
  });

  test('flags races from either the race flag or the RACE sub-type', () => {
    for (const flag of [{ race: true }, { sub_type: 'RACE' }]) {
      const result = normalizeIntervalsActivity({ ...garminRun, ...flag });
      assert.equal(result.ok && result.activity.isRace, true, JSON.stringify(flag));
    }
  });

  test('drops implausible heart rates rather than letting them skew load', () => {
    const result = normalizeIntervalsActivity({ ...garminRun, average_heartrate: 0, max_heartrate: 255 });
    assert.equal(result.ok && result.activity.averageHeartrate, null);
    assert.equal(result.ok && result.activity.maxHeartrate, null);
  });

  test('reports what it skipped alongside what it kept', () => {
    const report = normalizeIntervalsActivities([garminRun, { id: 'i2', source: 'STRAVA' }]);
    assert.equal(report.activities.length, 1);
    assert.deepEqual(report.skipped, [{ id: 'i2', reason: 'strava_stub' }]);
  });
});
