import {
  CheckCircle2,
  LocateFixed,
  MapPin,
  Play,
  RefreshCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { CLASSES, PROVIDERS } from "../constants.js";

const panelClass =
  "rounded-lg border border-[#30343d] bg-[#181a20]/95 p-4 shadow-[0_18px_60px_rgba(0,0,0,0.24)]";
const fieldClass = "grid min-w-0 gap-2";
const labelClass = "text-xs font-bold text-[#a6adba]";
const controlClass =
  "min-h-[42px] w-full rounded-md border border-[#454b56] bg-[#202329] px-3 text-[#f1f3f5] outline-none focus:border-[#f5a524] focus:shadow-[0_0_0_3px_rgba(245,165,36,0.12)]";
const secondaryButtonClass =
  "inline-flex min-h-[34px] items-center justify-center gap-2 rounded-md border border-[#454b56] bg-[#252a32] px-2.5 text-sm text-[#f1f3f5] hover:border-[#f5a524]";
const codeClass = "font-mono text-xs text-[#d5d9e2]";

export function SetupPanel(props) {
  const {
    destination,
    setDestination,
    query,
    setQuery,
    matches,
    travelDate,
    setTravelDate,
    travelClass,
    setTravelClass,
    provider,
    setProvider,
    candidateMode,
    setCandidateMode,
    maxStations,
    setMaxStations,
    lowWlLimit,
    setLowWlLimit,
    delayMs,
    setDelayMs,
    allowNearbyDestination,
    setAllowNearbyDestination,
    clusterSkipThreshold,
    setClusterSkipThreshold,
    location,
    locationLabel,
    originQuery,
    setOriginQuery,
    originMatches,
    useStationAsOrigin,
    clearLocation,
    locationError,
    isDetecting,
    detectLocation,
    canSearch,
    missing,
    startSearch,
    screen,
    today,
  } = props;

  return (
    <aside className={panelClass}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#f5a524]">
            Setup
          </span>
          <h2 className="mt-1 text-[17px] font-bold leading-tight text-[#f1f3f5]">
            Tell it where you want to reach
          </h2>
        </div>
        <SlidersHorizontal size={18} className="text-[#a6adba]" />
      </div>

      <div className="grid gap-3">
        <label className={fieldClass}>
          <span className={labelClass}>Destination</span>
          {destination ? (
            <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-[#30343d] bg-[#202329] p-2">
              <MapPin size={16} className="shrink-0 text-[#30d158]" />
              <strong className="min-w-0 truncate text-sm text-[#f1f3f5]">{destination.name}</strong>
              <code className={codeClass}>{destination.code}</code>
              <button
                type="button"
                className={`${secondaryButtonClass} ml-auto`}
                onClick={() => {
                  setDestination(null);
                  setQuery("");
                }}
              >
                Change
              </button>
            </div>
          ) : (
            <StationAutocomplete
              ariaLabel="Destination station"
              value={query}
              onChange={setQuery}
              placeholder="Type Ernakulam, Mumbai, Delhi..."
              matches={matches}
              onSelect={(station) => {
                setDestination(station);
                setQuery(station.name);
              }}
            />
          )}
        </label>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className={fieldClass}>
            <span className={labelClass}>Journey date</span>
            <input
              className={controlClass}
              type="date"
              min={today}
              value={travelDate}
              onChange={(event) => setTravelDate(event.target.value)}
            />
          </label>

          <label className={fieldClass}>
            <span className={labelClass}>Class</span>
            <select
              className={controlClass}
              value={travelClass}
              onChange={(event) => setTravelClass(event.target.value)}
            >
              {CLASSES.map((item) => (
                <option value={item.code} key={item.code}>
                  {item.code} - {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className={fieldClass}>
          <span className={labelClass}>Start location</span>
          {location ? (
            <div className="flex min-h-11 min-w-0 items-center justify-between gap-2.5 rounded-md border border-[#30343d] bg-[#202329] p-2">
              <div className="grid min-w-0 grid-cols-[auto_minmax(0,auto)] items-center gap-x-2 gap-y-0.5">
                <CheckCircle2 size={16} className="text-[#30d158]" />
                <strong className="truncate text-sm text-[#f1f3f5]">
                  {locationLabel || "Location ready"}
                </strong>
                <code className={`${codeClass} col-start-2 text-[#747c8b]`}>
                  {location.lat}, {location.lng}
                </code>
              </div>
              <button type="button" className={secondaryButtonClass} onClick={clearLocation}>
                <RefreshCcw size={14} />
                Change
              </button>
            </div>
          ) : (
            <>
              <StationAutocomplete
                ariaLabel="Start station"
                value={originQuery}
                onChange={setOriginQuery}
                placeholder="Search any start station: Kolkata, Howrah, Pune..."
                matches={originMatches}
                onSelect={useStationAsOrigin}
              />
              <button
                type="button"
                className={`${secondaryButtonClass} text-[#a6adba]`}
                onClick={detectLocation}
                disabled={isDetecting}
              >
                <LocateFixed size={15} />
                {isDetecting ? "Detecting..." : "Or use my GPS location"}
              </button>
            </>
          )}
          {locationError && <span className="text-xs text-[#ff5d5d]">{locationError}</span>}
        </label>

        <div className="h-px bg-[#30343d]" />

        <label className={fieldClass}>
          <span className={labelClass}>Data source</span>
          <select
            className={controlClass}
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
          >
            {PROVIDERS.map((item) => (
              <option value={item.code} key={item.code}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid grid-cols-[18px_minmax(0,1fr)] items-start gap-2.5">
          <input
            className="mt-0.5 h-[18px] min-h-[18px] w-[18px] accent-[#f5a524]"
            type="checkbox"
            checked={allowNearbyDestination}
            onChange={(event) => setAllowNearbyDestination(event.target.checked)}
          />
          <span className={labelClass}>Accept nearby destination terminals in the same city</span>
        </label>

        <label className={fieldClass}>
          <span className={labelClass}>Candidate mode</span>
          <select
            className={controlClass}
            value={candidateMode}
            onChange={(event) => setCandidateMode(event.target.value)}
          >
            <option value="strict">Strict nearest boarding proof - no direction filter</option>
            <option value="corridor">Fast route corridor - fewer checks</option>
          </select>
        </label>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className={fieldClass}>
            <span className={labelClass}>Max stations</span>
            <input
              className={controlClass}
              type="number"
              min="10"
              max="180"
              step="5"
              value={maxStations}
              onChange={(event) => setMaxStations(Number(event.target.value))}
            />
          </label>

          <label className={fieldClass}>
            <span className={labelClass}>Low WL limit</span>
            <input
              className={controlClass}
              type="number"
              min="1"
              max="30"
              value={lowWlLimit}
              onChange={(event) => setLowWlLimit(Number(event.target.value))}
            />
          </label>
        </div>

        <label className={fieldClass}>
          <span className={labelClass}>Cluster skip after</span>
          <input
            className={controlClass}
            type="number"
            min="0"
            max="20"
            value={clusterSkipThreshold}
            onChange={(event) => setClusterSkipThreshold(Number(event.target.value))}
          />
          <small className="text-xs leading-normal text-[#747c8b]">
            After this many empty/dead stations in the same metro cluster, skip the rest of that
            cluster. 0 disables it.
          </small>
        </label>

        <label className={fieldClass}>
          <span className={labelClass}>Delay between live calls</span>
          <input
            className="min-h-7 w-full accent-[#f5a524]"
            type="range"
            min="0"
            max="1600"
            step="50"
            value={delayMs}
            onChange={(event) => setDelayMs(Number(event.target.value))}
          />
          <small className="text-xs leading-normal text-[#747c8b]">
            {delayMs} ms per live station fetch. Cache hits skip this delay.
          </small>
        </label>
      </div>

      <button
        type="button"
        className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md border border-[#f5a524]/80 bg-[#39280e] px-3 font-extrabold text-[#f5a524] hover:bg-[#f5a524] hover:text-[#121212] disabled:cursor-not-allowed disabled:opacity-45"
        disabled={!canSearch}
        onClick={startSearch}
      >
        <Play size={16} />
        Scan nearest first
      </button>

      {missing.length > 0 && (
        <p className="mt-2 text-xs leading-normal text-[#747c8b]">Need: {missing.join(" - ")}</p>
      )}
      {screen !== "setup" && (
        <p className="mt-2 text-xs leading-normal text-[#747c8b]">
          Current scan state is visible in the proof panels.
        </p>
      )}
    </aside>
  );
}

function StationAutocomplete({ ariaLabel, value, onChange, placeholder, matches, onSelect }) {
  return (
    <div className="relative">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#747c8b]" />
        <input
          className={`${controlClass} pl-9`}
          aria-label={ariaLabel}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      </div>
      {value.length >= 2 && (
        <div className="absolute z-10 mt-1.5 w-full overflow-hidden rounded-lg border border-[#454b56] bg-[#202329] shadow-[0_18px_60px_rgba(0,0,0,0.24)]">
          {matches.length ? (
            matches.map((station) => (
              <button
                type="button"
                key={station.code}
                className="flex min-h-[42px] w-full items-center justify-between gap-2.5 border-t border-[#30343d] px-3 py-2 text-left text-sm text-[#f1f3f5] first:border-t-0 hover:bg-[#2a2e36]"
                onClick={() => onSelect(station)}
              >
                <span className="min-w-0 truncate">{station.name}</span>
                <code className={`${codeClass} shrink-0`}>
                  {station.code} - {station.state}
                </code>
              </button>
            ))
          ) : (
            <p className="m-0 p-3 text-sm text-[#a6adba]">No stations found.</p>
          )}
        </div>
      )}
    </div>
  );
}
