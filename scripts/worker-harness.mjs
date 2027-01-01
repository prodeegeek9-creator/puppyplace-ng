// Runs worker.js in plain Node with a made-up database, for scripts/seo-test.mjs.
// Nothing here talks to the internet: fetch() is answered from the rows given.
import { registerHooks } from 'node:module';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const ORIGIN = 'https://puppyplace.ng';
const DB = 'https://db.test';

// wrangler bundles templates/*.html as text; Node needs telling
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('.html')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(readFileSync(fileURLToPath(url), 'utf8'))};` };
  },
});

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json' };
// First path segments that .assetsignore keeps off the site
const HIDDEN = new Set(readFileSync(join(ROOT, '.assetsignore'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean));

function asset(pathname) {
  let rel;
  try { rel = normalize(decodeURIComponent(pathname)).replace(/^\/+/, ''); } catch { return null; }
  if (!rel || rel.startsWith('..') || HIDDEN.has(rel.split('/')[0])) return null;
  const file = join(ROOT, rel);
  if (!existsSync(file) || !statSync(file).isFile()) return null;
  return new Response(readFileSync(file), { headers: { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' } });
}

// The few PostgREST filters the public pages use: column=eq.value, column=neq.value and limit
function rowsFor(tables, url) {
  let rows = tables[url.pathname.split('/').pop()] || [];
  for (const [col, cond] of url.searchParams) {
    const m = /^(eq|neq)\.(.*)$/.exec(cond);
    if (m) rows = rows.filter((r) => (String(r[col]) === m[2]) === (m[1] === 'eq'));
  }
  const limit = Number(url.searchParams.get('limit'));
  return limit ? rows.slice(0, limit) : rows;
}

/** @returns {Promise<{get: (path: string) => Promise<Response>, state: {down: boolean}}>} */
// Cloudflare R2 kept in memory: just the calls worker.js makes
function fakeR2() {
  const files = new Map();
  return {
    async get(key) {
      const f = files.get(key);
      if (!f) return null;
      return { key, uploaded: f.uploaded, customMetadata: f.customMetadata, size: f.text.length, json: async () => JSON.parse(f.text), text: async () => f.text };
    },
    async put(key, body, opts = {}) {
      files.set(key, { text: String(body), uploaded: new Date(), customMetadata: opts.customMetadata || {} });
      return { key, size: String(body).length };
    },
    async list() { return { objects: [...files].map(([key, f]) => ({ key, uploaded: f.uploaded, size: f.text.length })), truncated: false }; },
    async delete(keys) { for (const k of [].concat(keys)) files.delete(k); },
  };
}

export async function startWorker(tables) {
  const state = { down: false };
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
  globalThis.fetch = async (input) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.origin !== DB || state.down) return new Response('unavailable', { status: 503 });
    return Response.json(rowsFor(tables, url));
  };
  const worker = (await import('../worker.js')).default;
  const env = {
    SUPABASE_URL: DB, SUPABASE_ANON: 'anon', SUPABASE_SERVICE_KEY: 'service',
    VIDEOS: fakeR2(),
    ASSETS: { fetch: async (r) => asset(new URL(typeof r === 'string' ? r : r.url).pathname) || new Response('Not found', { status: 404 }) },
  };
  const ctx = { waitUntil: (p) => { Promise.resolve(p).catch(() => {}); }, passThroughOnException() {} };
  const get = async (path) => {
    // Cloudflare serves a file that exists without asking the Worker, except
    // for wrangler.jsonc → run_worker_first
    const { pathname } = new URL(path, ORIGIN);
    const file = pathname === '/index.html' ? null : asset(pathname);
    return file || worker.fetch(new Request(new URL(path, ORIGIN)), env, ctx);
  };
  return { get, state };
}
