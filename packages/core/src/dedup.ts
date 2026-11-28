/**
 * Cross-source duplicate detection.
 *
 * Once an athlete connects more than one source, the same run arrives more than
 * once: a Garmin watch uploads to Garmin Connect, which forwards to both Strava
 * and Intervals.icu, and each hands Runman the run under its own id. Storing
 * both would double that day's training load, inflate weekly volume, and make a
 * consistent runner look like they are spiking into overreaching. The ids cannot
 * be reconciled, so duplicates are recognised by what they describe: the same
 * start instant and the same distance.
 *
 * Tolerances are deliberately tight. Two genuinely separate runs starting within
 * three minutes of each other at the same distance do not happen; a false match
 * would silently delete a real run, which is worse than an occasional double.
 */

import type { Activity } from './types.ts';

/** Sources disagree on start time by a few seconds, occasionally by a minute. */
export const DUPLICATE_START_TOLERANCE_SECONDS = 180;
/** GPS smoothing differs between platforms by a percent or two. */
export const DUPLICATE_DISTANCE_TOLERANCE = 0.05;
/** Short activities: a flat tolerance, since 5% of 400 m is noise. */
const DUPLICATE_DISTANCE_FLOOR_METERS = 150;
/** For activities without distance (treadmill without footpod, strength). */
const DUPLICATE_DURATION_TOLERANCE = 0.1;

type Comparable = Pick<Activity, 'id' | 'startDate' | 'distanceMeters' | 'movingTimeSeconds'>;

export function isSameActivity(a: Comparable, b: Comparable): boolean {
  if (a.id === b.id) return false;
  const gap = Math.abs(new Date(a.startDate).getTime() - new Date(b.startDate).getTime()) / 1000;
  if (!(gap <= DUPLICATE_START_TOLERANCE_SECONDS)) return false;

  if (a.distanceMeters > 0 && b.distanceMeters > 0) {
    const diff = Math.abs(a.distanceMeters - b.distanceMeters);
    const allowed = Math.max(DUPLICATE_DISTANCE_FLOOR_METERS, DUPLICATE_DISTANCE_TOLERANCE * Math.max(a.distanceMeters, b.distanceMeters));
    return diff <= allowed;
  }
  if (a.distanceMeters > 0 || b.distanceMeters > 0) return false;

  const longer = Math.max(a.movingTimeSeconds, b.movingTimeSeconds);
  return longer > 0 && Math.abs(a.movingTimeSeconds - b.movingTimeSeconds) <= DUPLICATE_DURATION_TOLERANCE * longer;
}

/**
 * For each incoming activity that duplicates one already stored, the stored id
 * it duplicates. First stored wins, so re-syncing never flips which copy is
 * canonical and an athlete's history does not shuffle between syncs.
 *
 * Incoming activities are also checked against each other, which matters for a
 * first import that contains the same run twice.
 *
 * @param existing Canonical activities already stored (not themselves duplicates).
 * @param incoming Activities about to be stored.
 */
export function findDuplicates(
  existing: readonly Comparable[],
  incoming: readonly Comparable[],
): Map<string, string> {
  const duplicates = new Map<string, string>();
  const canonical: Comparable[] = [...existing];
  const existingIds = new Set(existing.map((a) => a.id));

  // Oldest first, so matching is stable regardless of input order.
  const ordered = [...incoming].sort((x, y) => x.startDate.localeCompare(y.startDate));
  for (const activity of ordered) {
    // An incoming activity whose id is already stored is an update, not a duplicate.
    if (existingIds.has(activity.id)) continue;
    const match = canonical.find((candidate) => isSameActivity(candidate, activity));
    if (match) duplicates.set(activity.id, match.id);
    else canonical.push(activity);
  }
  return duplicates;
}
