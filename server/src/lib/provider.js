// Provider layer — the only place that knows about ConfirmTkt.
//
// This is the "provider pattern": the search engine asks for trains from a
// source to a destination on a date, and doesn't care HOW we get them.
// Swap ConfirmTkt for IRCTC, RailYatri, or a paid API by editing only this
// file. In an interview: "The provider abstraction isolates the external
// dependency, so the core algorithm never changes when the data source does."
//
// Runs server-side, so:
// - No CORS. The browser's same-origin policy doesn't apply to servers.
// - The external endpoint stays hidden behind our own /api/search.
// - One shared cache serves every user.

import { getStationByCode } from "../db.js";
import {
  CACHE_DEFAULT_TTL_MS,
  makeCacheKey,
  readCache,
  writeCache,
} from "./cache.js";

const LIVE_HOST = "https://cttrainsapi.confirmtkt.com";

export function toConfirmTktDate(yyyyMmDd) {
  const [yyyy, mm, dd] = yyyyMmDd.split("-");
  return `${dd}-${mm}-${yyyy}`;
}

export async function fetchStationTrains({
  provider,
  source,
  destination,
  travelDate,
  signal,
  cacheTtlMs = CACHE_DEFAULT_TTL_MS,
  forceFresh = false,
}) {
  const cacheKey = makeCacheKey({
    provider,
    source: source.code,
    destination: destination.code,
    travelDate,
  });

  if (!forceFresh) {
    const hit = await readCache(cacheKey);
    if (hit) {
      return {
        trains: hit.value.trains,
        nearbyTrains: hit.value.nearbyTrains,
        fromCache: true,
        ageMs: hit.ageMs,
      };
    }
  }

  const fresh =
    provider === "demo"
      ? demoStationResponse({ source, destination, travelDate })
      : await fetchLiveStationResponse({ source, destination, travelDate, signal });

  await writeCache(
    cacheKey,
    { trains: fresh.trains, nearbyTrains: fresh.nearbyTrains },
    cacheTtlMs,
  );

  return {
    trains: fresh.trains,
    nearbyTrains: fresh.nearbyTrains,
    fromCache: false,
    ageMs: 0,
  };
}

async function fetchLiveStationResponse({ source, destination, travelDate, signal }) {
  const params = new URLSearchParams({
    sourceStationCode: source.code,
    destinationStationCode: destination.code,
    addAvailabilityCache: "true",
    excludeMultiTicketAlternates: "true",
    excludeBoostAlternates: "true",
    sortBy: "DEFAULT",
    dateOfJourney: toConfirmTktDate(travelDate),
    enableNearby: "false",
    enableTG: "false",
    tGPlan: "",
    showTGPrediction: "false",
    tgColor: "DEFAULT",
    showPredictionGlobal: "false",
    showNewAlternates: "false",
    showNewAltText: "false",
    quota: "GN",
  });

  const response = await fetch(`${LIVE_HOST}/api/v1/trains/search?${params}`, {
    signal,
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Live source returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  return {
    trains: payload?.data?.trainList || [],
    nearbyTrains: payload?.data?.nearbyTrains || [],
  };
}

function demoStationResponse({ source, destination }) {
  const station = getStationByCode(source.code) || source;
  return {
    trains: buildDemoTrains(station, destination),
    nearbyTrains: [],
  };
}

function buildDemoTrains(source, destination) {
  const empty = new Set(["DLI", "DEE", "ANVT", "GZB", "FDB", "BVH"]);
  if (empty.has(source.code)) return [];

  const lowWlStations = new Set(["PWL", "KSV"]);
  const racStations = new Set(["NZM", "MTJ"]);
  const confirmedStations = new Set(["AGC", "GWL", "JHS"]);

  if (confirmedStations.has(source.code)) {
    return [demoTrain({ source, destination, trainNumber: "12626", trainName: "Kerala Express", status: "AVAILABLE 12" })];
  }
  if (racStations.has(source.code)) {
    return [demoTrain({ source, destination, trainNumber: "12618", trainName: "Mangala Lakshadweep Express", status: "RAC 4" })];
  }
  if (lowWlStations.has(source.code)) {
    return [demoTrain({ source, destination, trainNumber: "22654", trainName: "Nizamuddin TVC SF Express", status: "WL 7" })];
  }
  return [demoTrain({ source, destination, trainNumber: "16318", trainName: "Himsagar Express", status: "WL 42" })];
}

function demoTrain({ source, destination, trainNumber, trainName, status }) {
  return {
    trainNumber,
    trainName,
    departureTime: "05:35",
    duration: 2940,
    fromStnCode: source.code,
    fromStnName: source.name,
    toStnCode: destination.code,
    toStnName: destination.name,
    availabilityCache: {
      SL: {
        trainNo: trainNumber,
        source: source.code,
        destination: destination.code,
        travelClass: "SL",
        quota: "GN",
        availability: status,
        availabilityDisplayName: status,
        date: new Date().toISOString(),
      },
      "3A": {
        trainNo: trainNumber,
        source: source.code,
        destination: destination.code,
        travelClass: "3A",
        quota: "GN",
        availability: status.replace("AVAILABLE 12", "WL 14").replace("RAC 4", "WL 11"),
        availabilityDisplayName: status.replace("AVAILABLE 12", "WL 14").replace("RAC 4", "WL 11"),
        date: new Date().toISOString(),
      },
    },
  };
}
