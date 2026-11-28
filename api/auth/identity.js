/**
 * Runman's own sign-in — email, Google and Apple — backed by Supabase Auth.
 *
 * GET                          which providers are enabled, so the login page
 *                              never shows a button that cannot work
 * GET  ?provider=google|apple  redirect to the provider via Supabase
 * POST { email }               send a sign-in email (link plus 6-digit code)
 * POST { email, code }         complete with the code from that email
 * POST { accessToken }         complete with the token a link or provider
 *                              redirect delivered to /auth/email
 *
 * Every path ends the same way: the Supabase identity is verified once,
 * resolved to a Runman athlete (created on first sign-in), and exchanged for
 * Runman's own httpOnly session cookie. The Supabase session is not kept, so
 * the rest of the API does not care how anyone signed in.
 *
 * Signed in already when completing (adding a login to a Strava-first
 * account)? The identity is attached to the current athlete instead of
 * creating a new one.
 *
 * The code exists because links are fragile: a mail client that pre-opens
 * links, or a link opened on a phone when sign-in started on a laptop, burns
 * the single-use token in the wrong place. Typing six digits has neither
 * problem. The code only appears in the email once the Supabase template
 * includes `{{ .Token }}`.
 */

import { randomUUID } from 'node:crypto';
import { config } from '../_lib/env.js';
import { readSession, sessionCookie } from '../_lib/session.js';
import { createAthlete, findAthleteIdBy, getAthlete, linkAuthUser, supabase } from '../_lib/supabase.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OAUTH_PROVIDERS = new Set(['google', 'apple']);
/** Where every Supabase redirect lands; must be in Supabase's redirect allowlist. */
const callbackUrl = () => `${config.appUrl()}/auth/email`;

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') return await handleGet(req, res);
    if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed', message: 'Use GET or POST.' });

    // A cross-site form can post text/plain without a CORS preflight, which would
    // let another site sign a visitor into an account of its choosing. Requiring
    // JSON forces a preflight this origin never approves.
    if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
      return res.status(415).json({ error: 'unsupported_media_type', message: 'Send JSON.' });
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {});

    if (typeof body.accessToken === 'string') return await completeWithToken(body.accessToken, req, res);
    if (typeof body.email === 'string' && typeof body.code === 'string') {
      return await completeWithCode(body.email.trim().toLowerCase(), body.code.trim(), req, res);
    }
    if (typeof body.email === 'string') return await sendEmail(body.email.trim().toLowerCase(), res);
    return res.status(400).json({ error: 'invalid_request', message: 'Expected an email, a code, or an accessToken.' });
  } catch (error) {
    console.error('Sign-in failed:', error);
    res.status(500).json({ error: 'server_error', message: 'Sign-in failed. Please try again.' });
  }
}

async function enabledProviders() {
  const response = await fetch(`${config.supabaseUrl()}/auth/v1/settings`, {
    headers: { apikey: config.supabaseServiceKey() },
  });
  if (!response.ok) return { email: true, google: false, apple: false };
  const external = (await response.json()).external ?? {};
  return { email: external.email !== false, google: Boolean(external.google), apple: Boolean(external.apple) };
}

async function handleGet(req, res) {
  const provider = String(req.query.provider ?? '');
  if (!provider) {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json({ providers: await enabledProviders() });
  }
  if (!OAUTH_PROVIDERS.has(provider)) {
    return res.redirect(302, '/login?error=unknown_provider');
  }
  const { data, error } = await supabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl(), skipBrowserRedirect: true },
  });
  if (error || !data?.url) return res.redirect(302, `/login?error=${provider}_unavailable`);
  res.redirect(302, data.url);
}

async function sendEmail(email, res) {
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'invalid_email', message: 'That does not look like an email address.' });
  }
  const { error } = await supabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callbackUrl(), shouldCreateUser: true },
  });
  if (error) {
    const limited = error.status === 429 || /rate limit/i.test(error.message);
    return res.status(limited ? 429 : 502).json({
      error: limited ? 'rate_limited' : 'email_failed',
      message: limited
        ? 'Too many sign-in emails were requested. Wait a minute and try again.'
        : `Could not send the sign-in email: ${error.message}`,
    });
  }
  // Same response whether or not the address already has an account, so this
  // endpoint cannot be used to discover who uses Runman.
  res.json({ ok: true });
}

async function completeWithCode(email, code, req, res) {
  if (!/^\d{6,10}$/.test(code)) {
    return res.status(400).json({ error: 'invalid_code', message: 'Enter the code from the email.' });
  }
  const { data, error } = await supabase().auth.verifyOtp({ email, token: code, type: 'email' });
  if (error || !data?.user?.email) {
    return res.status(401).json({ error: 'invalid_code', message: 'That code is wrong or has expired. Request a new email.' });
  }
  return finish(data.user, req, res);
}

async function completeWithToken(accessToken, req, res) {
  const { data, error } = await supabase().auth.getUser(accessToken);
  if (error || !data?.user?.email) {
    return res.status(401).json({ error: 'invalid_link', message: 'That sign-in link is invalid or has expired. Request a new one.' });
  }
  return finish(data.user, req, res);
}

/** Resolve a verified Supabase user to a Runman athlete and start a session. */
async function finish(user, req, res) {
  const current = readSession(req);
  let athleteId = await findAthleteIdBy('auth_user_id', user.id);
  let linked = false;

  if (current && athleteId && athleteId !== current.athleteId) {
    return res.status(409).json({
      error: 'identity_linked_elsewhere',
      message: 'That login already belongs to a different Runman account.',
    });
  }

  if (!athleteId && current && (await getAthlete(current.athleteId))) {
    await linkAuthUser(current.athleteId, user.id, user.email);
    athleteId = current.athleteId;
    linked = true;
  }

  if (!athleteId) {
    athleteId = randomUUID();
    await createAthlete({ id: athleteId, email: user.email, authUserId: user.id });
  }

  res.setHeader('Set-Cookie', sessionCookie({ athleteId }));
  res.json({ ok: true, linked });
}
