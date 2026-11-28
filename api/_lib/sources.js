/**
 * One sync routine per data source.
 *
 * Each returns a summary or throws an error carrying a `code`. The sync
 * endpoint runs every source the athlete has connected and reports each
 * separately, so Strava's application being switched off no longer stops an
 * athlete's Intervals.icu runs from arriving — which is exactly the failure
 * that left a fully-trained runner reading "detraining" for three months.
 */

import { normalizeIntervalsActivities, normalizeStravaActivities } from '@runman/core';
import { decryptSecret } from './crypto.js';
import { fetchIntervalsActivities } from './intervals.js';
import { fetchActivities } from './strava.js';
import { getConnection, getTokens, latestActivityDate, saveActivities, updateConnection } from './supabase.js';

const STRAVA_PER_PAGE = 100;
/** Ceiling on pages per invocation, so one sync cannot run past the function timeout. */
const STRAVA_MAX_PAGES = 20;

/** @param {string} athleteId @param {{ full?: boolean }} options */
export async function syncStrava(athleteId, { full = false } = {}) {
  // Re-fetch the last stored day as well as everything after it: an activity
  // uploaded late would otherwise fall in the gap between syncs. Upserts make
  // the overlap harmless. The cursor is Strava's own newest activity, not the
  // athlete's overall newest, or a fresher Intervals.icu run would make Strava
  // skip everything older than it.
  const cursor = full ? null : await latestActivityDate(athleteId, 'strava');
  const after = cursor ? Math.floor(new Date(cursor).getTime() / 1000) - 86400 : undefined;

  let page = 1;
  let saved = 0;
  let duplicates = 0;
  while (page <= STRAVA_MAX_PAGES) {
    const raw = await fetchActivities(athleteId, { page, perPage: STRAVA_PER_PAGE, after });
    if (!Array.isArray(raw) || raw.length === 0) break;
    const result = await saveActivities(athleteId, normalizeStravaActivities(raw), { source: 'strava' });
    saved += result.saved;
    duplicates += result.duplicates;
    if (raw.length < STRAVA_PER_PAGE) break;
    page += 1;
  }
  return { saved, duplicates, reachedPageLimit: page > STRAVA_MAX_PAGES };
}

/** @param {string} athleteId @param {{ full?: boolean }} options */
export async function syncIntervals(athleteId, { full = false } = {}) {
  const connection = await getConnection(athleteId, 'intervals');
  if (!connection) {
    const error = new Error('Intervals.icu is not connected.');
    error.code = 'not_connected';
    throw error;
  }

  try {
    const apiKey = decryptSecret(connection.credentials);
    const raw = await fetchIntervalsActivities(apiKey, { since: full ? null : connection.last_activity_date });
    const { activities, skipped } = normalizeIntervalsActivities(raw);
    const result = await saveActivities(athleteId, activities, { source: 'intervals' });

    const newest = activities.reduce(
      (latest, a) => (!latest || a.startDate > latest ? a.startDate : latest),
      connection.last_activity_date ?? null,
    );
    await updateConnection(athleteId, 'intervals', {
      status: 'active',
      last_error: null,
      last_synced_at: new Date().toISOString(),
      last_activity_date: newest,
    });

    const stravaStubs = skipped.filter((s) => s.reason === 'strava_stub').length;
    return { ...result, skipped: skipped.length, stravaStubs };
  } catch (error) {
    await updateConnection(athleteId, 'intervals', {
      status: error.code === 'reauthorize_required' ? 'reauthorize_required' : 'error',
      last_error: error.message,
    }).catch(() => {});
    throw error;
  }
}

/** Which sources this athlete can sync from. */
export async function connectedSources(athleteId) {
  const [strava, intervals] = await Promise.all([getTokens(athleteId), getConnection(athleteId, 'intervals')]);
  return { strava: Boolean(strava), intervals: Boolean(intervals) };
}
