/**
 * Landing page for the email magic link.
 *
 * Supabase redirects here with its session in the URL fragment. The fragment
 * never reaches a server log, which is why the token travels this way; it is
 * read once, posted to our API in exchange for Runman's own httpOnly session
 * cookie, and wiped from the address bar so it does not linger in history.
 */

import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Paper, Typography } from '@mui/material';
import { api } from '../api/client';

export default function AuthEmail() {
  const [error, setError] = useState(null);
  const started = useRef(false);

  useEffect(() => {
    // StrictMode runs effects twice in development; the token is single-use.
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get('access_token');
    window.history.replaceState(null, '', window.location.pathname);

    if (!accessToken) {
      setError(params.get('error_description') ?? 'This sign-in link is missing its token. Request a new one.');
      return;
    }
    api
      .completeEmailSignIn(accessToken)
      .then((result) => {
        window.location.replace(result.linked ? '/profile?connected=email' : '/');
      })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
      <Paper sx={{ p: 5, maxWidth: 440, textAlign: 'center' }}>
        {error ? (
          <>
            <Alert severity="error" sx={{ mb: 2, textAlign: 'left' }}>{error}</Alert>
            <Button variant="contained" href="/login">Back to sign in</Button>
          </>
        ) : (
          <>
            <CircularProgress sx={{ mb: 2 }} />
            <Typography>Signing you in…</Typography>
          </>
        )}
      </Paper>
    </Box>
  );
}
