/**
 * Intervals.icu → domain normalization.
 *
 * Intervals.icu is a free training hub that receives activities from Garmin,
 * Coros, Polar, Suunto, Wahoo and others through their official partner APIs,
 * and exposes them through a documented API. For Runman that makes it one
 * connector covering most watches, without Runman holding anyone's watch-vendor
 * password.
 *
 * Two quirks are handled here rather than downstream:
 *
 * - Strava-sourced activities come back as empty stubs (Strava's terms forbid
 *   Intervals.icu from redistributing them). A stub has no distance or time, and
 *   storing it would put a zero into the training-load series. They are skipped
 *   and reported, not stored.
 * - `start_date` is the UTC instant and `start_date_local` has no offset. Using
 *   the local one would shift every weekly bucket by the athlete's timezone, so
 *   it is only accepted when it carries an explicit offset.
 */

import type { Activity, ActivityType } from './types.ts';

/** The subset of the Intervals.icu Activity schema this project uses. */
export interface IntervalsActivity {
  id: string | number;
  name?: string | null;
  type?: string | null;
  start_date?: string | null;
  start_date_local?: string | null;
  distance?: number | null;
  moving_time?: number | null;
  elapsed_time?: number | null;
  total_elevation_gain?: number | null;
  average_heartrate?: number | null;
  max_heartrate?: number | null;
  average_speed?: number | null;
  source?: string | null;
  race?: boolean | null;
  sub_type?: string | null;
}

const TYPE_MAP: Record<string, ActivityType> = {
  Run: 'Run',
  TrailRun: 'TrailRun',
  VirtualRun: 'VirtualRun',
  Ride: 'Ride',
  VirtualRide: 'Ride',
  GravelRide: 'Ride',
  MountainBikeRide: 'Ride',
  EBikeRide: 'Ride',
  Swim: 'Swim',
  OpenWaterSwim: 'Swim',
  Walk: 'Walk',
  Hike: 'Hike',
};

export type IntervalsSkipReason = 'strava_stub' | 'no_duration' | 'unparseable_date' | 'missing_id';

export interface IntervalsNormalizeResult {
  activities: Activity[];
  skipped: Array<{ id: string; reason: IntervalsSkipReason }>;
}

/** Prefix that keeps Intervals ids from colliding with Strava's numeric ids. */
export const INTERVALS_ID_PREFIX = 'icu:';

/** True when an ISO string names an instant rather than a wall-clock time. */
function hasZone(value: string): boolean {
  return /(?:Z|[+-]\d{2}:?\d{2})$/.test(value.trim());
}

function instant(raw: IntervalsActivity): string | null {
  for (const candidate of [raw.start_date, raw.start_date_local]) {
    if (!candidate || !hasZone(candidate)) continue;
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return null;
}

function heartRate(value: number | null | undefined): number | null {
  return typeof value === 'number' && value >= 30 && value <= 230 ? value : null;
}

/**
 * @param raw One element of `GET /api/v1/athlete/{id}/activities`.
 * @returns The domain activity, or the reason it cannot be one.
 */
export function normalizeIntervalsActivity(
  raw: IntervalsActivity,
): { ok: true; activity: Activity } | { ok: false; reason: IntervalsSkipReason } {
  if (raw.id === undefined || raw.id === null || String(raw.id).trim() === '') {
    return { ok: false, reason: 'missing_id' };
  }

  const movingTimeSeconds = Number(raw.moving_time ?? raw.elapsed_time ?? 0);
  if (raw.source === 'STRAVA' && !(movingTimeSeconds > 0)) return { ok: false, reason: 'strava_stub' };
  if (!(movingTimeSeconds > 0)) return { ok: false, reason: 'no_duration' };

  const startDate = instant(raw);
  if (!startDate) return { ok: false, reason: 'unparseable_date' };

  const distanceMeters = Math.max(0, Number(raw.distance ?? 0));

  return {
    ok: true,
    activity: {
      id: `${INTERVALS_ID_PREFIX}${raw.id}`,
      name: raw.name?.trim() || 'Untitled activity',
      type: TYPE_MAP[raw.type ?? ''] ?? 'Other',
      startDate,
      distanceMeters,
      movingTimeSeconds,
      elapsedTimeSeconds: Number(raw.elapsed_time ?? movingTimeSeconds),
      totalElevationGainMeters: Number(raw.total_elevation_gain ?? 0),
      averageHeartrate: heartRate(raw.average_heartrate),
      maxHeartrate: heartRate(raw.max_heartrate),
      averageSpeedMps: raw.average_speed ?? (distanceMeters / movingTimeSeconds),
      isRace: raw.race === true || raw.sub_type === 'RACE',
    },
  };
}

export function normalizeIntervalsActivities(raw: readonly IntervalsActivity[]): IntervalsNormalizeResult {
  const activities: Activity[] = [];
  const skipped: IntervalsNormalizeResult['skipped'] = [];
  for (const item of raw) {
    const result = normalizeIntervalsActivity(item);
    if (result.ok) activities.push(result.activity);
    else skipped.push({ id: String(item.id ?? ''), reason: result.reason });
  }
  return { activities, skipped };
}
