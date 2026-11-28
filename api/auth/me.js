/** The signed-in athlete's profile and linked sources, or 401. Never returns credentials. */

import { requireSession } from '../_lib/session.js';
import { getAthlete, getSyncState, getTokens, listConnections } from '../_lib/supabase.js';

export default async function handler(req, res) {
  const session = requireSession(req, res);
  if (!session) return;

  try {
    const [athlete, sync, stravaTokens, connections] = await Promise.all([
      getAthlete(session.athleteId),
      getSyncState(session.athleteId),
      getTokens(session.athleteId),
      listConnections(session.athleteId),
    ]);

    if (!athlete) {
      return res.status(404).json({ error: 'not_found', message: 'No athlete record for this session.' });
    }

    res.json({
      athlete: {
        id: athlete.id,
        username: athlete.username,
        firstName: athlete.firstname,
        lastName: athlete.lastname,
        sex: athlete.sex,
        profileImageUrl: athlete.profile_image_url,
        maxHeartRate: athlete.max_heart_rate,
        restingHeartRate: athlete.resting_heart_rate,
        birthYear: athlete.birth_year,
        email: athlete.email,
      },
      // Which sources are linked and their health. Credentials never leave the server.
      connections: {
        strava: { connected: Boolean(stravaTokens) },
        intervals: (() => {
          const c = connections.find((x) => x.provider === 'intervals');
          return c
            ? { connected: true, name: c.external_name, externalId: c.external_id, status: c.status, lastError: c.last_error, lastSyncedAt: c.last_synced_at }
            : { connected: false };
        })(),
      },
      sync: sync
        ? { lastSyncedAt: sync.last_synced_at, lastActivityDate: sync.last_activity_date, activityCount: sync.activity_count }
        : null,
    });
  } catch (error) {
    console.error('Failed to load athlete:', error);
    res.status(500).json({ error: 'server_error', message: error.message });
  }
}
