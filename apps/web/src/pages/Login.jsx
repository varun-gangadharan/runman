/**
 * Sign in.
 *
 * Email first: it is the one way in that no third party can switch off. Strava
 * remains as a one-click option for athletes who already use it. Either way the
 * browser ends up holding only Runman's signed httpOnly cookie; no third-party
 * token or secret ever reaches it.
 */

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Divider, Paper, TextField, Typography } from '@mui/material';
import { Apple, DirectionsRun, Google } from '@mui/icons-material';
import { api, providerSignInUrl, STRAVA_CONNECT_URL } from '../api/client';
import { useAthleteData } from '../hooks/useAthleteData';

const ERROR_MESSAGES = {
  invalid_state: 'That sign-in link was not one we issued, so it was rejected. Please try again.',
  missing_code: 'Strava did not send an authorization code back. Please try again.',
  exchange_failed: 'We could not complete the handshake with Strava. Please try again in a moment.',
  access_denied: 'You declined the Strava permission request, so there is nothing to show yet.',
  google_unavailable: 'Google sign-in is not available right now. Use email instead.',
  apple_unavailable: 'Apple sign-in is not available right now. Use email instead.',
};

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { status } = useAthleteData();
  const [email, setEmail] = useState('');
  const [sendState, setSendState] = useState(null);
  const [redirecting, setRedirecting] = useState(null);
  const [providers, setProviders] = useState({ google: false, apple: false });
  const [code, setCode] = useState('');
  const [codeState, setCodeState] = useState(null);
  // Seconds until "resend" is allowed again. Supabase's sender allows only a
  // few emails an hour, so every impatient retry spends that budget.
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    api.signInProviders().then((r) => setProviders(r.providers ?? {})).catch(() => {});
  }, []);

  const go = (key, url) => {
    setRedirecting(key);
    window.location.href = url;
  };

  const errorCode = params.get('error');

  useEffect(() => {
    if (status === 'ready') navigate('/', { replace: true });
  }, [status, navigate]);

  if (status === 'loading') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 12 }}>
        <CircularProgress />
      </Box>
    );
  }

  const sendLink = async (event) => {
    event?.preventDefault();
    setSendState('sending');
    try {
      await api.sendSignInLink(email);
      setSendState('sent');
      setCooldown(60);
    } catch (error) {
      setSendState({ error: error.message, rateLimited: error.code === 'rate_limited' });
    }
  };

  /** Jump straight to code entry, for an email that is already in the inbox. */
  const enterExistingCode = () => {
    setSendState('have-code');
    setCodeState(null);
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
      <Paper sx={{ p: 5, maxWidth: 480, width: '100%' }}>
        <Box sx={{ textAlign: 'center' }}>
          <DirectionsRun sx={{ fontSize: 56, color: 'primary.main', mb: 1 }} />
          <Typography variant="h4" gutterBottom>Runman</Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Training load, race predictions and plans built from your own runs — from Garmin, Coros, Polar or
            Strava — with every number showing where it came from.
          </Typography>
        </Box>

        {errorCode && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {ERROR_MESSAGES[errorCode] ?? `Sign-in failed (${errorCode}).`}
          </Alert>
        )}

        {(providers.google || providers.apple) && (
          <Box sx={{ display: 'grid', gap: 1.5, mb: 3 }}>
            {providers.google && (
              <Button variant="outlined" size="large" startIcon={<Google />} disabled={Boolean(redirecting)} onClick={() => go('google', providerSignInUrl('google'))}>
                {redirecting === 'google' ? 'Redirecting…' : 'Continue with Google'}
              </Button>
            )}
            {providers.apple && (
              <Button variant="outlined" size="large" startIcon={<Apple />} disabled={Boolean(redirecting)} onClick={() => go('apple', providerSignInUrl('apple'))}>
                {redirecting === 'apple' ? 'Redirecting…' : 'Continue with Apple'}
              </Button>
            )}
          </Box>
        )}

        {sendState === 'sent' || sendState === 'have-code' ? (
          <Box
            component="form"
            onSubmit={async (event) => {
              event.preventDefault();
              setCodeState('checking');
              try {
                await api.verifySignInCode(email, code);
                window.location.replace('/');
              } catch (error) {
                setCodeState({ error: error.message });
              }
            }}
          >
            {sendState === 'sent' ? (
              <Alert severity="success" sx={{ mb: 2 }}>
                Sent to <strong>{email}</strong>. Open the link in this browser, or type the code from the email.
              </Alert>
            ) : (
              <Typography variant="body2" sx={{ mb: 2 }}>
                Enter the code from the most recent sign-in email sent to <strong>{email || 'your address'}</strong>.
              </Typography>
            )}
            {sendState === 'have-code' && (
              <TextField
                fullWidth
                type="email"
                label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                sx={{ mb: 1.5 }}
              />
            )}
            <TextField
              fullWidth
              label="Code from email"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              inputProps={{ inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 10 }}
              sx={{ mb: 1.5 }}
            />
            <Button type="submit" variant="contained" fullWidth disabled={code.length < 6 || codeState === 'checking'}>
              {codeState === 'checking' ? 'Checking…' : 'Sign in'}
            </Button>
            {codeState?.error && <Alert severity="error" sx={{ mt: 1.5 }}>{codeState.error}</Alert>}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
              <Button size="small" onClick={() => { setSendState(null); setCode(''); setCodeState(null); }}>
                Use a different email
              </Button>
              {sendState === 'sent' && (
                <Button size="small" disabled={cooldown > 0} onClick={() => sendLink()}>
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
                </Button>
              )}
            </Box>
          </Box>
        ) : (
          <Box component="form" onSubmit={sendLink}>
            <TextField
              fullWidth
              type="email"
              label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              sx={{ mb: 1.5 }}
            />
            <Button type="submit" variant="contained" size="large" fullWidth disabled={!email.includes('@') || sendState === 'sending'}>
              {sendState === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </Button>
            {sendState?.error && (
              <Alert severity={sendState.rateLimited ? 'warning' : 'error'} sx={{ mt: 1.5 }}>
                {sendState.rateLimited
                  ? 'Too many sign-in emails were sent recently, so no new one went out. If an earlier email arrived, use its code below; otherwise try again in a little while.'
                  : sendState.error}
              </Alert>
            )}
            <Button size="small" sx={{ mt: 1 }} onClick={enterExistingCode}>
              I already have a code
            </Button>
          </Box>
        )}

        <Divider sx={{ my: 3 }}>or</Divider>

        <Button
          variant="outlined"
          size="large"
          fullWidth
          disabled={Boolean(redirecting)}
          onClick={() => go('strava', STRAVA_CONNECT_URL)}
        >
          {redirecting === 'strava' ? 'Redirecting to Strava…' : 'Continue with Strava'}
        </Button>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 3, textAlign: 'center' }}>
          After signing in, connect your watch through Intervals.icu (free) or Strava. Credentials are stored
          server-side, encrypted, and never sent to your browser.
        </Typography>
      </Paper>
    </Box>
  );
}
