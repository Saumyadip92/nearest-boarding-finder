// Pure display helpers used by the UI. No algorithm logic lives here anymore;
// the scan runs entirely on the server. These just format values for display.

export function formatKm(km) {
  if (km == null) return "";
  return `${Math.round(km)} km`;
}

export function formatDateDisplay(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function getProofSummary({ result, reports, fallbacks, lowWlLimit }) {
  if (result?.kind === "confirmed") {
    const before = result.checkedBefore ?? 0;
    return {
      title: "Confirmed result, scan stopped early",
      body: `${before} closer practical boarding station(s) were checked and produced no confirmed seat before ${result.station.code}.`,
    };
  }

  if (result?.kind === "rac" || fallbacks.rac) {
    const rac = result?.kind === "rac" ? result : fallbacks.rac;
    return {
      title: "RAC is held as fallback",
      body: rac
        ? `RAC at ${rac.station.code} is saved, but the scan still keeps going because a confirmed ticket farther away has higher priority.`
        : "No RAC fallback saved yet.",
    };
  }

  if (result?.kind === "low-wl" || fallbacks.lowWl) {
    const wl = result?.kind === "low-wl" ? result : fallbacks.lowWl;
    return {
      title: "Low WL is final fallback",
      body: wl
        ? `${wl.station.code} has ${wl.status.label}. It is only returned if confirmed and RAC both fail.`
        : `The app only saves waitlist options at WL ${lowWlLimit} or lower.`,
    };
  }

  return {
    title: "Strict nearest-first proof",
    body: reports.length
      ? `${reports.length} practical boarding station(s) checked in distance order.`
      : "The first useful result is meaningful because practical boarding stations are checked nearest to farthest.",
  };
}
