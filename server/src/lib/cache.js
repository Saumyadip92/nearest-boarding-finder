// Server-side response cache.
// Now supporting Redis for distributed caching, falling back to LRU cache.

import { LRUCache } from "lru-cache";
import { createClient } from "redis";

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Fallback LRU Cache
const lru = new LRUCache({
  max: 5000,              // at most 5000 route/date entries
  ttl: DEFAULT_TTL_MS,    // entries expire after 5 min by default
  ttlAutopurge: true,     // actively sweep expired entries
});

// Redis setup
const redisUrl = process.env.REDIS_URL || null;
let redisClient = null;
let useRedis = false;

if (redisUrl) {
  redisClient = createClient({ url: redisUrl });
  redisClient.on('error', (err) => console.error('[cache] Redis Error:', err.message));
  redisClient.connect().then(() => {
    console.log('[cache] Connected to Redis at', redisUrl);
    useRedis = true;
  }).catch(err => {
    console.error('[cache] Failed to connect to Redis. Falling back to LRU.', err.message);
    useRedis = false;
  });
}

export function makeCacheKey({ provider, source, destination, travelDate }) {
  return `${provider}|${source}|${destination}|${travelDate}`;
}

export async function readCache(key) {
  if (useRedis && redisClient) {
    try {
      const raw = await redisClient.get(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return { value: parsed.value, ageMs: Date.now() - parsed.storedAt };
    } catch (error) {
      console.error('[cache] Redis read error, falling back to LRU', error.message);
      // We don't disable Redis permanently on one error, just fallback for this request
    }
  }
  
  const entry = lru.get(key);
  if (!entry) return null;
  return { value: entry.value, ageMs: Date.now() - entry.storedAt };
}

export async function writeCache(key, value, ttlMs = DEFAULT_TTL_MS) {
  const payload = { value, storedAt: Date.now() };
  
  if (useRedis && redisClient) {
    try {
      await redisClient.set(key, JSON.stringify(payload), {
        PX: ttlMs
      });
      return;
    } catch (error) {
      console.error('[cache] Redis write error, falling back to LRU', error.message);
    }
  }

  lru.set(key, payload, { ttl: ttlMs });
}

export async function clearCache() {
  if (useRedis && redisClient) {
    try {
      await redisClient.flushDb();
      return;
    } catch (error) {
      console.error('[cache] Redis clear error', error.message);
    }
  }
  lru.clear();
}

export async function cacheStats() {
  if (useRedis && redisClient) {
    try {
      const info = await redisClient.info('memory');
      return { size: "Redis Managed", type: "redis" };
    } catch (e) {}
  }
  return { size: lru.size, max: lru.max, type: "lru" };
}

export const CACHE_DEFAULT_TTL_MS = DEFAULT_TTL_MS;
