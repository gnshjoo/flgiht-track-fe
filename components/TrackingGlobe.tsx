"use client";

import { useEffect, useRef, useCallback } from "react";
import type { DivIcon, Map as LeafletMap, LayerGroup, Marker, TileLayer } from "leaflet";
import { AircraftState, Bounds, Route } from "@/lib/types";
import { flightLabel } from "@/lib/flight";
import { PLANE_PATH } from "@/lib/plane";
import { useTheme } from "@/lib/theme-context";
import { trackLine, unwrapLng } from "@/lib/track";

type L = typeof import("leaflet");

const glyphSize = (sel: boolean, isMobile: boolean) => (sel ? 28 : isMobile ? 26 : 20);
const iconBox = (sel: boolean, isMobile: boolean) =>
  glyphSize(sel, isMobile) + (sel || isMobile ? 12 : 0);

const TERRAIN_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}";
const labelUrl = (theme: string) =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${theme === "dark" ? "Dark" : "Light"}_Gray_Reference/MapServer/tile/{z}/{y}/{x}`;

// Airport badge: a plane on a blue tile, the pictogram airport signage uses.
const AIRPORT_SVG = `<svg class="airport-symbol" width="18" height="18" viewBox="0 0 18 18"><rect x="1" y="1" width="16" height="16" rx="4"/><path transform="translate(3 3) scale(0.375) rotate(45 16 16)" d="${PLANE_PATH}"/></svg>`;

// Colours come from CSS classes so markers and lines follow the theme without being redrawn.
function planeIcon(L: L, heading: number | null, sel: boolean, isMobile: boolean): DivIcon {
  const sz = glyphSize(sel, isMobile);
  const total = iconBox(sel, isMobile);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="plane ${sel ? "plane-selected" : ""}" width="${sz}" height="${sz}" viewBox="0 0 32 32" style="transform:rotate(${heading ?? 0}deg)"><path d="${PLANE_PATH}"/></svg>`;
  return L.divIcon({
    className: "",
    iconSize: [total, total],
    iconAnchor: [total / 2, total / 2],
    html: `<div class="${sel ? "plane-halo" : "grid place-items-center"}" style="width:${total}px;height:${total}px">${svg}</div>`,
  });
}

function airportMarker(L: L, lat: number, lng: number, code: string) {
  const html = document.createElement("div");
  const label = document.createElement("div");
  html.className = "airport-marker";
  html.innerHTML = AIRPORT_SVG;
  label.className = "airport-label";
  label.textContent = code;
  html.append(label);
  return L.marker([lat, lng], {
    icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html }),
    interactive: false,
    zIndexOffset: 900,
  });
}

interface Props {
  aircraft: AircraftState[];
  selected: AircraftState | null;
  route: Route | null;
  onSelectAircraft: (aircraft: AircraftState | null) => void;
  onBoundsChange: (bounds: Bounds) => void;
}

export default function TrackingMap({
  aircraft,
  selected,
  route,
  onSelectAircraft,
  onBoundsChange,
}: Props) {
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const planeLayerRef = useRef<LayerGroup | null>(null);
  const trackLayerRef = useRef<LayerGroup | null>(null);
  const labelLayerRef = useRef<TileLayer | null>(null);
  const onSelectRef = useRef(onSelectAircraft);
  onSelectRef.current = onSelectAircraft;
  const onBoundsRef = useRef(onBoundsChange);
  onBoundsRef.current = onBoundsChange;
  const isFlyingRef = useRef(false);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const aircraftRef = useRef(aircraft);
  aircraftRef.current = aircraft;
  const markersRef = useRef(new Map<string, { marker: Marker; key: string }>());

  // Emit current bounds
  const emitBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    onBoundsRef.current({
      lamin: Math.max(b.getSouth(), -90),
      lomin: Math.max(b.getWest(), -180),
      lamax: Math.min(b.getNorth(), 90),
      lomax: Math.min(b.getEast(), 180),
    });
  }, []);

  // Init map (once)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let cancelled = false;

    (async () => {
      const L = await import("leaflet");

      // CSS
      if (!document.querySelector('link[href*="leaflet"]')) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
        // Wait for CSS to load
        await new Promise((r) => {
          link.onload = r;
          setTimeout(r, 1000);
        });
      }

      if (cancelled || !containerRef.current) return;

      LRef.current = L;

      const map = L.map(containerRef.current, {
        center: [36, 128],
        zoom: 5,
        minZoom: 3,
        // Esri terrain tiles stop at zoom 9 outside the US; past it they read "Map data not yet available".
        maxZoom: 9,
        zoomControl: false,
        worldCopyJump: true,
      });

      // Esri needs no API key. One terrain base for both themes; CSS filters it into the night chart.
      L.tileLayer(TERRAIN_URL, {
        className: "terrain-tiles",
        maxNativeZoom: 9,
        attribution: "Esri, USGS, NOAA, HERE, Garmin, OpenStreetMap contributors",
      }).addTo(map);
      labelLayerRef.current = L.tileLayer(labelUrl(themeRef.current)).addTo(map);

      planeLayerRef.current = L.layerGroup().addTo(map);
      trackLayerRef.current = L.layerGroup().addTo(map);

      mapRef.current = map;

      map.whenReady(emitBounds);

      let moveTimer: ReturnType<typeof setTimeout>;
      map.on("moveend", () => {
        if (isFlyingRef.current) return;
        clearTimeout(moveTimer);
        moveTimer = setTimeout(emitBounds, 2000);
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [emitBounds]);

  useEffect(() => {
    labelLayerRef.current?.setUrl(labelUrl(theme));
  }, [theme]);

  useEffect(() => {
    const L = LRef.current;
    const layer = planeLayerRef.current;
    if (!L || !layer) return;

    // 선택된 비행기가 있으면 해당 비행기만 표시
    const visible = selected ? [selected] : aircraft;
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    const markers = markersRef.current;
    const visibleIds = new Set<string>();

    for (const ac of visible) {
      visibleIds.add(ac.icao24);
      const sel = ac.icao24 === selected?.icao24;
      const key = `${ac.heading ?? 0}|${sel}|${isMobile}`;
      const label = flightLabel(ac);
      const entry = markers.get(ac.icao24);

      if (!entry) {
        const icon = planeIcon(L, ac.heading, sel, isMobile);
        const marker = L.marker([ac.latitude, ac.longitude], {
          icon,
          zIndexOffset: sel ? 1000 : 0,
        });
        if (!isMobile) {
          marker.bindTooltip(label, {
            direction: "top",
            offset: L.point(0, -iconBox(sel, isMobile) / 2),
            className: "plane-tooltip",
          });
        }
        marker.on("click", () => {
          // 이미 선택된 비행기를 다시 클릭하면 선택 해제
          if (selectedRef.current?.icao24 === ac.icao24) {
            onSelectRef.current(null);
          } else {
            const live = aircraftRef.current.find((a) => a.icao24 === ac.icao24);
            if (live) onSelectRef.current(live);
          }
        });
        marker.addTo(layer);
        markers.set(ac.icao24, { marker, key });
        continue;
      }

      const { marker } = entry;
      marker.setLatLng([ac.latitude, ac.longitude]);
      if (entry.key !== key) {
        const icon = planeIcon(L, ac.heading, sel, isMobile);
        marker.setIcon(icon);
        marker.setZIndexOffset(sel ? 1000 : 0);
        const tooltip = marker.getTooltip();
        if (tooltip) tooltip.options.offset = L.point(0, -iconBox(sel, isMobile) / 2);
        entry.key = key;
      }
      if (marker.getTooltip()?.getContent() !== label) marker.setTooltipContent(label);
    }

    markers.forEach(({ marker }, id) => {
      if (visibleIds.has(id)) return;
      layer.removeLayer(marker);
      markers.delete(id);
    });
  }, [aircraft, selected]);

  // Frame the first batch of planes once, so the opening view is the traffic rather than a fixed guess.
  const framedRef = useRef(false);
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (framedRef.current || !L || !map || aircraft.length < 2 || selectedRef.current) return;
    framedRef.current = true;
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    map.fitBounds(L.latLngBounds(aircraft.map((a) => L.latLng(a.latitude, a.longitude))), {
      paddingTopLeft: [40, isMobile ? 100 : 90],
      paddingBottomRight: [40, 80],
      maxZoom: 8,
      animate: true,
    });
  }, [aircraft]);

  useEffect(() => {
    const L = LRef.current;
    const layer = trackLayerRef.current;
    if (!L || !layer) return;

    layer.clearLayers();
    if (!route) return;

    const sel = selectedRef.current;
    const live =
      sel && sel.icao24 === route.icao24 ? { lat: sel.latitude, lng: sel.longitude } : null;
    const line = trackLine(route.path, live);
    const tail = live ?? line[line.length - 1];
    if (!tail) return;

    if (line.length >= 2) {
      const latlngs = line.map((p) => L.latLng(p.lat, p.lng));
      L.polyline(latlngs, { className: "route-line", weight: 8, opacity: 0.18 }).addTo(layer);
      L.polyline(latlngs, { className: "route-line", weight: 3 }).addTo(layer);
    }

    const { departureAirport: dep, arrivalAirport: arr } = route;
    if (dep) {
      const first = line[0] ?? tail;
      airportMarker(L, dep.lat, unwrapLng(dep.lng, first.lng), route.departure ?? "").addTo(layer);
    }
    if (arr) {
      const from = line[line.length - 1] ?? tail;
      const lng = unwrapLng(arr.lng, from.lng);
      L.polyline([L.latLng(from.lat, from.lng), L.latLng(arr.lat, lng)], {
        className: "route-line",
        weight: 2.5,
        opacity: 0.6,
        dashArray: "2 8",
      }).addTo(layer);
      airportMarker(L, arr.lat, lng, route.arrival ?? "").addTo(layer);
    }
  }, [route, selected?.latitude, selected?.longitude]);

  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map || route?.status !== "ready") return;

    const sel = selectedRef.current;
    const live =
      sel && sel.icao24 === route.icao24 ? { lat: sel.latitude, lng: sel.longitude } : null;
    const line = trackLine(route.path, live);
    const ends = line.length ? line : live ? [live] : [];
    if (!ends.length) return;
    const points = ends.map((p) => L.latLng(p.lat, p.lng));
    const { departureAirport: dep, arrivalAirport: arr } = route;
    if (dep) points.push(L.latLng(dep.lat, unwrapLng(dep.lng, ends[0].lng)));
    if (arr) points.push(L.latLng(arr.lat, unwrapLng(arr.lng, ends[ends.length - 1].lng)));
    if (points.length < 2) return;

    isFlyingRef.current = true;
    const isMobileFly = window.matchMedia("(max-width: 768px)").matches;
    // Account for fixed overlays: desktop left panel (~360px) + top bar (~60px);
    // mobile bottom sheet covers ~60vh.
    map.flyToBounds(L.latLngBounds(points), {
      paddingTopLeft: isMobileFly ? [40, 100] : [420, 100],
      paddingBottomRight: isMobileFly ? [40, Math.round(window.innerHeight * 0.6)] : [80, 80],
      maxZoom: 8,
      duration: 1,
    });
    setTimeout(() => { isFlyingRef.current = false; }, 1200);
  }, [route]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full absolute inset-0 bg-map"
    />
  );
}
