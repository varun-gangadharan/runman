/**
 * Credential sealing and the Intervals.icu client's error mapping.
 *
 * The client is exercised against a stubbed fetch: what matters is the request
 * it builds (auth scheme, date window) and that each upstream failure turns
 * into a code the UI can act on, not that Intervals.icu is up.
 */

import { strict as assert } from 'node:assert';
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, test } from 'node:test';

import { decryptSecret, encryptSecret } from './crypto.js';
import { fetchIntervalsActivities, fetchIntervalsAthlete } from './intervals.js';

beforeEach(() => {
  process.env.CONNECTIONS_ENCRYPTION_KEY = randomBytes(32).toString('base64');
});

describe('credential sealing', () => {
  test('round-trips and never stores the plaintext', () => {
    const sealed = encryptSecret('abc123secretkey');
    assert.ok(!sealed.includes('abc123secretkey'));
    assert.equal(decryptSecret(sealed), 'abc123secretkey');
  });

  test('two seals of the same key differ (random IV)', () => {
    assert.notEqual(encryptSecret('same'), encryptSecret('same'));
  });

  test('a tampered ciphertext fails instead of decrypting to garbage', () => {
    const parts = encryptSecret('abc123secretkey').split('.');
    parts[3] = Buffer.from('tampered!!').toString('base64url');
    assert.throws(() => decryptSecret(parts.join('.')));
  });

  test('refuses a wrongly sized key by name', () => {
    process.env.CONNECTIONS_ENCRYPTION_KEY = Buffer.from('short').toString('base64');
    assert.throws(() => encryptSecret('x'), /CONNECTIONS_ENCRYPTION_KEY must be 32 bytes/);
  });
});

function stubFetch(status, body) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), init });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { impl, calls };
}

describe('Intervals.icu client', () => {
  test('authenticates with the API_KEY basic-auth convention and athlete 0', async () => {
    const { impl, calls } = stubFetch(200, { id: 'i42', name: 'Test Runner' });
    const athlete = await fetchIntervalsAthlete('mykey', impl);
    assert.deepEqual(athlete, { id: 'i42', name: 'Test Runner' });
    assert.equal(calls[0].url, 'https://intervals.icu/api/v1/athlete/0');
    assert.equal(calls[0].init.headers.Authorization, `Basic ${Buffer.from('API_KEY:mykey').toString('base64')}`);
  });

  test('a rejected key becomes reauthorize_required', async () => {
    const { impl } = stubFetch(401, {});
    await assert.rejects(fetchIntervalsAthlete('bad', impl), (e) => e.code === 'reauthorize_required');
  });

  test('rate limiting is reported as such', async () => {
    const { impl } = stubFetch(429, {});
    await assert.rejects(fetchIntervalsActivities('k', {}, impl), (e) => e.code === 'rate_limited');
  });

  test('incremental sync overlaps the cursor by a day; first sync reaches back two years', async () => {
    const now = new Date('2026-11-28T12:00:00Z');
    const incremental = stubFetch(200, []);
    await fetchIntervalsActivities('k', { since: '2026-11-20T08:00:00Z', now }, incremental.impl);
    const url = new URL(incremental.calls[0].url);
    assert.equal(url.searchParams.get('oldest'), '2026-11-19');
    assert.equal(url.searchParams.get('newest'), '2026-11-29');

    const full = stubFetch(200, []);
    await fetchIntervalsActivities('k', { now }, full.impl);
    assert.equal(new URL(full.calls[0].url).searchParams.get('oldest'), '2024-11-28');
  });
});
