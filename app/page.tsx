"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import { AircraftInfo, AircraftResponse, AircraftState, AirportPoint, Bounds, Feed, Route } from "@/lib/types";
import {
  fetchAircraft,
  fetchAircraftByCallsign,
  fetchAircraftInfo,
  fetchTrack,
  fetchAirport,
} from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageToggle from "@/components/LanguageToggle";
import FirstLoadOverlay from "@/components/FirstLoadOverlay";
import FlightPanel from "@/components/FlightPanel";
import { useI18n } from "@/lib/i18n-context";
import type { FeedError } from "@/lib/messages";

const TrackingMap = dynamic(() => import("@/components/TrackingGlobe"), {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  const { t } = useI18n();
  return (
    <div className="w-full h-full flex items-center justify-center bg-map">
      <div className="text-label2 text-sm animate-pulse">{t.loadingMap}</div>
    </div>
  );
}

type Selection = { icao24: string; snapshot: AircraftState } | null;

const NO_AIRCRAFT: AircraftState[] = [];
// A cold backend on Vercel can take 20 s; past this the request is a failure, not a wait.
const FETCH_TIMEOUT_MS = 45_000;
const SCHEDULE_REFRESH_MS = 120_000;

export default function TrackingPage() {
  const { locale, t } = useI18n();
  const [feed, setFeed] = useState<Feed>(() => ({ status: "waking", startedAt: Date.now() }));
  const [selection, setSelection] = useState<Selection>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMode, setSearchMode] = useState(false);
  const [aircraftInfo, setAircraftInfo] = useState<AircraftInfo | null | undefined>(undefined);

  const fetchRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const boundsRef = useRef<Bounds | null>(null);
  const selectedIcaoRef = useRef<string | null>(null);

  const loadFeed = useCallback(
    async (request: (signal: AbortSignal) => Promise<AircraftResponse>, failError: FeedError) => {
      fetchRef.current?.abort();
      const ctrl = new AbortController();
      fetchRef.current = ctrl;
      const timer = setTimeout(
        () => ctrl.abort(new DOMException("timeout", "TimeoutError")),
        FETCH_TIMEOUT_MS
      );
      setFeed((f) => (f.status === "live" ? { ...f, refreshing: true } : f));
      try {
        const data = await request(ctrl.signal);
        setFeed({
          status: "live",
          aircraft: data.aircraft,
          updatedAt: new Date(),
          refreshing: false,
          staleError: null,
        });
      } catch {
        if (ctrl.signal.aborted && ctrl.signal.reason?.name !== "TimeoutError") return;
        setFeed((f) =>
          f.status === "live"
            ? { ...f, refreshing: false, staleError: failError }
            : { status: "down", error: failError }
        );
      } finally {
        clearTimeout(timer);
      }
    },
    []
  );

  const loadForBounds = useCallback(
    (bounds: Bounds) =>
      loadFeed((signal) => fetchAircraft(bounds, signal), "loadFailed"),
    [loadFeed]
  );

  const reload = useCallback(() => {
    if (boundsRef.current) loadForBounds(boundsRef.current);
  }, [loadForBounds]);

  const retryFirstLoad = useCallback(() => {
    if (!boundsRef.current) return;
    setFeed({ status: "waking", startedAt: Date.now() });
    loadForBounds(boundsRef.current);
  }, [loadForBounds]);

  const handleBoundsChange = useCallback(
    (bounds: Bounds) => {
      boundsRef.current = bounds;
      loadForBounds(bounds);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(reload, 60000);
    },
    [loadForBounds, reload]
  );

  const handleSelect = useCallback(async (ac: AircraftState | null) => {
    selectedIcaoRef.current = ac?.icao24 ?? null;
    setAircraftInfo(undefined);
    if (!ac) {
      setSelection(null);
      setRoute(null);
      return;
    }
    const icao24 = ac.icao24;
    setSelection({ icao24, snapshot: ac });
    setRoute({ icao24, status: "loading", path: [], departure: null, arrival: null, departureAirport: null, arrivalAirport: null });

    const patchRoute = (patch: Partial<Route>) =>
      setRoute((r) => (r?.icao24 === icao24 ? { ...r, ...patch } : r));

    fetchTrack(icao24)
      .then((track) => {
        patchRoute({
          status: "ready",
          path: track.path,
          departure: track.estDepartureAirport ?? null,
          arrival: track.estArrivalAirport ?? null,
          schedule: track.schedule ?? null,
        });
        const locate = (code: string | null, key: "departureAirport" | "arrivalAirport") => {
          if (!code) return;
          fetchAirport(code).then((airport: AirportPoint | null) => {
            if (airport) patchRoute({ [key]: airport });
          });
        };
        locate(track.estDepartureAirport, "departureAirport");
        locate(track.estArrivalAirport, "arrivalAirport");
      })
      .catch(() => patchRoute({ status: "failed" }));
    fetchAircraftInfo(icao24).then((info) => {
      if (selectedIcaoRef.current === icao24) setAircraftInfo(info);
    });
  }, []);

  const handleSearch = useCallback(
    (query: string) => {
      if (!query.trim()) {
        setSearchMode(false);
        reload();
        return;
      }
      setSearchMode(true);
      if (timerRef.current) clearInterval(timerRef.current);
      loadFeed(async (signal) => {
        const data = await fetchAircraftByCallsign(query.trim(), signal);
        // A flight number is looked up worldwide, so the one match may be off the current map.
        if (data.aircraft.length === 1) handleSelect(data.aircraft[0]);
        return data;
      }, "searchFailed");
    },
    [loadFeed, reload, handleSelect]
  );

  // Delays and gates change in flight; refresh the open flight's schedule and trace.
  const selectedIcao = selection?.icao24 ?? null;
  const routeReady = route?.status === "ready";
  useEffect(() => {
    if (!selectedIcao || !routeReady) return;
    const id = setInterval(() => {
      fetchTrack(selectedIcao)
        .then((track) =>
          setRoute((r) =>
            r?.icao24 === selectedIcao ? { ...r, path: track.path, schedule: track.schedule ?? r.schedule } : r
          )
        )
        .catch(() => {});
    }, SCHEDULE_REFRESH_MS);
    return () => clearInterval(id);
  }, [selectedIcao, routeReady]);

  const aircraft = feed.status === "live" ? feed.aircraft : NO_AIRCRAFT;
  const selected =
    selection && (aircraft.find((a) => a.icao24 === selection.icao24) ?? selection.snapshot);

  return (
    <main className="relative w-screen h-dvh overflow-hidden bg-map text-label">
      <TrackingMap
        aircraft={aircraft}
        selected={selected}
        route={route}
        onSelectAircraft={handleSelect}
        onBoundsChange={handleBoundsChange}
      />

      {/* Search bar */}
      <div className="panel absolute top-3 md:top-4 left-3 right-3 md:right-auto md:left-4 md:w-[380px] z-[1000] flex items-center gap-1 pl-4 pr-1 h-[52px] rounded-[8px] has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent">
        <form
          role="search"
          className="flex-1 flex items-center gap-2.5 min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(searchQuery);
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="shrink-0 text-label2" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.8-3.8" />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchLabel}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 min-w-0 bg-transparent outline-none text-[16px] placeholder:text-label2"
          />
          {searchMode && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchMode(false);
                reload();
              }}
              className="shrink-0 h-11 px-2 rounded-[8px] text-[15px] font-bold text-accent"
            >
              {t.clear}
            </button>
          )}
        </form>
        <LanguageToggle />
        <ThemeToggle />
      </div>

      {feed.status !== "live" && <FirstLoadOverlay feed={feed} onRetry={retryFirstLoad} />}

      {selected && (
        <FlightPanel
          aircraft={selected}
          info={aircraftInfo}
          route={route}
          onClose={() => handleSelect(null)}
        />
      )}

      {/* Feed status; on phones the sheet takes its place */}
      {feed.status === "live" && (
        <div
          role="status"
          className={`panel absolute left-1/2 -translate-x-1/2 bottom-6 z-[900] items-center gap-2 whitespace-nowrap px-4 h-11 rounded-[8px] text-[13px] tabular-nums ${
            selected ? "hidden md:flex" : "flex"
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${feed.staleError ? "bg-minor" : "bg-ontime"} ${feed.refreshing ? "animate-pulse" : ""}`} />
          <span className="font-bold">
            {(searchMode ? t.foundCount : t.aircraftCount)(feed.aircraft.length.toLocaleString(locale))}
          </span>
          {feed.staleError ? (
            <>
              <span className="text-label2">{t.updateFailed}</span>
              <button onClick={reload} className="h-11 font-bold text-accent">
                {t.retry}
              </button>
            </>
          ) : (
            <span className="text-label2">
              {feed.refreshing ? t.updating : t.updated(feed.updatedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }))}
            </span>
          )}
        </div>
      )}
    </main>
  );
}
