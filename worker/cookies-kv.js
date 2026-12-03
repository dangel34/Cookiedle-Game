import INITIAL_COOKIES from '../data/cookies.json';

const KV_KEY = 'cookies';
// Matches the KV cacheTtl so admin edits reach every isolate within about a minute,
// instead of living isolates serving their first-read copy indefinitely.
const MEMORY_TTL_MS = 60 * 1000;
let _cache = null;
let _cachedAt = 0;

export async function getCookies(env) {
  if (_cache && Date.now() - _cachedAt < MEMORY_TTL_MS) return _cache;
  if (!env.COOKIEDLE_KV) return INITIAL_COOKIES;
  try {
    const raw = await env.COOKIEDLE_KV.get(KV_KEY, { cacheTtl: 60 });
    _cache = raw ? JSON.parse(raw) : INITIAL_COOKIES;
    _cachedAt = Date.now();
  } catch {
    // Transient KV failure: serve the last good copy (or the bundled list) without caching
    // the fallback, so the next request retries KV.
    return _cache || INITIAL_COOKIES;
  }
  return _cache;
}

export async function saveCookies(env, cookies) {
  if (!env.COOKIEDLE_KV) throw new Error('COOKIEDLE_KV binding is not configured');
  await env.COOKIEDLE_KV.put(KV_KEY, JSON.stringify(cookies));
  _cache = cookies;
  _cachedAt = Date.now();
}
