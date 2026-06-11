import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { TrainFront } from "lucide-react";
import { runSearch, searchStations, getStationByCode } from "./api.js";
import { ResultPanel } from "./components/ResultPanel.jsx";
import { SearchPanel } from "./components/SearchPanel.jsx";
import { SetupPanel } from "./components/SetupPanel.jsx";
import { MapPanel } from "./components/MapPanel.jsx";
import "./index.css";

const PREFS_KEY = "nbf.prefs.v1";

const today = () => formatLocalDate(new Date());

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return formatLocalDate(d);
}

function formatLocalDate(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function loadPrefs() {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePrefs(prefs) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Local storage can fail in private browsing or locked-down environments.
  }
}

function App() {
  const initialPrefs = useMemo(() => loadPrefs() || {}, []);
  const [destination, setDestination] = useState(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [travelDate, setTravelDate] = useState(() => {
    if (initialPrefs.travelDate && initialPrefs.travelDate >= today()) return initialPrefs.travelDate;
    return tomorrow();
  });
  const [travelClass, setTravelClass] = useState(initialPrefs.travelClass || "SL");
  const [provider, setProvider] = useState(initialPrefs.provider || "live");
  const [candidateMode, setCandidateMode] = useState(initialPrefs.candidateMode || "strict");
  const [maxStations, setMaxStations] = useState(initialPrefs.maxStations || 80);
  const [lowWlLimit, setLowWlLimit] = useState(initialPrefs.lowWlLimit || 10);
  const [delayMs, setDelayMs] = useState(initialPrefs.delayMs ?? 450);
  const [allowNearbyDestination, setAllowNearbyDestination] = useState(
    initialPrefs.allowNearbyDestination ?? true,
  );
  const [clusterSkipThreshold, setClusterSkipThreshold] = useState(
    initialPrefs.clusterSkipThreshold ?? 3,
  );
  const [location, setLocation] = useState(initialPrefs.location || null);
  const [locationLabel, setLocationLabel] = useState(initialPrefs.locationLabel || "");
  const [originQuery, setOriginQuery] = useState("");
  const [originMatches, setOriginMatches] = useState([]);
  const [locationError, setLocationError] = useState("");
  const [isDetecting, setIsDetecting] = useState(false);
  const [screen, setScreen] = useState("setup");
  const [logs, setLogs] = useState([]);
  const [progress, setProgress] = useState({ current: 0, total: 0, label: "Idle" });
  const [reports, setReports] = useState([]);
  const [result, setResult] = useState(null);
  const [fallbacks, setFallbacks] = useState({ rac: null, lowWl: null });
  const [isRunning, setIsRunning] = useState(false);
  const [cacheCounters, setCacheCounters] = useState({ hits: 0, misses: 0 });
  const [abortedReason, setAbortedReason] = useState(null);
  const [lastSearchParams, setLastSearchParams] = useState(null);
  const abortRef = useRef(null);
  const logRef = useRef(null);

  useEffect(() => {
    if (!initialPrefs.destinationCode) return;
    getStationByCode(initialPrefs.destinationCode).then((station) => {
      if (station) {
        setDestination(station);
        setQuery(station.name);
      }
    });
  }, [initialPrefs.destinationCode]);

  useEffect(() => {
    if (destination || query.trim().length < 2) {
      setMatches([]);
      return undefined;
    }
    const handle = setTimeout(() => {
      searchStations(query)
        .then(setMatches)
        .catch(() => setMatches([]));
    }, 200);
    return () => clearTimeout(handle);
  }, [query, destination]);

  useEffect(() => {
    if (originQuery.trim().length < 2) {
      setOriginMatches([]);
      return undefined;
    }
    const handle = setTimeout(() => {
      searchStations(originQuery)
        .then(setOriginMatches)
        .catch(() => setOriginMatches([]));
    }, 200);
    return () => clearTimeout(handle);
  }, [originQuery]);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    savePrefs({
      destinationCode: destination?.code || null,
      travelDate,
      travelClass,
      provider,
      candidateMode,
      maxStations,
      lowWlLimit,
      delayMs,
      allowNearbyDestination,
      clusterSkipThreshold,
      location,
      locationLabel,
    });
  }, [
    destination,
    travelDate,
    travelClass,
    provider,
    candidateMode,
    maxStations,
    lowWlLimit,
    delayMs,
    allowNearbyDestination,
    clusterSkipThreshold,
    location,
    locationLabel,
  ]);

  const canSearch = Boolean(destination && location && travelDate && !isRunning);
  const missing = [
    !destination ? "select destination" : null,
    !location ? "detect location" : null,
    !travelDate ? "choose date" : null,
  ].filter(Boolean);

  function addLog(entry) {
    setLogs((prev) => [...prev, { id: crypto.randomUUID(), ...entry }]);
  }

  function detectLocation() {
    setIsDetecting(true);
    setLocationError("");

    if (!navigator.geolocation) {
      setLocationError("Geolocation is not available in this browser.");
      setIsDetecting(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setLocationLabel("Your GPS location");
        setIsDetecting(false);
      },
      () => {
        setLocationError("Location access denied. Allow location in browser settings or pick a start station.");
        setIsDetecting(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }

  function useStationAsOrigin(station) {
    setLocation({ lat: station.lat, lng: station.lng });
    setLocationLabel(`${station.name} (${station.code})`);
    setOriginQuery("");
    setOriginMatches([]);
    setLocationError("");
  }

  function clearLocation() {
    setLocation(null);
    setLocationLabel("");
  }

  function handleEvent(event) {
    switch (event.type) {
      case "start":
        setProgress({ current: 0, total: event.total, label: "Scanning" });
        break;
      case "progress":
        setProgress({ current: event.current, total: event.total, label: event.label });
        break;
      case "log":
        addLog({ type: event.level, text: event.text });
        break;
      case "report":
        setReports((prev) => [...prev, event.report]);
        break;
      case "fallbacks":
        setFallbacks({ rac: event.rac, lowWl: event.lowWl });
        break;
      case "cache":
        setCacheCounters({ hits: event.hits, misses: event.misses });
        break;
      case "done":
        setResult(event.result);
        setFallbacks(event.fallbacks || { rac: null, lowWl: null });
        setAbortedReason(event.abortedReason || null);
        if (event.abortedReason === "upstream-errors" || event.abortedReason === "server-error") {
          setScreen("not-found");
        } else {
          setScreen(event.result ? "result" : "not-found");
        }
        break;
      default:
        break;
    }
  }

  async function startSearch() {
    if (!canSearch) return;

    const abortController = new AbortController();
    abortRef.current = abortController;
    setScreen("searching");
    setLogs([]);
    setReports([]);
    setResult(null);
    setFallbacks({ rac: null, lowWl: null });
    setAbortedReason(null);
    setProgress({ current: 0, total: 0, label: "Preparing" });
    setCacheCounters({ hits: 0, misses: 0 });
    setIsRunning(true);

    const params = {
      destination: destination.code,
      date: travelDate,
      travelClass,
      location,
      provider,
      options: {
        candidateMode,
        maxStations,
        lowWlLimit,
        delayMs,
        allowNearbyDestination,
        clusterSkipThreshold,
      },
    };
    setLastSearchParams({
      destination,
      travelDate,
      travelClass,
      location,
      locationLabel,
      provider,
      candidateMode,
      maxStations,
      lowWlLimit,
      delayMs,
      allowNearbyDestination,
      clusterSkipThreshold,
    });

    try {
      await runSearch(params, handleEvent, abortController.signal);
    } catch (error) {
      if (error.name === "AbortError") {
        addLog({ type: "warn", text: "Scan stopped by user." });
        setScreen("stopped");
      } else {
        addLog({ type: "error", text: `Scan failed: ${error.message}` });
        setScreen("not-found");
      }
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  }

  function stopSearch() {
    abortRef.current?.abort();
  }

  function resetForNewSearch() {
    setScreen("setup");
    setResult(null);
    setReports([]);
    setLogs([]);
    setFallbacks({ rac: null, lowWl: null });
    setAbortedReason(null);
    setProgress({ current: 0, total: 0, label: "Idle" });
  }

  return (
    <main className="mx-auto w-full max-w-[1440px] p-3 md:p-[18px]">
      <header className="mb-4 flex items-center justify-between gap-4 max-md:items-start max-md:flex-col">
        <div className="flex items-center gap-3">
          <div
            className="grid h-[42px] w-[42px] place-items-center rounded-lg border border-[#f5a524]/50 bg-[#17130c] text-[#f5a524]"
            aria-hidden="true"
          >
            <TrainFront size={22} />
          </div>
          <div>
            <h1 className="m-0 text-[22px] font-bold leading-tight tracking-normal text-[#f1f3f5] max-md:text-xl">
              Nearest Boarding Finder
            </h1>
            <p className="mt-1 text-sm text-[#a6adba]">
              Closest practical boarding station first. Confirmed first. RAC and low-WL only if confirmed fails.
            </p>
          </div>
        </div>

        <div className="flex min-h-[34px] items-center gap-2 rounded-lg border border-[#30343d] bg-[#181a20]/80 px-3 text-sm text-[#a6adba]">
          <span className="h-2 w-2 rounded-full bg-[#30d158] shadow-[0_0_0_5px_rgba(48,209,88,0.11)]" />
          <span>{provider === "live" ? "Live source via API" : "Demo provider"}</span>
        </div>
      </header>

      <section className="grid grid-cols-[minmax(300px,360px)_minmax(420px,1fr)_minmax(300px,380px)] items-start gap-3.5 max-[1180px]:grid-cols-[340px_minmax(0,1fr)] max-[760px]:grid-cols-1">
        <SetupPanel
          destination={destination}
          setDestination={setDestination}
          query={query}
          setQuery={setQuery}
          matches={matches}
          travelDate={travelDate}
          setTravelDate={setTravelDate}
          travelClass={travelClass}
          setTravelClass={setTravelClass}
          provider={provider}
          setProvider={setProvider}
          candidateMode={candidateMode}
          setCandidateMode={setCandidateMode}
          maxStations={maxStations}
          setMaxStations={setMaxStations}
          lowWlLimit={lowWlLimit}
          setLowWlLimit={setLowWlLimit}
          delayMs={delayMs}
          setDelayMs={setDelayMs}
          allowNearbyDestination={allowNearbyDestination}
          setAllowNearbyDestination={setAllowNearbyDestination}
          clusterSkipThreshold={clusterSkipThreshold}
          setClusterSkipThreshold={setClusterSkipThreshold}
          location={location}
          locationLabel={locationLabel}
          originQuery={originQuery}
          setOriginQuery={setOriginQuery}
          originMatches={originMatches}
          useStationAsOrigin={useStationAsOrigin}
          clearLocation={clearLocation}
          locationError={locationError}
          isDetecting={isDetecting}
          detectLocation={detectLocation}
          canSearch={canSearch}
          missing={missing}
          startSearch={startSearch}
          screen={screen}
          today={today()}
        />

        <SearchPanel
          screen={screen}
          progress={progress}
          logs={logs}
          logRef={logRef}
          reports={reports}
          result={result}
          fallbacks={fallbacks}
          stopSearch={stopSearch}
          isRunning={isRunning}
          destination={destination}
          travelDate={travelDate}
          travelClass={travelClass}
          lowWlLimit={lowWlLimit}
          cacheCounters={cacheCounters}
        />

        <div className="max-[1180px]:col-span-full max-[760px]:col-span-1">
          <ResultPanel
            screen={screen}
            result={result}
            reports={reports}
            fallbacks={fallbacks}
            destination={destination}
            travelClass={travelClass}
            travelDate={travelDate}
            lowWlLimit={lowWlLimit}
            cacheCounters={cacheCounters}
            abortedReason={abortedReason}
            searchParams={lastSearchParams}
            resetForNewSearch={resetForNewSearch}
          />
        </div>

        <div className="col-span-3 max-[1180px]:col-span-full max-[760px]:col-span-1">
          <MapPanel
            location={location}
            destination={destination}
            reports={reports}
          />
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
