/**
 * Manage non-Strava data sources.
 *
 * GET                               list connections (never credentials)
 * POST   { provider, apiKey }        connect; the key is verified against the
 *                                    provider before anything is stored
 * DELETE ?provider=intervals         disconnect; already-synced runs stay
 */

import { encryptSecret } from './_lib/crypto.js';
import { fetchIntervalsAthlete } from './_lib/intervals.js';
import { requireSession } from './_lib/session.js';
import { deleteConnection, listConnections, upsertConnection } from './_lib/supabase.js';

const PROVIDERS = new Set(['intervals']);

export default async function handler(req, res) {
  const session = requireSession(req, res);
  if (!session) return;

  try {
    if (req.method === 'GET') {
      return res.json({ connections: await listConnections(session.athleteId) });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {});
      if (!PROVIDERS.has(body.provider)) {
        return res.status(400).json({ error: 'invalid_request', message: 'Unknown provider.' });
      }
      const apiKey = String(body.apiKey ?? '').trim();
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(apiKey)) {
        return res.status(400).json({ error: 'invalid_request', message: 'That does not look like an Intervals.icu API key.' });
      }

      // Verify before storing: a typo should fail here, with the form still
      // open, not on the first background sync.
      let athlete;
      try {
        athlete = await fetchIntervalsAthlete(apiKey);
      } catch (error) {
        const status = error.code === 'reauthorize_required' ? 400 : error.code === 'rate_limited' ? 429 : 502;
        const message = error.code === 'reauthorize_required'
          ? 'Intervals.icu did not accept that API key. Copy it again from Settings → Developer Settings.'
          : error.message;
        return res.status(status).json({ error: error.code ?? 'upstream_error', message });
      }

      await upsertConnection(session.athleteId, 'intervals', {
        external_id: athlete.id,
        external_name: athlete.name,
        credentials: encryptSecret(apiKey),
        status: 'active',
        last_error: null,
        // A reconnect starts the cursor over so the first sync backfills.
        last_activity_date: null,
      });
      return res.status(201).json({ ok: true, provider: 'intervals', externalId: athlete.id, name: athlete.name });
    }

    if (req.method === 'DELETE') {
      const provider = String(req.query.provider ?? '');
      if (!PROVIDERS.has(provider)) {
        return res.status(400).json({ error: 'invalid_request', message: 'Unknown provider.' });
      }
      await deleteConnection(session.athleteId, provider);
      return res.json({ ok: true });
    }

    res.status(405).json({ error: 'method_not_allowed' });
  } catch (error) {
    console.error('Connection operation failed:', error);
    res.status(500).json({ error: 'server_error', message: error.message });
  }
}
