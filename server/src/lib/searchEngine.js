// The nearest-first search algorithm, server side.
//
// This is the same logic that lived in the frontend, with one key change:
// instead of many separate callbacks (onLog, onProgress, onReports...),
// everything funnels through a single `emit(event)` function. The SSE route
// turns each emitted event into one streamed message. This keeps the engine
// transport-agnostic — it doesn't know or care that the events become SSE.
//
// Event shapes emitted:
//   { type: "start",     total, travelClass, travelDate }
//   { type: "log",       level, text }
//   { type: "progress",  current, total, label }
//   { type: "report",    report }
//   { type: "fallbacks", rac, lowWl }
//   { type: "cache",     hits, misses }
//   { type: "done",      result, reports, fallbacks, cacheStats, abortedReason }

import { fetchStationTrains } from "./provider.js";
import { angleDiff, getBearing, haversineKm } from "./geo.js";
import { getAllStations, getStationByCode } from "../db.js";
import { getBoardingStationScore, isLikelyBoardingStation } from "./majorStations.js";

const CLUSTER_RADIUS_KM = 25;

// How much extra travel (vs the direct origin->destination distance) we
// tolerate when going *via* a candidate boarding station. A station is only a
// sensible place to board if detouring through it doesn't blow up the trip.
//
//   detour = (origin->station + station->destination) / (origin->destination)
//
// detour ~1.0  => station is basically on the straight line, always fine
// detour  1.3  => 30% longer via this station, still reasonable
// detour  1.6  => big backtrack (e.g. New Jalpaiguri for a Delhi->Chennai
//                 trip), reject it
const MAX_DETOUR = { strict: 1.5, corridor: 1.2 };

export function buildCandidates({ userLocation, destination, mode, maxStations }) {
  const stations = getAllStations();

  const distanceToDestination = haversineKm(
    userLocation.lat,
    userLocation.lng,
    destination.lat,
    destination.lng,
  );
  const bearingToDestination = getBearing(
    userLocation.lat,
    userLocation.lng,
    destination.lat,
    destination.lng,
  );

  const maxDetour = MAX_DETOUR[mode] ?? MAX_DETOUR.strict;

  const filtered = stations
    .filter((station) => station.code !== destination.code && isLikelyBoardingStation(station))
    .map((station) => {
      const km = haversineKm(userLocation.lat, userLocation.lng, station.lat, station.lng);
      const bearing = getBearing(userLocation.lat, userLocation.lng, station.lat, station.lng);
      const angle = angleDiff(bearingToDestination, bearing);
      const stationToDestKm = haversineKm(station.lat, station.lng, destination.lat, destination.lng);
      // Guard against divide-by-zero when the user is essentially at the
      // destination already.
      const detour = distanceToDestination > 0
        ? (km + stationToDestKm) / distanceToDestination
        : 1;
      const boardingScore = getBoardingStationScore(station);
      return { ...station, km, bearing, angle, stationToDestKm, detour, boardingScore };
    })
    .filter((station) => {
      // Primary gate: boarding here must not turn the trip into a big
      // backtrack. This single rule kills off-route stations like NJP for a
      // Delhi->Chennai search, in every mode.
      if (station.detour > maxDetour) return false;
      // The station must also actually be closer to the destination than the
      // origin is (no boarding "behind" the start).
      if (station.stationToDestKm >= distanceToDestination) return false;
      // Corridor mode additionally prunes wide-angle far stations for speed.
      if (mode === "corridor" && station.km > 250 && station.angle > 90) return false;
      return true;
    })
    .sort((a, b) => a.km - b.km || b.boardingScore - a.boardingScore)
    .slice(0, maxStations);

  return assignClusters(filtered);
}

function assignClusters(candidates) {
  const clusters = [];
  return candidates.map((station) => {
    let assigned = null;
    for (const cluster of clusters) {
      const distance = haversineKm(station.lat, station.lng, cluster.anchor.lat, cluster.anchor.lng);
      if (distance <= CLUSTER_RADIUS_KM) {
        assigned = cluster;
        break;
      }
    }
    if (!assigned) {
      assigned = { id: `c${clusters.length}`, anchor: station, label: station.state || station.name };
      clusters.push(assigned);
    }
    return { ...station, clusterId: assigned.id, clusterLabel: assigned.label };
  });
}

export async function runNearestSearch({
  destination,
  travelDate,
  travelClass,
  provider,
  userLocation,
  candidateMode = "strict",
  maxStations = 80,
  lowWlLimit = 10,
  delayMs = 450,
  allowNearbyDestination = true,
  cacheTtlMs,
  forceFresh = false,
  clusterSkipThreshold = 3,
  signal,
  emit,
}) {
  const candidates = buildCandidates({
    userLocation,
    destination,
    mode: candidateMode,
    maxStations,
  });

  const reports = [];
  const fallbacks = { rac: null, lowWl: null };
  const cacheCounters = { hits: 0, misses: 0 };
  const clusterMisses = new Map();
  const skippedClusters = new Set();
  const skipEnabled = Number.isFinite(clusterSkipThreshold) && clusterSkipThreshold > 0;
  let consecutiveErrors = 0;
  const ERROR_BUDGET = 5;

  emit({ type: "start", total: candidates.length, travelClass, travelDate });
  emit({
    type: "log",
    level: "info",
    text: `Scan started: ${candidates.length} practical boarding candidates, ${travelClass}, ${travelDate}.`,
  });

  for (let index = 0; index < candidates.length; index += 1) {
    if (signal?.aborted) {
      return finish({ result: null, abortedReason: "client-disconnect" });
    }
    const station = candidates[index];

    if (skipEnabled && skippedClusters.has(station.clusterId)) {
      const skippedReport = {
        station,
        outcome: "cluster-skipped",
        bestStatus: { kind: "none", label: "Cluster skipped" },
      };
      reports.push(skippedReport);
      emit({ type: "report", report: skippedReport });
      emit({
        type: "progress",
        current: index + 1,
        total: candidates.length,
        label: `Skipped ${station.name} (cluster ${station.clusterLabel})`,
      });
      continue;
    }

    emit({
      type: "progress",
      current: index + 1,
      total: candidates.length,
      label: `${station.name} · ${station.km} km`,
    });
    emit({
      type: "log",
      level: "checking",
      text: `[${index + 1}/${candidates.length}] ${station.name} (${station.code}) - ${station.km} km away`,
    });

    let report;
    let usedCache = false;
    try {
      const response = await fetchStationTrains({
        provider,
        source: station,
        destination,
        travelDate,
        signal,
        cacheTtlMs,
        forceFresh,
      });
      usedCache = Boolean(response.fromCache);

      if (usedCache) {
        cacheCounters.hits += 1;
        emit({ type: "log", level: "cache", text: `   -> cache hit (${formatAge(response.ageMs)} old)` });
      } else {
        cacheCounters.misses += 1;
      }
      emit({ type: "cache", hits: cacheCounters.hits, misses: cacheCounters.misses });

      report = evaluateStation({
        station,
        destination,
        travelClass,
        lowWlLimit,
        allowNearbyDestination,
        trains: response.trains,
      });

      consecutiveErrors = 0;
      reports.push(report);
      emit({ type: "report", report });

      if (report.outcome === "empty") {
        emit({ type: "log", level: "empty", text: "   -> No trains returned for this leg." });
      } else if (report.outcome === "no-source-match") {
        emit({ type: "log", level: "empty", text: `   -> Trains returned but none board exactly at ${station.code}.` });
      } else if (report.outcome === "no-class") {
        emit({ type: "log", level: "empty", text: `   -> Trains found, but no ${travelClass} availability for exact-source trains.` });
      } else {
        emit({
          type: "log",
          level: logLevelForStatus(report.bestStatus),
          text: `   -> ${report.train.trainName} (#${report.train.trainNumber}): ${report.bestStatus.label}`,
        });
      }

      if (report.bestStatus?.kind === "confirmed") {
        const checkedBefore = reports.filter((r) => r !== report && r.outcome !== "cluster-skipped").length;
        const result = {
          kind: "confirmed",
          station,
          train: report.train,
          status: report.bestStatus,
          checkedBefore,
        };
        emit({
          type: "log",
          level: "found",
          text: `   -> MATCH: confirmed ticket at ${station.name}. ${checkedBefore} closer practical boarding station(s) checked failed confirmed.`,
        });
        return finish({ result });
      }

      if (report.bestStatus?.kind === "rac" && !fallbacks.rac) {
        fallbacks.rac = { kind: "rac", station, train: report.train, status: report.bestStatus };
        emit({ type: "log", level: "rac", text: `   -> Saved RAC fallback: ${station.code} ${report.bestStatus.label}` });
      }
      if (report.bestStatus?.kind === "low-wl" && !fallbacks.lowWl) {
        fallbacks.lowWl = { kind: "low-wl", station, train: report.train, status: report.bestStatus };
        emit({ type: "log", level: "lowwl", text: `   -> Saved low-WL fallback: ${station.code} ${report.bestStatus.label}` });
      }
      emit({ type: "fallbacks", rac: fallbacks.rac, lowWl: fallbacks.lowWl });

      if (skipEnabled) {
        const negative =
          report.outcome === "empty" ||
          report.outcome === "no-source-match" ||
          report.outcome === "no-class" ||
          report.outcome === "unavailable" ||
          report.outcome === "waitlist";
        if (negative) {
          const next = (clusterMisses.get(station.clusterId) || 0) + 1;
          clusterMisses.set(station.clusterId, next);
          if (next >= clusterSkipThreshold) {
            skippedClusters.add(station.clusterId);
            emit({
              type: "log",
              level: "warn",
              text: `   -> Cluster "${station.clusterLabel}" produced ${next} dead checks. Skipping the rest of this cluster.`,
            });
          }
        } else {
          clusterMisses.set(station.clusterId, 0);
        }
      }
    } catch (error) {
      report = {
        station,
        outcome: "error",
        error: error.message,
        bestStatus: { kind: "none", label: "API error" },
      };
      reports.push(report);
      emit({ type: "report", report });
      emit({ type: "log", level: "error", text: `   -> ${error.message}` });
      consecutiveErrors += 1;
      if (consecutiveErrors >= ERROR_BUDGET) {
        emit({
          type: "log",
          level: "error",
          text: `Aborting scan: ${consecutiveErrors} consecutive upstream failures.`,
        });
        return finish({ result: null, abortedReason: "upstream-errors" });
      }
      if (error.message.includes("429")) {
        await sleep(3000, signal);
      }
    }

    if (!usedCache) {
      await sleep(delayMs, signal);
    }
  }

  if (fallbacks.rac) {
    emit({ type: "log", level: "rac", text: `No confirmed tickets. Returning nearest RAC: ${fallbacks.rac.station.name}.` });
    return finish({ result: fallbacks.rac });
  }
  if (fallbacks.lowWl) {
    emit({ type: "log", level: "lowwl", text: `No confirmed/RAC. Returning nearest WL <= ${lowWlLimit}: ${fallbacks.lowWl.station.name}.` });
    return finish({ result: fallbacks.lowWl });
  }

  emit({ type: "log", level: "warn", text: `No confirmed, RAC, or WL <= ${lowWlLimit} option found.` });
  return finish({ result: null });

  function finish({ result, abortedReason }) {
    const payload = {
      result,
      reports,
      fallbacks,
      cacheStats: cacheCounters,
      abortedReason: abortedReason || null,
    };
    emit({ type: "done", ...payload });
    return payload;
  }
}

function evaluateStation({ station, destination, travelClass, lowWlLimit, allowNearbyDestination, trains }) {
  if (!trains || trains.length === 0) {
    return { station, outcome: "empty", trainCount: 0, bestStatus: { kind: "none", label: "No trains" } };
  }

  const exactTrains = trains.filter((train) =>
    isExactBoardingTrain({ train, station, destination, allowNearbyDestination }),
  );

  if (!exactTrains.length) {
    return { station, outcome: "no-source-match", trainCount: 0, bestStatus: { kind: "none", label: "No exact-source trains" } };
  }

  const options = exactTrains
    .map((train) => ({ train, status: parseTrainStatus(train, travelClass, lowWlLimit) }))
    .filter((option) => option.status.kind !== "missing");

  if (!options.length) {
    return { station, outcome: "no-class", trainCount: exactTrains.length, bestStatus: { kind: "none", label: "No class data" } };
  }

  options.sort(compareStatusOptions);
  const best = options[0];
  return {
    station,
    outcome: best.status.kind,
    trainCount: exactTrains.length,
    train: best.train,
    bestStatus: best.status,
    allStatuses: options.map((option) => option.status),
  };
}

function isExactBoardingTrain({ train, station, destination, allowNearbyDestination }) {
  const availability = train?.availabilityCache;
  const sample = availability ? Object.values(availability)[0] : null;
  const sourceCode = sample?.source || train.fromStnCode;
  const destinationCode = sample?.destination || train.toStnCode;

  if (sourceCode !== station.code) return false;
  if (destinationCode === destination.code) return true;
  if (!allowNearbyDestination) return false;

  const actualDestination = getStationByCode(destinationCode);
  if (!actualDestination) return false;
  const terminalDistance = haversineKm(destination.lat, destination.lng, actualDestination.lat, actualDestination.lng);
  return terminalDistance <= 35;
}

function parseTrainStatus(train, travelClass, lowWlLimit) {
  const availability = train?.availabilityCache?.[travelClass];
  if (!availability) return { kind: "missing", label: "No class data" };

  const raw = [
    availability.availabilityDisplayName,
    availability.availability,
    availability.currentStatus,
    availability.current_status,
    availability.status,
  ]
    .filter(Boolean)
    .join(" | ");

  const label = availability.availabilityDisplayName || availability.availability || "Unknown";
  const normalized = raw.toUpperCase().replace(/\s+/g, " ").trim();

  if (/^(AVAILABLE|AVL|CURR_AVBL|AVBL)\b/.test(normalized)) {
    return { kind: "confirmed", rank: 3, label, raw, trainNo: availability.trainNo, source: availability.source, destination: availability.destination };
  }

  const rac = normalized.match(/RAC\s*[-/]?\s*(\d+)/);
  if (rac) {
    return { kind: "rac", rank: 2, number: Number(rac[1]), label, raw, trainNo: availability.trainNo, source: availability.source, destination: availability.destination };
  }

  const wlMatches = [...normalized.matchAll(/(?:GNWL|PQWL|RLWL|TQWL|WL)\s*[-/]?\s*(\d+)/g)];
  if (wlMatches.length) {
    const wl = Number(wlMatches[wlMatches.length - 1][1]);
    return {
      kind: wl <= lowWlLimit ? "low-wl" : "waitlist",
      rank: wl <= lowWlLimit ? 1 : 0,
      number: wl,
      label, raw, trainNo: availability.trainNo, source: availability.source, destination: availability.destination,
    };
  }

  return { kind: "unavailable", rank: 0, label, raw, trainNo: availability.trainNo, source: availability.source, destination: availability.destination };
}

function compareStatusOptions(a, b) {
  if (b.status.rank !== a.status.rank) return b.status.rank - a.status.rank;
  if (a.status.number && b.status.number) return a.status.number - b.status.number;
  return String(a.train.departureTime || "").localeCompare(String(b.train.departureTime || ""));
}

function logLevelForStatus(status) {
  if (status.kind === "confirmed") return "found";
  if (status.kind === "rac") return "rac";
  if (status.kind === "low-wl") return "lowwl";
  if (status.kind === "waitlist") return "waitlisted";
  return "empty";
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timeout = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(timeout); resolve(); }, { once: true });
  });
}

function formatAge(ms) {
  if (!ms || ms < 1000) return "fresh";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.round(minutes / 60)}h`;
}
