import React, { useEffect, useRef, useState } from "react";
import { Compass, ExternalLink, LocateFixed, MapPin, Navigation, Route } from "lucide-react";
import { SULLIA_CENTER, calculateDistanceKm } from "../data/machineryData";

export default function GpsNavigationSection({
  listings,
  focusedMachine,
  onSelectFocusedMachine,
  onInspectMachine,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const leafletRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);

  const [originCoords, setOriginCoords] = useState({
    lat: SULLIA_CENTER.lat,
    lng: SULLIA_CENTER.lng,
    label: "Sullia Town Center",
  });
  const [gpsStatus, setGpsStatus] = useState("");

  const activeMachine = focusedMachine || listings[0];

  const straightKm = activeMachine
    ? calculateDistanceKm(originCoords.lat, originCoords.lng, activeMachine.lat, activeMachine.lng)
    : 0;
  // Road distance approximation ~ 1.28x over coastal Western Ghats roads
  const estimatedRoadKm = Number((straightKm * 1.28).toFixed(1));
  const estimatedMinutes = Math.max(4, Math.round((estimatedRoadKm / 32) * 60));

  useEffect(() => {
    let cancelled = false;
    async function initMap() {
      if (!mapContainerRef.current || mapInstanceRef.current) return;
      const leafletMod = await import("leaflet");
      const L = leafletMod.default || leafletMod;
      if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;

      leafletRef.current = L;
      const map = L.map(mapContainerRef.current, {
        center: [SULLIA_CENTER.lat, SULLIA_CENTER.lng],
        zoom: 12,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);

      // 25 KM Sullia Perimeter Circle
      L.circle([SULLIA_CENTER.lat, SULLIA_CENTER.lng], {
        radius: SULLIA_CENTER.radiusKm * 1000,
        color: "#16A34A",
        weight: 2,
        dashArray: "6 6",
        fillColor: "#22C55E",
        fillOpacity: 0.08,
      }).addTo(map);

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      setMapReady(true);
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!mapReady || !L || !map || !layer) return;

    layer.clearLayers();

    // Farmer / Origin Pin
    L.circleMarker([originCoords.lat, originCoords.lng], {
      radius: 9,
      color: "#052E16",
      weight: 3,
      fillColor: "#FACC15",
      fillOpacity: 1,
    })
      .bindPopup(`<strong>Your Origin:</strong><br/>${originCoords.label}`)
      .addTo(layer);

    // Equipment Pickup Markers
    listings.forEach((machine) => {
      const isSelected = activeMachine && machine.id === activeMachine.id;
      const marker = L.circleMarker([machine.lat, machine.lng], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? "#FACC15" : "#ffffff",
        weight: isSelected ? 3 : 2,
        fillColor: isSelected ? "#072617" : "#16A34A",
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div style="min-width:170px">
          <div style="font-weight:800;color:#072617;margin-bottom:2px;">${machine.name}</div>
          <div style="font-size:12px;color:#15803D;font-weight:700;">₹${machine.price}/${machine.priceUnit} · ${machine.location}</div>
        </div>`
      );

      marker.on("click", () => {
        onSelectFocusedMachine(machine);
      });

      marker.addTo(layer);
    });

    // Draw line between Origin and Selected Equipment
    if (activeMachine) {
      L.polyline(
        [
          [originCoords.lat, originCoords.lng],
          [activeMachine.lat, activeMachine.lng],
        ],
        {
          color: "#16A34A",
          weight: 3.5,
          dashArray: "8 6",
          opacity: 0.9,
        }
      ).addTo(layer);

      map.panTo([activeMachine.lat, activeMachine.lng], { animate: true });
    }
  }, [mapReady, listings, activeMachine, originCoords, onSelectFocusedMachine]);

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("GPS geolocation is unavailable in this browser.");
      return;
    }
    setGpsStatus("Locating your farm GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const distFromSullia = calculateDistanceKm(
          SULLIA_CENTER.lat,
          SULLIA_CENTER.lng,
          pos.coords.latitude,
          pos.coords.longitude
        );
        if (distFromSullia <= SULLIA_CENTER.radiusKm) {
          setOriginCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: `Your Current GPS (${distFromSullia} km from Sullia)`,
          });
          setGpsStatus(`Origin pinned to your live GPS (${distFromSullia} km from Sullia Center).`);
        } else {
          setOriginCoords({
            lat: SULLIA_CENTER.lat,
            lng: SULLIA_CENTER.lng,
            label: "Sullia Town Center (25 km zone fallback)",
          });
          setGpsStatus(
            `Detected ${distFromSullia} km away — pinned Sullia Center to demonstrate 25 km service radius.`
          );
        }
      },
      () => {
        setGpsStatus("Location permission declined. Using Sullia Town Center coordinates.");
      },
      { timeout: 6000 }
    );
  };

  const googleMapsUrl = activeMachine
    ? `https://www.google.com/maps/dir/?api=1&origin=${originCoords.lat},${originCoords.lng}&destination=${activeMachine.lat},${activeMachine.lng}&travelmode=driving`
    : "https://www.google.com/maps/search/?api=1&query=Sullia,Karnataka";

  return (
    <section
      id="gps-navigation"
      className="bg-[#F4F8F4] py-16 sm:py-20 border-b border-emerald-950/10"
      aria-labelledby="gps-heading"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#DCFCE7] px-3.5 py-1 text-xs font-extrabold tracking-wider text-[#14532D] uppercase">
              <Navigation className="h-3.5 w-3.5" />
              <span>GPS Road Navigation · 25 KM Perimeter</span>
            </span>
            <h2
              id="gps-heading"
              className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#072617] sm:text-4xl"
            >
              Live Sullia Pickup Map &amp; Route Finder
            </h2>
            <p className="mt-2 max-w-2xl text-sm sm:text-base text-[#355242]">
              Select any tractor, tiller, sprayer, or drone on the map to preview driving distances,
              service boundary coverage, and one-tap Google Maps directions.
            </p>
          </div>

          <button
            type="button"
            onClick={handleUseMyGps}
            className="inline-flex items-center gap-2 rounded-full border border-emerald-900/15 bg-white px-5 py-2.5 text-sm font-bold text-[#072617] shadow-sm transition hover:border-[#16A34A] hover:bg-emerald-50 cursor-pointer"
          >
            <LocateFixed className="h-4 w-4 text-[#16A34A]" />
            <span>Use My Current GPS</span>
          </button>
        </div>

        {gpsStatus && (
          <p className="mt-3 rounded-xl border border-emerald-600/25 bg-emerald-50 px-4 py-2 text-xs font-semibold text-[#14532D]">
            {gpsStatus}
          </p>
        )}

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Interactive Leaflet Map */}
          <div className="smartfarm-map overflow-hidden rounded-3xl border border-emerald-950/15 bg-white shadow-[0_14px_40px_rgba(7,38,23,0.08)] lg:col-span-7">
            <div ref={mapContainerRef} className="h-[380px] sm:h-[440px] w-full" />
          </div>

          {/* Selected Equipment Route Inspector & Quick Selector */}
          <div className="flex flex-col justify-between rounded-3xl border border-emerald-950/10 bg-white p-6 shadow-[0_14px_40px_rgba(7,38,23,0.08)] lg:col-span-5">
            {activeMachine && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#072617] px-3 py-1 text-xs font-bold text-[#FACC15]">
                    <Route className="h-3.5 w-3.5" />
                    <span>Active Route Target</span>
                  </span>
                  <span className="text-xs font-bold text-[#16A34A]">
                    Inside 25 km Sullia Zone
                  </span>
                </div>

                <div className="mt-4 flex items-center gap-4">
                  <img
                    src={activeMachine.image}
                    alt={activeMachine.name}
                    className="h-20 w-24 shrink-0 rounded-2xl object-cover border border-emerald-900/10"
                  />
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#072617]">
                      {activeMachine.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-[#3C5C4A]">
                      <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span>{activeMachine.location}</span>
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#15803D]">
                      ₹{activeMachine.price.toLocaleString("en-IN")} / {activeMachine.priceUnit}
                    </p>
                  </div>
                </div>

                {/* Live Route Stats Grid */}
                <div className="mt-5 grid grid-cols-3 gap-2.5 rounded-2xl bg-[#F4F8F4] p-3.5 text-center">
                  <div>
                    <p className="text-[11px] font-bold text-[#4A6857] uppercase">Direct</p>
                    <p className="font-display text-lg font-extrabold text-[#072617]">
                      {straightKm} km
                    </p>
                  </div>
                  <div className="border-x border-emerald-950/10">
                    <p className="text-[11px] font-bold text-[#4A6857] uppercase">Est. Road</p>
                    <p className="font-display text-lg font-extrabold text-[#15803D]">
                      {estimatedRoadKm} km
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-[#4A6857] uppercase">Drive ETA</p>
                    <p className="font-display text-lg font-extrabold text-[#072617]">
                      {estimatedMinutes} min
                    </p>
                  </div>
                </div>

                {/* Quick Pick List */}
                <div className="mt-5">
                  <p className="text-xs font-bold text-[#4A6857] uppercase tracking-wider">
                    Switch Pickup Pin
                  </p>
                  <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {listings.slice(0, 6).map((item) => {
                      const active = item.id === activeMachine.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectFocusedMachine(item)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                            active
                              ? "bg-[#072617] text-[#FACC15]"
                              : "bg-[#F7FAF7] text-[#173A27] hover:bg-[#DCFCE7]"
                          }`}
                        >
                          <span className="truncate pr-2">{item.name}</span>
                          <span className={active ? "text-emerald-200" : "text-[#16A34A]"}>
                            {item.distanceKm} km
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5 border-t border-emerald-950/10 pt-4">
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-3 text-xs sm:text-sm font-bold text-white shadow hover:bg-[#15803D] transition"
              >
                <Compass className="h-4 w-4" />
                <span>Google Maps Route</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              {activeMachine && (
                <button
                  type="button"
                  onClick={() => onInspectMachine(activeMachine)}
                  className="rounded-xl bg-[#FACC15] px-4 py-3 text-xs sm:text-sm font-extrabold text-[#052E16] hover:bg-[#FDE047] transition cursor-pointer"
                >
                  Book Machine
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

