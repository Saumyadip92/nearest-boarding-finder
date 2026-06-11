import { AlertTriangle, CheckCircle2, Download, ExternalLink, RefreshCcw, TicketCheck } from "lucide-react";
import { formatDateDisplay, formatKm } from "../format.js";

const panelClass =
  "rounded-lg border border-[#30343d] bg-[#181a20]/95 p-4 shadow-[0_18px_60px_rgba(0,0,0,0.24)]";
const codeClass = "font-mono text-xs text-[#d5d9e2]";

const answerVariants = {
  confirmed: "border-[#30d158]/75 bg-[linear-gradient(180deg,rgba(48,209,88,0.09),#14161b_110px)]",
  rac: "border-[#64a8ff]/75 bg-[linear-gradient(180deg,rgba(100,168,255,0.09),#14161b_110px)]",
  "low-wl": "border-[#f472b6]/75 bg-[linear-gradient(180deg,rgba(244,114,182,0.09),#14161b_110px)]",
};

const badgeVariants = {
  confirmed: "bg-[#0e2b1a] text-[#30d158]",
  rac: "bg-[#11233a] text-[#64a8ff]",
  "low-wl": "bg-[#351423] text-[#f472b6]",
};

const miniStatusVariants = {
  confirmed: "border-[#30d158]/50 text-[#30d158]",
  rac: "border-[#64a8ff]/50 text-[#64a8ff]",
  "low-wl": "border-[#f472b6]/50 text-[#f472b6]",
  waitlist: "text-[#ffcf70]",
  "cluster-skipped": "border-[#30343d] text-[#747c8b]",
  "no-source-match": "border-[#30343d] text-[#747c8b]",
  "no-class": "border-[#30343d] text-[#747c8b]",
};

export function ResultPanel({
  screen,
  result,
  reports,
  fallbacks,
  destination,
  travelClass,
  travelDate,
  lowWlLimit,
  cacheCounters,
  abortedReason,
  searchParams,
  resetForNewSearch,
}) {
  const best = result || (screen === "searching" ? null : fallbacks.rac || fallbacks.lowWl);
  const usefulReports = reports.filter((item) =>
    ["confirmed", "rac", "low-wl"].includes(item.bestStatus?.kind),
  );
  const skippedCount = reports.filter((item) => item.outcome === "cluster-skipped").length;

  return (
    <aside className={panelClass}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#f5a524]">
            Answer
          </span>
          <h2 className="mt-1 text-[17px] font-bold leading-tight text-[#f1f3f5]">
            Nearest practical boarding point
          </h2>
        </div>
        {best ? (
          <CheckCircle2 size={19} className="text-[#30d158]" />
        ) : (
          <AlertTriangle size={19} className="text-[#a6adba]" />
        )}
      </div>

      {best ? (
        <div
          className={[
            "rounded-lg border border-[#30343d] bg-[#14161b] p-3.5",
            answerVariants[best.kind] || "",
          ].join(" ")}
        >
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-[#a6adba]">
            {resultLabel(best.kind)}
          </span>
          <h3 className="mt-2 text-2xl font-bold leading-tight text-[#f1f3f5]">{best.station.name}</h3>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-[#a6adba]">
            <code className={codeClass}>{best.station.code}</code>
            <span>{best.station.state}</span>
            <strong className="text-[#f5a524]">{formatKm(best.station.km)} from you</strong>
          </div>

          <div className="mt-4 grid gap-1 border-y border-[#30343d] py-3">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#747c8b]">
              Train
            </span>
            <strong className="text-[#f1f3f5]">{best.train.trainName || "Train option"}</strong>
            <code className={codeClass}>
              #{best.train.trainNumber || best.status.trainNo || "unknown"} -{" "}
              {best.train.departureTime || "--:--"} -{" "}
              {best.train.toStnCode || best.status.destination || destination?.code}
            </code>
          </div>

          <div
            className={[
              "mt-3 inline-flex min-h-[30px] items-center rounded-md px-2.5 text-sm font-black",
              badgeVariants[best.kind] || "",
            ].join(" ")}
          >
            {best.status.label}
          </div>
          <p className="mt-3 text-sm leading-normal text-[#a6adba]">
            {resultProofCopy(best.kind, travelClass, travelDate, destination, lowWlLimit)}
          </p>
        </div>
      ) : (
        <div className="grid min-h-[220px] place-items-center text-center text-[#747c8b]">
          <div>
            <TicketCheck size={40} className="mx-auto" />
            <h3 className="mt-2 text-xl font-bold text-[#f1f3f5]">
              {emptyStateTitle(screen, abortedReason)}
            </h3>
            <p className="mx-auto mt-2 max-w-[300px] leading-normal">
              {emptyStateCopy(screen, abortedReason, lowWlLimit)}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3.5 max-h-[388px] overflow-auto rounded-lg border border-[#30343d] bg-[#14161b]">
        <div className="sticky top-0 z-[1] flex items-center justify-between gap-2.5 border-b border-[#30343d] bg-[#171a20] p-2.5">
          <strong className="text-sm text-[#f1f3f5]">Checked evidence</strong>
          <span className="text-xs text-[#747c8b]">{reports.length} station reports</span>
        </div>
        {reports.slice(0, 16).map((report, index) => {
          const pillKind =
            report.bestStatus?.kind && report.bestStatus.kind !== "none"
              ? report.bestStatus.kind
              : report.outcome || "none";
          return (
            <div
              className="flex items-center justify-between gap-2.5 border-t border-[#30343d]/80 p-2.5 first:border-t-0"
              key={`${report.station.code}-${index}`}
            >
              <div className="min-w-0">
                <strong className="block truncate text-sm text-[#f1f3f5]">{report.station.name}</strong>
                <code className={`${codeClass} block truncate`}>
                  {report.station.code} - {formatKm(report.station.km)}
                </code>
              </div>
              <span
                className={[
                  "max-w-[118px] shrink-0 truncate rounded-md border border-[#30343d] px-2 py-1 text-[11px] font-extrabold text-[#a6adba]",
                  miniStatusVariants[pillKind] || "",
                ].join(" ")}
              >
                {report.bestStatus?.label || report.outcome}
              </span>
            </div>
          );
        })}
        {reports.length > 16 && (
          <p className="px-2.5 pb-2 text-xs leading-normal text-[#747c8b]">
            Showing first 16 reports. Full proof remains in the live log.
          </p>
        )}
        {usefulReports.length > 0 && (
          <p className="px-2.5 pb-2 text-xs leading-normal text-[#747c8b]">
            Useful statuses seen: {usefulReports.length}. Priority still stays confirmed, then RAC,
            then WL {lowWlLimit} or less.
          </p>
        )}
        {skippedCount > 0 && (
          <p className="px-2.5 pb-2 text-xs leading-normal text-[#747c8b]">
            {skippedCount} station(s) were skipped because their cluster already showed no useful
            option in earlier checks.
          </p>
        )}
      </div>

      {screen !== "setup" && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            className="inline-flex min-h-[34px] w-full items-center justify-center gap-2 rounded-md border border-[#454b56] bg-[#252a32] px-2.5 text-sm text-[#f1f3f5] hover:border-[#f5a524]"
            onClick={() =>
              downloadProofJson({
                searchParams,
                result,
                reports,
                fallbacks,
                cacheCounters,
                abortedReason,
              })
            }
            disabled={!reports.length && !result}
          >
            <Download size={15} />
            Download proof JSON
          </button>
          <button
            type="button"
            className="inline-flex min-h-[34px] w-full items-center justify-center gap-2 rounded-md border border-[#454b56] bg-[#252a32] px-2.5 text-sm text-[#f1f3f5] hover:border-[#f5a524]"
            onClick={resetForNewSearch}
          >
            <RefreshCcw size={15} />
            Search again
          </button>
        </div>
      )}

      <a
        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 text-xs text-[#747c8b] no-underline hover:text-[#f5a524]"
        href="https://www.confirmtkt.com/"
        target="_blank"
        rel="noreferrer"
      >
        Free live source may change without warning <ExternalLink size={13} />
      </a>
    </aside>
  );
}

function resultLabel(kind) {
  if (kind === "confirmed") return "Nearest confirmed practical station";
  if (kind === "rac") return "No confirmed found - nearest practical RAC fallback";
  return "No confirmed/RAC found - nearest practical low-WL fallback";
}

function resultProofCopy(kind, travelClass, travelDate, destination, lowWlLimit) {
  const date = formatDateDisplay(travelDate);
  if (kind === "confirmed") {
    return `Every closer checked practical boarding station failed to produce a confirmed ${travelClass} ticket to ${destination.name} on ${date}.`;
  }
  if (kind === "rac") {
    return `No confirmed ${travelClass} ticket was found in the checked practical station set. This is the nearest RAC option found.`;
  }
  return `No confirmed or RAC ${travelClass} ticket was found in the checked practical station set. This is the nearest waitlist option under WL ${lowWlLimit}.`;
}

function emptyStateTitle(screen, abortedReason) {
  if (screen === "stopped") return "Scan stopped";
  if (abortedReason === "upstream-errors" || abortedReason === "server-error") {
    return "Live source failed";
  }
  return "No useful option yet";
}

function emptyStateCopy(screen, abortedReason, lowWlLimit) {
  if (abortedReason === "upstream-errors" || abortedReason === "server-error") {
    return "The live provider failed repeatedly. Retry later or switch to the demo provider for an interview-safe walkthrough.";
  }
  if (screen === "not-found") {
    return `No confirmed, RAC, or WL ${lowWlLimit}-or-lower option was found in the checked practical station set.`;
  }
  return "Start a scan to get the nearest confirmed, RAC, or low-WL practical boarding result.";
}

function downloadProofJson({ searchParams, result, reports, fallbacks, cacheCounters, abortedReason }) {
  const payload = {
    exportedAt: new Date().toISOString(),
    limitation:
      "Nearest proof is limited to practical long-distance boarding stations selected by the app, the configured candidate limit, and third-party availability data returned during the scan.",
    searchParams,
    result,
    reports,
    fallbacks,
    cacheCounters,
    abortedReason,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const destinationCode = searchParams?.destination?.code || "proof";
  anchor.href = url;
  anchor.download = `nearest-boarding-proof-${destinationCode}-${Date.now()}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
