import { CircleStop, ShieldCheck, TicketCheck } from "lucide-react";
import { formatDateDisplay, getProofSummary } from "../format.js";
import { StatusTile } from "./StatusTile.jsx";

const panelClass =
  "rounded-lg border border-[#30343d] bg-[#181a20]/95 p-4 shadow-[0_18px_60px_rgba(0,0,0,0.24)]";

const logColors = {
  info: "text-[#f1f3f5]",
  checking: "text-[#b4bac6]",
  empty: "text-[#6f7785]",
  waitlisted: "text-[#ffcf70]",
  warn: "text-[#ffcf70]",
  rac: "text-[#64a8ff]",
  lowwl: "text-[#f472b6]",
  error: "text-[#ff5d5d]",
  found: "font-extrabold text-[#30d158]",
  cache: "text-[#8ad7ff]",
};

export function SearchPanel({
  screen,
  progress,
  logs,
  logRef,
  reports,
  result,
  fallbacks,
  stopSearch,
  isRunning,
  destination,
  travelDate,
  travelClass,
  lowWlLimit,
  cacheCounters,
}) {
  const pct = progress.total ? Math.round((progress.current / progress.total) * 100) : 0;
  const proofSummary = getProofSummary({ result, reports, fallbacks, lowWlLimit });

  return (
    <section className={panelClass}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#f5a524]">
            Proof log
          </span>
          <h2 className="mt-1 text-[17px] font-bold leading-tight text-[#f1f3f5]">
            {screen === "searching" ? "Scanning practical stations..." : "Every checked boarding station stays visible"}
          </h2>
        </div>
        {isRunning ? (
          <button
            type="button"
            className="inline-flex min-h-[34px] items-center justify-center gap-2 rounded-md border border-[#ff5d5d]/45 bg-[#341414] px-2.5 text-sm text-[#ff5d5d] hover:border-[#f5a524]"
            onClick={stopSearch}
          >
            <CircleStop size={16} />
            Stop
          </button>
        ) : (
          <ShieldCheck size={19} className="text-[#a6adba]" />
        )}
      </div>

      <div className="mb-3.5 flex flex-wrap gap-2">
        <MetaPill>{destination?.name || "No destination"}</MetaPill>
        <MetaPill>{travelClass}</MetaPill>
        <MetaPill>{formatDateDisplay(travelDate)}</MetaPill>
        <MetaPill>
          cache {cacheCounters.hits}/{cacheCounters.hits + cacheCounters.misses}
        </MetaPill>
      </div>

      <div className="rounded-lg border border-[#30343d] bg-[#14161b] p-3">
        <div className="h-1.5 overflow-hidden rounded bg-[#30343d]">
          <span
            className="block h-full rounded bg-[#f5a524] transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3 text-sm text-[#a6adba]">
          <strong className="text-[#f1f3f5]">
            {progress.current} / {progress.total || 0}
          </strong>
          <span className="min-w-0 truncate">{progress.label}</span>
        </div>
      </div>

      <div className="my-3 grid grid-cols-1 gap-2 md:grid-cols-3">
        <StatusTile
          type="confirmed"
          title="Confirmed"
          text="Stop immediately when found"
          active={screen === "result" && result?.kind === "confirmed"}
        />
        <StatusTile
          type="rac"
          title="RAC fallback"
          text={fallbacks.rac ? `${fallbacks.rac.station.code} - ${fallbacks.rac.status.label}` : "Saved only if confirmed fails"}
          active={Boolean(fallbacks.rac)}
        />
        <StatusTile
          type="lowwl"
          title="Low WL fallback"
          text={fallbacks.lowWl ? `${fallbacks.lowWl.station.code} - ${fallbacks.lowWl.status.label}` : `WL ${lowWlLimit} or lower`}
          active={Boolean(fallbacks.lowWl)}
        />
      </div>

      <div className="mb-3 rounded-lg border border-[#30343d] bg-[#14161b] p-3">
        <strong className="block text-sm text-[#f1f3f5]">{proofSummary.title}</strong>
        <p className="mt-1 text-sm leading-normal text-[#a6adba]">{proofSummary.body}</p>
      </div>

      <div
        className="h-[438px] overflow-auto rounded-lg border border-[#30343d] bg-[#0b0d10] p-3 font-mono text-xs leading-7 md:h-[438px] max-md:h-[340px]"
        ref={logRef}
      >
        {logs.length === 0 ? (
          <div className="grid min-h-[220px] place-items-center text-center text-[#747c8b]">
            <div>
              <TicketCheck size={28} className="mx-auto" />
              <p className="mx-auto mt-2 max-w-[300px] leading-normal">
                The scan log will show the exact nearest-first boarding order here.
              </p>
            </div>
          </div>
        ) : (
          logs.map((line) => (
            <div
              className={`whitespace-pre-wrap break-words ${logColors[line.type] || "text-[#f1f3f5]"}`}
              key={line.id}
            >
              {line.text}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function MetaPill({ children }) {
  return (
    <span className="min-h-[26px] rounded-md border border-[#30343d] bg-[#202329] px-2.5 py-1 text-xs text-[#a6adba]">
      {children}
    </span>
  );
}
