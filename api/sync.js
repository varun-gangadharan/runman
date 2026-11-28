/**
 * Pull activities from every connected source into Postgres.
 *
 * Incremental by default: each source is asked only for activities newer than
 * the last one it supplied. `?full=1` walks the whole history, which is what a
 * first connection needs.
 *
 * Sources are synced independently and reported independently. One failing
 * source is a warning about that source, not a failed sync; only when every
 * connected source fails does the request fail.
 */

import { requireSession } from './_lib/session.js';
import { connectedSources, syncIntervals, syncStrava } from './_lib/sources.js';
import { countActivities, getActivities, saveSyncState } from './_lib/supabase.js';

const RUNNERS = { strava: syncStrava, intervals: syncIntervals };

export default async function handler(req, res) {
  const session = requireSession(req, res);
  if (!session) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed', message: 'Use POST to trigger a sync.' });
  }

  try {
    const full = req.query.full === '1';
    const connected = await connectedSources(session.athleteId);
    const sources = Object.keys(RUNNERS).filter((name) => connected[name]);

    if (sources.length === 0) {
      return res.status(409).json({
        error: 'not_connected',
        message: 'No data source is connected. Connect Intervals.icu or Strava from your profile, or import an export.',
      });
    }

    const results = {};
    for (const name of sources) {
      try {
        results[name] = { ok: true, ...(await RUNNERS[name](session.athleteId, { full })) };
      } catch (error) {
        if (!error.code) console.error(`Sync from ${name} failed:`, error);
        results[name] = { ok: false, error: error.code ?? 'server_error', message: error.message };
      }
    }

    // Count canonical rows rather than accumulating: upserts are idempotent and
    // duplicates across sources are stored but not counted.
    const [count, [newest]] = await Promise.all([
      countActivities(session.athleteId),
      getActivities(session.athleteId, { limit: 1 }),
    ]);
    await saveSyncState(session.athleteId, {
      lastActivityDate: newest?.start_date ?? null,
      activityCount: count,
    });

    const failures = Object.values(results).filter((r) => !r.ok);
    if (failures.length === sources.length) {
      return res.status(502).json({
        error: failures.length === 1 ? failures[0].error : 'all_sources_failed',
        message: failures.map((f) => f.message).join(' '),
        results,
      });
    }
    res.json({ ok: true, mode: full ? 'full' : 'incremental', results, activityCount: count });
  } catch (error) {
    console.error('Sync failed:', error);
    res.status(500).json({ error: 'server_error', message: error.message });
  }
}
