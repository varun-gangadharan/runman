/**
 * Supabase access, service-role only.
 *
 * Every table has RLS enabled with no permissive policy for the `anon` or
 * `authenticated` roles, so the database rejects direct reads from a browser
 * outright. All access runs through these serverless functions, which check the
 * session cookie first and scope every query to that athlete. The service-role
 * key never leaves the server.
 */

import { createClient } from '@supabase/supabase-js';
import { findDuplicates } from '@runman/core';
import { config } from './env.js';

let cached = null;

export function supabase() {
  if (!cached) {
    cached = createClient(config.supabaseUrl(), config.supabaseServiceKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}

/**
 * Strava tokens for an athlete. Read only on the server, never serialized to a
 * response body.
 * @param {string} athleteId
 */
export async function getTokens(athleteId) {
  const { data, error } = await supabase()
    .from('strava_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('athlete_id', athleteId)
    .maybeSingle();
  if (error) throw new Error(`Failed to read tokens: ${error.message}`);
  return data;
}

/**
 * @param {string} athleteId
 * @param {{ access_token: string, refresh_token: string, expires_at: number }} tokens
 */
export async function saveTokens(athleteId, tokens) {
  const { error } = await supabase().from('strava_tokens').upsert({
    athlete_id: athleteId,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: new Date(tokens.expires_at * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Failed to save tokens: ${error.message}`);
}

/**
 * Copy profile fields from a Strava athlete payload onto a Runman athlete.
 * @param {string} athleteId Runman athlete id (not necessarily the Strava id).
 * @param {object} athlete Strava athlete payload.
 */
export async function saveStravaProfile(athleteId, athlete) {
  const { error } = await supabase().from('athletes').update({
    strava_athlete_id: String(athlete.id),
    username: athlete.username ?? null,
    firstname: athlete.firstname ?? null,
    lastname: athlete.lastname ?? null,
    sex: athlete.sex === 'F' ? 'female' : athlete.sex === 'M' ? 'male' : 'unspecified',
    profile_image_url: athlete.profile ?? null,
    weight_kg: athlete.weight ?? null,
  }).eq('id', athleteId);
  if (error) throw new Error(`Failed to save athlete: ${error.message}`);
}

/**
 * Create an athlete record.
 * @param {{ id: string, email?: string | null, authUserId?: string | null, stravaAthleteId?: string | null }} fields
 */
export async function createAthlete(fields) {
  const { error } = await supabase().from('athletes').insert({
    id: fields.id,
    email: fields.email ?? null,
    auth_user_id: fields.authUserId ?? null,
    strava_athlete_id: fields.stravaAthleteId ?? null,
  });
  if (error) throw new Error(`Failed to create athlete: ${error.message}`);
}

/** @param {'strava_athlete_id' | 'auth_user_id'} column @param {string} value */
export async function findAthleteIdBy(column, value) {
  const { data, error } = await supabase().from('athletes').select('id').eq(column, value).maybeSingle();
  if (error) throw new Error(`Failed to look up athlete: ${error.message}`);
  return data?.id ?? null;
}

/** Attach a Supabase Auth identity to an existing athlete. */
export async function linkAuthUser(athleteId, authUserId, email) {
  const { error } = await supabase()
    .from('athletes')
    .update({ auth_user_id: authUserId, email })
    .eq('id', athleteId);
  if (error) throw new Error(`Failed to link email: ${error.message}`);
}

/** @param {string} athleteId */
export async function getAthlete(athleteId) {
  const { data, error } = await supabase()
    .from('athletes')
    .select('id, username, firstname, lastname, sex, profile_image_url, max_heart_rate, resting_heart_rate, birth_year, email, strava_athlete_id')
    .eq('id', athleteId)
    .maybeSingle();
  if (error) throw new Error(`Failed to read athlete: ${error.message}`);
  return data;
}

/**
 * Activities for an athlete, newest first.
 * @param {string} athleteId
 * @param {{ since?: Date, limit?: number }} options
 */
export async function getActivities(athleteId, options = {}) {
  let query = supabase()
    .from('activities')
    .select(
      'id, name, type, start_date, distance_m, moving_time_s, elapsed_time_s, elevation_gain_m, average_heartrate, max_heartrate, average_speed_mps, is_race',
    )
    .eq('athlete_id', athleteId)
    // The same run reported by two sources is stored twice and counted once.
    .is('duplicate_of', null)
    .order('start_date', { ascending: false })
    .limit(options.limit ?? 1000);

  if (options.since) query = query.gte('start_date', options.since.toISOString());

  const { data, error } = await query;
  if (error) throw new Error(`Failed to read activities: ${error.message}`);
  return data ?? [];
}

const DAY_MS = 86_400_000;
/** PostgREST caps a response at 1000 rows by default, so reads page. */
const PAGE = 1000;

/**
 * Canonical (non-duplicate) activities in a date window, for duplicate matching.
 * @param {string} athleteId @param {string} from ISO @param {string} to ISO
 */
async function canonicalActivitiesBetween(athleteId, from, to) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase()
      .from('activities')
      .select('id, start_date, distance_m, moving_time_s')
      .eq('athlete_id', athleteId)
      .is('duplicate_of', null)
      .gte('start_date', from)
      .lte('start_date', to)
      .order('start_date', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`Failed to read activities for matching: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows.map((row) => ({
    id: row.id,
    startDate: new Date(row.start_date).toISOString(),
    distanceMeters: Number(row.distance_m),
    movingTimeSeconds: Number(row.moving_time_s),
  }));
}

/**
 * Upsert a batch of activities. Idempotent on activity id, so a re-sync
 * overlapping previously stored data is safe.
 *
 * Each incoming activity is also matched against what is already stored from
 * any source; a match is saved with `duplicate_of` pointing at the stored copy,
 * so connecting a second source never double-counts a run.
 *
 * @param {string} athleteId
 * @param {object[]} activities Already-normalized `Activity` objects.
 * @param {{ source?: 'strava' | 'intervals' | 'import' }} options
 * @returns {Promise<{ saved: number, duplicates: number }>}
 */
export async function saveActivities(athleteId, activities, { source = 'strava' } = {}) {
  if (activities.length === 0) return { saved: 0, duplicates: 0 };

  const times = activities.map((a) => new Date(a.startDate).getTime());
  const existing = await canonicalActivitiesBetween(
    athleteId,
    new Date(Math.min(...times) - DAY_MS).toISOString(),
    new Date(Math.max(...times) + DAY_MS).toISOString(),
  );
  const duplicates = findDuplicates(existing, activities);

  const rows = activities.map((a) => ({
    id: a.id,
    athlete_id: athleteId,
    name: a.name,
    type: a.type,
    start_date: a.startDate,
    distance_m: a.distanceMeters,
    moving_time_s: a.movingTimeSeconds,
    elapsed_time_s: a.elapsedTimeSeconds,
    elevation_gain_m: a.totalElevationGainMeters,
    average_heartrate: a.averageHeartrate,
    max_heartrate: a.maxHeartrate,
    average_speed_mps: a.averageSpeedMps,
    is_race: a.isRace ?? false,
    source,
    duplicate_of: duplicates.get(a.id) ?? null,
    synced_at: new Date().toISOString(),
  }));

  // Canonical rows first: a duplicate's foreign key needs its target to exist,
  // including when both arrived in this same batch.
  const canonicalRows = rows.filter((row) => row.duplicate_of === null);
  const duplicateRows = rows.filter((row) => row.duplicate_of !== null);
  for (const batch of [canonicalRows, duplicateRows]) {
    if (batch.length === 0) continue;
    const { error } = await supabase().from('activities').upsert(batch, { onConflict: 'id' });
    if (error) throw new Error(`Failed to save activities: ${error.message}`);
  }
  return { saved: canonicalRows.length, duplicates: duplicateRows.length };
}

/** Canonical activity count, which is what every page computes from. */
export async function countActivities(athleteId) {
  const { count, error } = await supabase()
    .from('activities')
    .select('*', { count: 'exact', head: true })
    .eq('athlete_id', athleteId)
    .is('duplicate_of', null);
  if (error) throw new Error(`Failed to count activities: ${error.message}`);
  return count ?? 0;
}

/** Newest stored start date from one source: that source's own sync cursor. */
export async function latestActivityDate(athleteId, source) {
  const { data, error } = await supabase()
    .from('activities')
    .select('start_date')
    .eq('athlete_id', athleteId)
    .eq('source', source)
    .order('start_date', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Failed to read sync cursor: ${error.message}`);
  return data?.start_date ?? null;
}

// ------------------------------------------------------------ connections --

/** Connections for an athlete, without credentials. */
export async function listConnections(athleteId) {
  const { data, error } = await supabase()
    .from('connections')
    .select('provider, external_id, external_name, status, last_error, last_synced_at, last_activity_date, created_at')
    .eq('athlete_id', athleteId);
  if (error) throw new Error(`Failed to read connections: ${error.message}`);
  return data ?? [];
}

/** One connection including its sealed credentials. Server-side use only. */
export async function getConnection(athleteId, provider) {
  const { data, error } = await supabase()
    .from('connections')
    .select('provider, external_id, credentials, status, last_activity_date')
    .eq('athlete_id', athleteId)
    .eq('provider', provider)
    .maybeSingle();
  if (error) throw new Error(`Failed to read connection: ${error.message}`);
  return data;
}

export async function upsertConnection(athleteId, provider, fields) {
  const { error } = await supabase()
    .from('connections')
    .upsert({ athlete_id: athleteId, provider, ...fields }, { onConflict: 'athlete_id,provider' });
  if (error) throw new Error(`Failed to save connection: ${error.message}`);
}

export async function updateConnection(athleteId, provider, fields) {
  const { error } = await supabase()
    .from('connections')
    .update(fields)
    .eq('athlete_id', athleteId)
    .eq('provider', provider);
  if (error) throw new Error(`Failed to update connection: ${error.message}`);
}

export async function deleteConnection(athleteId, provider) {
  const { error } = await supabase().from('connections').delete().eq('athlete_id', athleteId).eq('provider', provider);
  if (error) throw new Error(`Failed to remove connection: ${error.message}`);
}

/** @param {string} athleteId */
export async function getSyncState(athleteId) {
  const { data, error } = await supabase()
    .from('sync_state')
    .select('athlete_id, last_synced_at, last_activity_date, activity_count')
    .eq('athlete_id', athleteId)
    .maybeSingle();
  if (error) throw new Error(`Failed to read sync state: ${error.message}`);
  return data;
}

/** @param {string} athleteId @param {{ lastActivityDate?: string|null, activityCount: number }} state */
export async function saveSyncState(athleteId, state) {
  const { error } = await supabase().from('sync_state').upsert({
    athlete_id: athleteId,
    last_synced_at: new Date().toISOString(),
    last_activity_date: state.lastActivityDate ?? null,
    activity_count: state.activityCount,
  });
  if (error) throw new Error(`Failed to save sync state: ${error.message}`);
}

/**
 * Map a stored row back onto the `Activity` shape @runman/core expects.
 * @param {object} row
 */
export function rowToActivity(row) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    startDate: new Date(row.start_date).toISOString(),
    distanceMeters: Number(row.distance_m),
    movingTimeSeconds: Number(row.moving_time_s),
    elapsedTimeSeconds: Number(row.elapsed_time_s),
    totalElevationGainMeters: Number(row.elevation_gain_m ?? 0),
    averageHeartrate: row.average_heartrate === null ? null : Number(row.average_heartrate),
    maxHeartrate: row.max_heartrate === null ? null : Number(row.max_heartrate),
    averageSpeedMps: row.average_speed_mps === null ? null : Number(row.average_speed_mps),
    isRace: Boolean(row.is_race),
  };
}
