import { Alert, AppBar, Box, Button, Chip, IconButton, Snackbar, Toolbar, Tooltip, Typography } from '@mui/material';
import { DirectionsRun, Sync } from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../api/client';
import { useAthleteData } from '../hooks/useAthleteData';

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/' },
  { label: 'Activities', path: '/activities' },
  { label: 'Analytics', path: '/analytics' },
  { label: 'Records', path: '/records' },
  { label: 'Plan', path: '/training' },
  { label: 'Profile', path: '/profile' },
];

export default function Navbar() {
  const { pathname } = useLocation();
  const { status, athlete, sync, activities, sync: runSync } = useAthleteData();
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(null);

  const handleSync = async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      // A first sync has nothing stored, so it has to walk the whole history.
      const result = await runSync(activities.length === 0);
      // One source failing while another succeeds is still worth saying out
      // loud — otherwise a dead Strava link goes unnoticed for months.
      const failed = Object.entries(result?.results ?? {}).filter(([, r]) => !r.ok);
      if (failed.length > 0) {
        setSyncError(failed.map(([name, r]) => `${name === 'intervals' ? 'Intervals.icu' : 'Strava'}: ${r.message}`).join(' '));
      }
    } catch (error) {
      // A sync that fails silently is worse than one that fails loudly: the
      // athlete concludes they have no data rather than that the pull broke.
      setSyncError(error.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <AppBar position="static" color="transparent" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Toolbar sx={{ flexWrap: { xs: 'wrap', md: 'nowrap' }, rowGap: 0 }}>
        <Box
          aria-hidden
          sx={{
            width: 30,
            height: 30,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            mr: 1.25,
            background: 'radial-gradient(circle at 30% 30%, #FF8577, #FF6B5B 55%, #C2412F)',
            boxShadow: '0 0 24px -4px rgba(255,107,91,0.7)',
          }}
        >
          <DirectionsRun sx={{ fontSize: 18, color: '#1A0B08' }} />
        </Box>
        <Typography
          variant="h6"
          component={Link}
          to="/"
          sx={{ color: 'text.primary', textDecoration: 'none', mr: { xs: 1, md: 4 }, fontWeight: 700, letterSpacing: '-0.04em', fontSize: '1.2rem' }}
        >
          runman
        </Typography>

        {status === 'ready' && (
          <Box sx={{ display: 'flex', gap: 0.5, flexGrow: 1, order: { xs: 3, md: 0 }, width: { xs: '100%', md: 'auto' }, pb: { xs: 1, md: 0 }, overflowX: 'auto', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' }, maskImage: { xs: 'linear-gradient(90deg, #000 85%, transparent)', lg: 'none' } }}>
            {NAV_ITEMS.map((item) => (
              <Button
                key={item.path}
                component={Link}
                to={item.path}
                size="small"
                color={pathname === item.path ? 'primary' : 'inherit'}
                sx={{
                  flexShrink: 0,
                  px: 1.75,
                  color: pathname === item.path ? 'text.primary' : 'text.secondary',
                  backgroundColor: pathname === item.path ? 'rgba(255,255,255,0.07)' : 'transparent',
                  boxShadow: pathname === item.path ? 'inset 0 0 0 1px rgba(255,255,255,0.08)' : 'none',
                  '&:hover': { color: 'text.primary', backgroundColor: 'rgba(255,255,255,0.05)' },
                }}
              >
                {item.label}
              </Button>
            ))}
          </Box>
        )}

        <Box sx={{ flexGrow: status === 'ready' ? 0 : 1 }} />

        {status === 'ready' && (
          <>
            <Chip
              size="small"
              variant="outlined"
              sx={{ mr: 1, display: { xs: 'none', md: 'inline-flex' }, fontFamily: '"JetBrains Mono", monospace', fontSize: '0.6875rem' }}
              label={`${activities.length} activities`}
            />
            <Tooltip
              title={
                sync?.lastSyncedAt
                  ? `Last synced ${new Date(sync.lastSyncedAt).toLocaleString()}`
                  : 'Never synced — connect a source from your profile'
              }
            >
              <span>
                <IconButton onClick={handleSync} disabled={syncing} size="small">
                  <Sync sx={{ animation: syncing ? 'spin 1s linear infinite' : 'none' }} />
                </IconButton>
              </span>
            </Tooltip>
            <Button
              size="small"
              color="inherit"
              sx={{ ml: 0.5, flexShrink: 0 }}
              onClick={async () => {
                await api.logout();
                window.location.href = '/login';
              }}
            >
              {athlete?.firstName ? `Sign out (${athlete.firstName})` : 'Sign out'}
            </Button>
          </>
        )}
      </Toolbar>

      <Snackbar
        open={Boolean(syncError)}
        onClose={() => setSyncError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        // Long enough to actually read a paragraph explaining what went wrong.
        autoHideDuration={15000}
      >
        <Alert severity="warning" onClose={() => setSyncError(null)} sx={{ maxWidth: 560 }}>
          {syncError}
        </Alert>
      </Snackbar>
    </AppBar>
  );
}
