/**
 * Data sources: where an athlete's runs come from.
 *
 * Intervals.icu is first because it is the path that works for most watches
 * today without anyone paying anyone: Garmin, Coros, Polar, Suunto and Wahoo
 * all sync into it for free through their official partner integrations, and
 * Runman pulls from it with a key the athlete controls and can revoke. Strava
 * stays available but carries an honest label, since its API stops working
 * whenever the app owner's subscription lapses.
 */

import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { api, STRAVA_CONNECT_URL } from '../api/client';
import { useAthleteData } from '../hooks/useAthleteData';

function StatusChip({ connection }) {
  if (!connection?.connected) return <Chip size="small" label="Not connected" variant="outlined" />;
  if (connection.status === 'reauthorize_required') return <Chip size="small" color="warning" label="Key rejected" />;
  if (connection.status === 'error') return <Chip size="small" color="warning" label="Last sync failed" />;
  return <Chip size="small" color="success" label="Connected" />;
}

function IntervalsSource() {
  const { connections, sync, reload } = useAthleteData();
  const intervals = connections?.intervals;
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const connect = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api.connections.connectIntervals(apiKey);
      setApiKey('');
      setMessage({ severity: 'info', text: `Connected as ${result.name ?? result.externalId}. Pulling your history…` });
      const synced = await sync(true);
      const r = synced?.results?.intervals;
      setMessage(
        r?.ok
          ? { severity: 'success', text: `Synced ${r.saved} activities from Intervals.icu${r.duplicates ? `, ${r.duplicates} already here from another source` : ''}.` }
          : { severity: 'warning', text: r?.message ?? 'Connected, but the first sync did not complete. Use the sync button to retry.' },
      );
    } catch (error) {
      setMessage({ severity: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600}>Garmin, Coros, Polar &amp; more via Intervals.icu</Typography>
        <StatusChip connection={intervals} />
      </Stack>

      {intervals?.connected ? (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Linked to {intervals.name ?? intervals.externalId}
            {intervals.lastSyncedAt ? ` · last synced ${new Date(intervals.lastSyncedAt).toLocaleString()}` : ''}.
            New runs arrive whenever you sync.
          </Typography>
          {intervals.lastError && <Alert severity="warning" sx={{ mb: 1 }}>{intervals.lastError}</Alert>}
          <Button
            size="small"
            color="inherit"
            onClick={async () => {
              await api.connections.disconnect('intervals');
              await reload();
            }}
          >
            Disconnect
          </Button>
        </>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 1.5 }}>
            <ol style={{ margin: 0, paddingLeft: 18 }}>
              <li>
                Create a free account at{' '}
                <Link href="https://intervals.icu" target="_blank" rel="noreferrer">intervals.icu</Link> and connect
                your watch under Settings (Garmin Connect, Coros, Polar, Suunto…).
              </li>
              <li>In Intervals.icu go to Settings → Developer Settings and copy your API key.</li>
              <li>Paste it here. Runman verifies it before storing it, encrypted.</li>
            </ol>
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              size="small"
              type="password"
              label="Intervals.icu API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              autoComplete="off"
              sx={{ flexGrow: 1 }}
            />
            <Button variant="contained" disabled={busy || apiKey.trim().length < 8} onClick={connect}>
              {busy ? 'Connecting…' : 'Connect'}
            </Button>
          </Stack>
        </>
      )}

      {message && <Alert severity={message.severity} sx={{ mt: 1.5 }}>{message.text}</Alert>}
    </Box>
  );
}

function StravaSource() {
  const { connections } = useAthleteData();
  const strava = connections?.strava;
  return (
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="subtitle1" fontWeight={600}>Strava</Typography>
        <StatusChip connection={strava} />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Strava only serves data to apps whose owner holds a paid subscription, so live sync can stop without
        warning. Your already-synced runs are kept either way, and runs that also reach Runman through
        Intervals.icu are counted once.
      </Typography>
      {!strava?.connected && (
        <Button size="small" variant="outlined" onClick={() => { window.location.href = STRAVA_CONNECT_URL; }}>
          Connect Strava
        </Button>
      )}
    </Box>
  );
}

function EmailLogin() {
  const { athlete } = useAthleteData();
  const [email, setEmail] = useState('');
  const [state, setState] = useState(null);

  if (athlete?.email) {
    return (
      <Typography variant="body2" color="text.secondary">
        You can sign in with <strong>{athlete.email}</strong>, independent of Strava.
      </Typography>
    );
  }

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Add an email so you can always sign in, even if Strava is unavailable.
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <TextField size="small" type="email" label="Email" value={email} onChange={(e) => setEmail(e.target.value)} sx={{ flexGrow: 1 }} />
        <Button
          variant="outlined"
          disabled={!email.includes('@') || state === 'sending'}
          onClick={async () => {
            setState('sending');
            try {
              await api.sendSignInLink(email);
              setState('sent');
            } catch (error) {
              setState({ error: error.message });
            }
          }}
        >
          Send link
        </Button>
      </Stack>
      {state === 'sent' && <Alert severity="success" sx={{ mt: 1 }}>Check your inbox and open the link in this browser.</Alert>}
      {state?.error && <Alert severity="error" sx={{ mt: 1 }}>{state.error}</Alert>}
    </Box>
  );
}

/** @param {{ compact?: boolean }} props `compact` omits the card and the email section. */
export default function Connections({ compact = false }) {
  const body = (
    <Stack spacing={2.5} divider={<Divider flexItem />}>
      <IntervalsSource />
      <StravaSource />
      {!compact && <EmailLogin />}
    </Stack>
  );
  if (compact) return body;
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>Data sources</Typography>
        {body}
      </CardContent>
    </Card>
  );
}
