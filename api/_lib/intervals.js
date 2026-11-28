/**
 * Intervals.icu API client. Server-side only: it handles the athlete's API key.
 *
 * Auth is HTTP Basic with the literal username `API_KEY` and the key as the
 * password. Athlete id `0` means "whoever owns this key", which is how the
 * connect step discovers the athlete without asking the user to find their id.
 *
 * Intervals.icu asks apps used by more than one person to use OAuth rather than
 * personal keys. The key path exists so an athlete can connect today; the
 * client is shaped so swapping the Authorization header for a Bearer token is
 * the whole change when Runman registers an OAuth app.
 */

const API = 'https://intervals.icu/api/v1';

/** A day of overlap so a late upload between syncs is not missed. */
const OVERLAP_MS = 86_400_000;
/** First sync reaches back this far; enough for every metric Runman computes. */
const FULL_HISTORY_DAYS = 730;

function codedError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/**
 * @param {string} apiKey
 * @param {string} path
 * @param {Record<string, string>} params
 * @param {typeof fetch} fetchImpl
 */
async function get(apiKey, path, params = {}, fetchImpl = fetch) {
  const url = new URL(`${API}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const response = await fetchImpl(url, {
    headers: {
      Authorization: `Basic ${Buffer.from(`API_KEY:${apiKey}`).toString('base64')}`,
      Accept: 'application/json',
      'User-Agent': 'Runman/1.0 (+https://github.com/varun-gangadharan/runman)',
    },
  });

  if (response.status === 401 || response.status === 403) {
    throw codedError(
      'reauthorize_required',
      'Intervals.icu rejected the API key. It may have been regenerated or revoked — reconnect with a fresh key from Intervals.icu → Settings → Developer Settings.',
    );
  }
  if (response.status === 429) {
    throw codedError('rate_limited', 'Intervals.icu rate limit reached. Try again in a few minutes.');
  }
  if (!response.ok) {
    throw codedError('upstream_error', `Intervals.icu returned ${response.status}.`);
  }
  return response.json();
}

/** The athlete who owns this key. @returns {Promise<{ id: string, name: string | null }>} */
export async function fetchIntervalsAthlete(apiKey, fetchImpl = fetch) {
  const athlete = await get(apiKey, '/athlete/0', {}, fetchImpl);
  if (!athlete?.id) throw codedError('upstream_error', 'Intervals.icu did not return an athlete for this key.');
  const name = athlete.name ?? ([athlete.firstname, athlete.lastname].filter(Boolean).join(' ') || null);
  return { id: String(athlete.id), name };
}

/**
 * Activities since a cursor, or the last two years on a first sync.
 * @param {string} apiKey
 * @param {{ since?: string | null, now?: Date }} options
 * @returns {Promise<object[]>} Raw Intervals.icu activities.
 */
export async function fetchIntervalsActivities(apiKey, { since = null, now = new Date() } = {}, fetchImpl = fetch) {
  const oldest = since
    ? new Date(new Date(since).getTime() - OVERLAP_MS)
    : new Date(now.getTime() - FULL_HISTORY_DAYS * OVERLAP_MS);
  const result = await get(
    apiKey,
    '/athlete/0/activities',
    {
      oldest: oldest.toISOString().slice(0, 10),
      // Tomorrow, so a run finished this evening in a timezone ahead of UTC is included.
      newest: new Date(now.getTime() + OVERLAP_MS).toISOString().slice(0, 10),
    },
    fetchImpl,
  );
  return Array.isArray(result) ? result : [];
}
