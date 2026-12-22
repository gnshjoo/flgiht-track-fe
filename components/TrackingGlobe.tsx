"use client";

import { useEffect, useRef, useCallback } from "react";
import type { DivIcon, Map as LeafletMap, LayerGroup, Marker, TileLayer } from "leaflet";
import { AircraftState, Bounds, Route } from "@/lib/types";
import { airlineOf, flightLabel } from "@/lib/flight";
import { PLANE_PATH, SHAPES, aircraftKind } from "@/lib/plane";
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
function planeIcon(L: L, ac: AircraftState, sel: boolean, isMobile: boolean): DivIcon {
  const shape = SHAPES[aircraftKind(ac.typeCode)];
  const sz = Math.round(glyphSize(sel, isMobile) * shape.scale);
  const total = iconBox(sel, isMobile);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="plane ${sel ? "plane-selected" : ""}" width="${sz}" height="${sz}" viewBox="0 0 32 32" style="transform:rotate(${ac.heading ?? 0}deg)"><path d="${shape.path}"/></svg>`;
  return L.divIcon({
    className: "",
    iconSize: [total, total],
    iconAnchor: [total / 2, total / 2],
    html: `<div class="grid place-items-center" style="width:${total}px;height:${total}px">${svg}</div>`,
  });
}

// The badge sits on the airport and so hides the basemap's own city label; the chip names the place instead.
function airportMarker(L: L, lat: number, lng: number, code: string, name: string | null | undefined) {
  const html = document.createElement("div");
  html.className = "airport-marker";
  html.innerHTML = AIRPORT_SVG;
  const chip = document.createElement("div");
  chip.className = "airport-label";
  const codeEl = document.createElement("b");
  codeEl.textContent = code;
  chip.append(codeEl);
  if (name) {
    const nameEl = document.createElement("span");
    nameEl.textContent = name;
    chip.append(nameEl);
  }
  html.append(chip);
  return L.marker([lat, lng], {
    icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html }),
    interactive: false,
    zIndexOffset: 900,
  });
}

// Labels ride under every plane from this zoom; the logo joins at the map's max zoom.
const LABEL_ZOOM = 7;

// The logo service pads each mark differently inside its canvas; cropping to the opaque pixels lets
// every logo fill the same plate.
const trimmedLogos = new Map<string, string>();
function trimLogo(img: HTMLImageElement, key: string): string | null {
  const { naturalWidth: w, naturalHeight: h } = img;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx || !w || !h) return null;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, w, h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 16) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d")?.drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  const url = out.toDataURL();
  trimmedLogos.set(key, url);
  return url;
}

function planeLabel(ac: AircraftState): HTMLElement {
  const el = document.createElement("div");
  const airline = airlineOf(ac.callsign);
  if (airline) {
    const logo = document.createElement("img");
    logo.className = "plane-logo";
    logo.alt = "";
    logo.loading = "lazy"; // hidden below max zoom, so it is only fetched once it shows
    const trimmed = trimmedLogos.get(airline.iata);
    if (trimmed) {
      logo.src = trimmed;
    } else {
      logo.crossOrigin = "anonymous";
      logo.onload = () => {
        const url = trimmedLogos.get(airline.iata) ?? trimLogo(logo, airline.iata);
        if (url && logo.src !== url) logo.src = url;
      };
      logo.src = `https://pics.avs.io/320/96/${airline.iata}.png`;
    }
    el.append(logo);
  }
  const number = document.createElement("b");
  number.textContent = flightLabel(ac);
  el.append(number);
  if (airline) {
    const name = document.createElement("span");
    name.className = "plane-airline";
    name.textContent = airline.name;
    el.append(name);
  }
  return el;
}

// Greedy placement: a label that would overlap one already shown is hidden, so dense airspace stays readable.
function declutterLabels(container: HTMLElement) {
  const labels = Array.from(container.querySelectorAll<HTMLElement>(".plane-tooltip"));
  labels.forEach((el) => el.classList.remove("is-culled"));
  if (!container.classList.contains("zoom-labels")) return;
  const placed: DOMRect[] = [];
  for (const el of labels) {
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    if (placed.some((p) => r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top)) {
      el.classList.add("is-culled");
    } else {
      placed.push(r);
    }
  }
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
  const markersRef = useRef(new Map<string, { marker: Marker; key: string; labelKey: string }>());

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

      const syncZoomClasses = () => {
        const z = map.getZoom();
        map.getContainer().classList.toggle("zoom-labels", z >= LABEL_ZOOM);
        map.getContainer().classList.toggle("zoom-max", z >= map.getMaxZoom());
      };
      map.on("zoomend", syncZoomClasses);
      syncZoomClasses();
      map.on("zoomend moveend", () => declutterLabels(map.getContainer()));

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
      const key = `${ac.heading ?? 0}|${ac.typeCode}|${sel}|${isMobile}`;
      const labelKey = `${flightLabel(ac)}|${ac.callsign}`;
      const entry = markers.get(ac.icao24);

      if (!entry) {
        const icon = planeIcon(L, ac, sel, isMobile);
        const marker = L.marker([ac.latitude, ac.longitude], {
          icon,
          zIndexOffset: sel ? 1000 : 0,
        });
        marker.bindTooltip(planeLabel(ac), {
          permanent: true,
          direction: "bottom",
          offset: L.point(0, iconBox(sel, isMobile) / 2),
          className: "plane-tooltip",
        });
        // Below LABEL_ZOOM the label is hidden by CSS; hovering reveals it.
        marker.on("mouseover", () => marker.getTooltip()?.getElement()?.classList.add("is-hover"));
        marker.on("mouseout", () => marker.getTooltip()?.getElement()?.classList.remove("is-hover"));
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
        markers.set(ac.icao24, { marker, key, labelKey });
        continue;
      }

      const { marker } = entry;
      marker.setLatLng([ac.latitude, ac.longitude]);
      if (entry.key !== key) {
        const icon = planeIcon(L, ac, sel, isMobile);
        marker.setIcon(icon);
        marker.setZIndexOffset(sel ? 1000 : 0);
        const tooltip = marker.getTooltip();
        if (tooltip) tooltip.options.offset = L.point(0, iconBox(sel, isMobile) / 2);
        entry.key = key;
      }
      if (entry.labelKey !== labelKey) {
        marker.setTooltipContent(planeLabel(ac));
        entry.labelKey = labelKey;
      }
    }

    markers.forEach(({ marker }, id) => {
      if (visibleIds.has(id)) return;
      layer.removeLayer(marker);
      markers.delete(id);
    });
    const map = mapRef.current;
    if (map) requestAnimationFrame(() => declutterLabels(map.getContainer()));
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
      const depLng = unwrapLng(dep.lng, first.lng);
      // Receivers often pick a flight up after take-off; dash the unseen stretch from the airport.
      if (line.length) {
        L.polyline([L.latLng(dep.lat, depLng), L.latLng(first.lat, first.lng)], {
          className: "route-line",
          weight: 2.5,
          opacity: 0.6,
          dashArray: "2 8",
        }).addTo(layer);
      }
      airportMarker(L, dep.lat, depLng, route.departure ?? "", route.schedule?.departure.airportName ?? dep.name).addTo(layer);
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
      airportMarker(L, arr.lat, lng, route.arrival ?? "", route.schedule?.arrival.airportName ?? arr.name).addTo(layer);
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

    if (!savedViewRef.current) savedViewRef.current = { center: map.getCenter(), zoom: map.getZoom() };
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

  // Closing a flight returns to the view the user had before it, then reloads the planes there.
  const savedViewRef = useRef<{ center: import("leaflet").LatLng; zoom: number } | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    const saved = savedViewRef.current;
    if (route || !map || !saved) return;
    savedViewRef.current = null;
    isFlyingRef.current = true;
    map.flyTo(saved.center, saved.zoom, { duration: 1 });
    map.once("moveend", () => {
      isFlyingRef.current = false;
      emitBounds();
    });
  }, [route, emitBounds]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full absolute inset-0 bg-map"
    />
  );
}
