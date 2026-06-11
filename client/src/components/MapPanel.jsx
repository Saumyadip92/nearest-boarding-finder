import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

// Helper to recenter map when destination changes
function MapController({ destination, location }) {
  const map = useMap();
  useEffect(() => {
    if (destination && destination.lat && destination.lng) {
      map.setView([destination.lat, destination.lng], 6, { animate: true });
    } else if (location && location.lat && location.lng) {
      map.setView([location.lat, location.lng], 6, { animate: true });
    }
  }, [destination, location, map]);
  return null;
}

const outcomeColors = {
  confirmed: "#30d158", // Green
  rac: "#64a8ff", // Blue
  "low-wl": "#f472b6", // Pink
  waitlist: "#ffcf70", // Yellow
  empty: "#6f7785", // Gray
  "no-source-match": "#6f7785",
  "no-class": "#6f7785",
  unavailable: "#ff5d5d", // Red
  error: "#ff5d5d",
  "cluster-skipped": "#4b5563",
};

const legendItems = [
  { label: "Origin", color: "#a6adba" },
  { label: "Destination", color: "#ffffff" },
  { label: "Confirmed", color: "#30d158" },
  { label: "RAC", color: "#64a8ff" },
  { label: "Low WL", color: "#f472b6" },
  { label: "Failed", color: "#ff5d5d" },
  { label: "Skipped", color: "#4b5563" },
];

export function MapPanel({ location, destination, reports }) {
  const center = destination ? [destination.lat, destination.lng] : location ? [location.lat, location.lng] : [20.5937, 78.9629]; // Center of India default

  return (
    <section className="rounded-lg border border-[#30343d] bg-[#181a20]/95 p-4 shadow-[0_18px_60px_rgba(0,0,0,0.24)]">
      <div className="mb-4">
        <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-[#f5a524]">
          Live Map
        </span>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px] font-bold leading-tight text-[#f1f3f5]">
            Algorithm Spatial View
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {legendItems.map((item) => (
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#a6adba]"
                key={item.label}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/20"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="h-[400px] w-full overflow-hidden rounded-lg border border-[#30343d] bg-[#0b0d10]">
        <MapContainer
          center={center}
          zoom={5}
          scrollWheelZoom={true}
          style={{ height: "100%", width: "100%", background: "#0b0d10" }}
          attributionControl={false}
        >
          {/* Dark themed tiles - using CartoDB Dark Matter */}
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          />

          <MapController destination={destination} location={location} />

          {/* User Start Location */}
          {location && (
            <CircleMarker
              center={[location.lat, location.lng]}
              radius={8}
              pathOptions={{ color: "#a6adba", fillColor: "#a6adba", fillOpacity: 0.8 }}
            >
              <Popup className="dark-popup">
                <strong>Origin</strong>
              </Popup>
            </CircleMarker>
          )}

          {/* Destination */}
          {destination && (
            <CircleMarker
              center={[destination.lat, destination.lng]}
              radius={10}
              pathOptions={{ color: "#ffffff", fillColor: "#ffffff", fillOpacity: 1 }}
            >
              <Popup className="dark-popup">
                <strong>{destination.name}</strong> ({destination.code})<br />
                Destination
              </Popup>
            </CircleMarker>
          )}

          {/* Checked Stations from Reports */}
          {reports && reports.map((report, idx) => {
            const { station, outcome, bestStatus } = report;
            const color = outcomeColors[outcome] || "#a6adba";
            const radius = outcome === "confirmed" ? 8 : outcome === "cluster-skipped" ? 3 : 5;
            const opacity = outcome === "cluster-skipped" ? 0.3 : 0.8;

            return (
              <CircleMarker
                key={station.code || idx}
                center={[station.lat, station.lng]}
                radius={radius}
                pathOptions={{ color, fillColor: color, fillOpacity: opacity, weight: 1 }}
              >
                <Popup className="dark-popup">
                  <strong>{station.name}</strong> ({station.code})<br />
                  Distance: {Math.round(station.km)} km<br />
                  Result: {bestStatus?.label || outcome}
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
    </section>
  );
}
