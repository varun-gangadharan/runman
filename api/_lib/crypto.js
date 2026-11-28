/**
 * Encryption for third-party credentials at rest.
 *
 * A connection credential (an Intervals.icu API key today) grants read access to
 * someone's health data on another service, so a database dump must not hand it
 * over. AES-256-GCM with a key that lives only in the server environment: the
 * ciphertext is useless without the deployment, and GCM's tag means a tampered
 * value fails to decrypt instead of decrypting to garbage.
 *
 * Deliberately not derived from SESSION_SECRET. Rotating the session secret
 * should sign everyone out, not silently destroy every stored connection.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { requireEnv } from './env.js';

const VERSION = 'v1';

function key() {
  const raw = Buffer.from(requireEnv('CONNECTIONS_ENCRYPTION_KEY'), 'base64');
  if (raw.length !== 32) {
    throw new Error(
      'CONNECTIONS_ENCRYPTION_KEY must be 32 bytes, base64-encoded. Generate one with: openssl rand -base64 32',
    );
  }
  return raw;
}

/** @param {string} plaintext @returns {string} `v1.iv.tag.ciphertext`, base64url parts */
export function encryptSecret(plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), ciphertext].map((part) =>
    typeof part === 'string' ? part : part.toString('base64url'),
  ).join('.');
}

/** @param {string} sealed */
export function decryptSecret(sealed) {
  const [version, iv, tag, ciphertext] = String(sealed).split('.');
  if (version !== VERSION || !iv || !tag || !ciphertext) throw new Error('Unrecognised credential format.');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
}
