"use client";

import { useEffect, useState } from "react";
import type { Feed } from "@/lib/types";
import { PLANE_PATH } from "@/lib/plane";

interface Props {
  feed: Extract<Feed, { status: "waking" | "down" }>;
  onRetry: () => void;
}

const SLOW_AFTER_S = 4;

export default function FirstLoadOverlay({ feed, onRetry }: Props) {
  const startedAt = feed.status === "waking" ? feed.startedAt : null;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return (
    <div className="absolute inset-0 z-[950] flex items-center justify-center bg-map/60 px-4">
      <div
        role={feed.status === "down" ? "alert" : "status"}
        className="panel w-full max-w-sm rounded-[14px] px-6 py-7 text-center"
      >
        <div className={`mx-auto h-10 w-10 text-accent ${feed.status === "waking" ? "animate-pulse" : ""}`}>
          <svg viewBox="0 0 32 32" fill="currentColor">
            <path d={PLANE_PATH} />
          </svg>
        </div>
        {feed.status === "waking" ? (
          <>
            <p className="mt-4 text-[17px] font-bold">
              Connecting to live flight data…
            </p>
            {elapsed >= SLOW_AFTER_S && (
              <>
                <p className="mt-2 text-[14px] text-label2">
                  The server is waking up. The first load can take up to 20 seconds.
                </p>
                <p className="mt-3 text-[13px] tabular-nums text-label2">
                  {elapsed} s
                </p>
              </>
            )}
          </>
        ) : (
          <>
            <p className="mt-4 text-[17px] font-bold">
              Couldn&apos;t reach flight data
            </p>
            <p className="mt-2 text-[13px] text-label2">{feed.message}</p>
            <button
              onClick={onRetry}
              className="mt-5 min-h-[44px] w-full rounded-[8px] bg-accent px-6 text-[16px] font-bold text-white dark:text-map transition-opacity hover:opacity-90"
            >
              Retry
            </button>
          </>
        )}
      </div>
    </div>
  );
}
