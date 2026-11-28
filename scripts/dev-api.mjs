/**
 * Local host for the serverless functions in `api/`, for `npm run dev`
 * without the Vercel CLI.
 *
 * Vite serves the web app on :3000 and proxies /api to this server on :3001.
 * It maps /api/foo/bar to api/foo/bar.js and adds the small slice of Vercel's
 * request/response helpers the handlers use (req.query, parsed req.body,
 * res.status/json/redirect). Development only — production runs on Vercel.
 *
 * Environment comes from .env.local at the repo root.
 */

import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.API_PORT ?? 3001);

const envFile = join(root, '.env.local');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !(match[1] in process.env)) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
} else {
  console.warn('No .env.local found; handlers will fail on the first missing variable.');
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return undefined;
  if (String(req.headers['content-type'] ?? '').startsWith('application/json')) {
    try { return JSON.parse(text); } catch { return text; }
  }
  return text;
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const relative = normalize(url.pathname.replace(/^\/api\//, '')).replace(/^(\.\.[/\\])+/, '');
  const file = join(root, 'api', `${relative}.js`);

  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); return res; };
  res.send = (body) => { res.end(body); return res; };
  res.redirect = (code, location) => { res.statusCode = code; res.setHeader('Location', location); res.end(); return res; };

  if (!url.pathname.startsWith('/api/') || relative.startsWith('_') || !existsSync(file)) {
    return res.status(404).json({ error: 'not_found' });
  }

  req.query = Object.fromEntries(url.searchParams);
  req.body = await readBody(req);
  try {
    const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
    await mod.default(req, res);
  } catch (error) {
    console.error(`${req.method} ${url.pathname} crashed:`, error);
    if (!res.headersSent) res.status(500).json({ error: 'server_error', message: error.message });
  }
  console.log(`${req.method} ${url.pathname} → ${res.statusCode}`);
}).listen(PORT, () => console.log(`API functions on http://localhost:${PORT}`));
