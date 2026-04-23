"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTripData, type TripDetail } from "@/lib/hooks/use-trip-data";
import { PlanView } from "./plan-view";
import { IconButton, Tabs } from "@/components/ui";

const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="mx-4 my-6 h-[60vh] rounded-[var(--radius-xl)] bg-[var(--color-surface)] border border-[var(--color-line)] flex items-center justify-center text-[var(--text-caption)] text-[var(--color-text-3)]">
      지도 로딩 중…
    </div>
  ),
});

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

export function TripDetailClient({ initial }: { initial: TripDetail }) {
  const { data: trip } = useTripData(initial.id, initial);
  const [tab, setTab] = useState<"plan" | "map">("plan");
  const effective = trip ?? initial;

  const totalPlaces = effective.places.length;
  const placedIds = new Set<number>();
  for (const d of effective.days) for (const it of d.items) placedIds.add(it.placeId);
  const unassigned = effective.places.filter((p) => !placedIds.has(p.id)).length;

  return (
    <div className="flex-1 flex flex-col">
      {/* Header */}
      <div className="px-5 pt-4 pb-4 border-b border-[var(--color-line)]">
        <div className="flex items-center gap-2 mb-3">
          <Link href="/" className="-ml-2">
            <IconButton label="뒤로" size="md">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" aria-hidden>
                <path
                  d="M15 18l-6-6 6-6"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </IconButton>
          </Link>

          <div className="flex-1 min-w-0">
            <h1 className="text-[var(--text-title)] font-bold tracking-tight truncate">
              {effective.title}
            </h1>
            <p className="text-[var(--text-micro)] text-[var(--color-text-3)] font-mono mt-0.5">
              {dayMarker(effective.startDate)} – {dayMarker(effective.endDate)} ·{" "}
              {effective.timezone.replace("Asia/", "")}
            </p>
          </div>

          <Link href={`/trips/${effective.id}/edit`}>
            <IconButton label="편집" size="md">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
                <path
                  d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </IconButton>
          </Link>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[var(--text-micro)] font-mono tracking-wider uppercase text-[var(--color-text-3)]">
            <Stat>
              <b className="text-[var(--color-text)] font-semibold">{effective.days.length}</b>{" "}
              days
            </Stat>
            <Stat>
              <b className="text-[var(--color-text)] font-semibold">{totalPlaces}</b>{" "}
              places
            </Stat>
            {unassigned > 0 && (
              <Stat tone="warn">
                <b className="font-semibold">{unassigned}</b> 미배치
              </Stat>
            )}
          </div>

          <Tabs
            value={tab}
            onChange={setTab}
            size="md"
            options={[
              { value: "plan", label: "Plan" },
              { value: "map", label: "Map" },
            ]}
          />
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        {tab === "plan" ? (
          <div className="px-5 pt-5 pb-28">
            <PlanView trip={effective} />
          </div>
        ) : (
          <MapView trip={effective} />
        )}
      </div>
    </div>
  );
}

function Stat({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: "warn";
}) {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)]"
      style={{
        background:
          tone === "warn"
            ? "color-mix(in oklab, var(--color-warn) 14%, transparent)"
            : "var(--color-surface)",
        color: tone === "warn" ? "var(--color-warn)" : undefined,
      }}
    >
      {children}
    </span>
  );
}
