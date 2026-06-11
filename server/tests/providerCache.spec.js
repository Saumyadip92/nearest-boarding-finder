import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearCache,
  makeCacheKey,
  readCache,
  writeCache,
} from "../src/lib/cache.js";
import { fetchStationTrains } from "../src/lib/provider.js";
import { getStationByCode, initDb } from "../src/db.js";

describe("provider cache behavior", () => {
  beforeAll(async () => {
    await initDb();
  });

  beforeEach(async () => {
    await clearCache();
  });

  it("keeps travel class out of the cache key because provider responses are class-wise", () => {
    const base = {
      provider: "demo",
      source: "NDLS",
      destination: "ERS",
      travelDate: "2026-10-10",
    };

    expect(makeCacheKey({ ...base, travelClass: "SL" })).toBe(
      makeCacheKey({ ...base, travelClass: "3A" }),
    );
  });

  it("forceFresh bypasses an existing cached provider response", async () => {
    const source = getStationByCode("NDLS");
    const destination = getStationByCode("ERS");
    const request = {
      provider: "demo",
      source,
      destination,
      travelDate: "2026-10-11",
      cacheTtlMs: 60_000,
    };

    const first = await fetchStationTrains(request);
    const cached = await fetchStationTrains(request);
    const fresh = await fetchStationTrains({ ...request, forceFresh: true });

    expect(first.fromCache).toBe(false);
    expect(cached.fromCache).toBe(true);
    expect(fresh.fromCache).toBe(false);
  });

  it("can read and write cache entries when Redis is not configured", async () => {
    await writeCache("test:lru-fallback", { ok: true }, 60_000);
    const hit = await readCache("test:lru-fallback");

    expect(hit.value).toEqual({ ok: true });
    expect(hit.ageMs).toBeGreaterThanOrEqual(0);
  });
});
