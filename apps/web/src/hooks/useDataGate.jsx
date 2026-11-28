/**
 * The three states every data page shares: still loading, signed out, or signed
 * in with nothing imported yet.
 *
 * This is a hook returning an element *or null*, rather than a component,
 * because of the bug it replaces. The previous version was a component used as:
 *
 *   const gate = <LoadingOrEmpty status={status} activityCount={n} />;
 *   if (gate) return gate;
 *
 * A JSX element is an object, so `gate` was always truthy and every page
 * returned the gate unconditionally. The gate rendered `null` whenever the data
 * was fine, so the entire app rendered blank pages under a working navbar — the
 * failure looked like a data problem when it was pure control flow.
 *
 * Returning `null` for "no gate needed" makes `if (gate)` mean what it reads
 * like. The shape of the API is what prevents the mistake, rather than a comment
 * asking callers to remember.
 */

import {
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  Paper,
  Typography,
} from '@mui/material';
import { Navigate } from 'react-router-dom';
import Connections from '../components/Connections';
import ImportExport from '../components/ImportExport';
import { useAthleteData } from './useAthleteData';

/**
 * @param {{ requireActivities?: boolean }} options
 *   `requireActivities: false` for pages that must stay reachable with an empty
 *   history — Profile in particular, since that is where the importer lives.
 * @returns {JSX.Element | null} An element to render instead of the page, or
 *   null when the page should render normally.
 */
export function useDataGate(options = {}) {
  const requireActivities = options.requireActivities ?? true;
  const { status, activities } = useAthleteData();

  if (status === 'loading') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 12 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (status === 'unauthenticated') return <Navigate to="/login" replace />;

  if (status === 'error') {
    return (
      <Paper sx={{ p: 4, mt: 4 }}>
        <Typography variant="h6" gutterBottom>
          Could not load your data
        </Typography>
        <Typography color="text.secondary">
          The server returned an error. Reload the page, and if it persists check that the app&apos;s
          environment variables are set.
        </Typography>
      </Paper>
    );
  }

  if (requireActivities && activities.length === 0) {
    return (
      <Box sx={{ maxWidth: 820, mx: 'auto', mt: 4 }}>
        <Typography variant="h5" gutterBottom>
          Let&apos;s get your training history in
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Everything Runman shows is computed from your own runs, so there is nothing to display yet.
          Connect a source and your history syncs in; runs that arrive from more than one source are
          counted once.
        </Typography>

        <Grid container spacing={2}>
          <Grid item xs={12} md={7}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Connect a source</Typography>
                <Chip size="small" label="Syncs automatically" color="success" sx={{ mb: 2 }} />
                <Connections compact />
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={5}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>Or import a Strava export</Typography>
                <Chip size="small" label="Works on any account" sx={{ mb: 1.5 }} />
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Strava lets every athlete download their full history for free. Request the archive,
                  then upload the <code>activities.csv</code> from it.
                </Typography>
                <ImportExport compact />
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>
    );
  }

  return null;
}
