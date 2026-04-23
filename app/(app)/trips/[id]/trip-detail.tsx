"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTripData, type TripDetail } from "@/lib/hooks/use-trip-data";
import { PlanView } from "./plan-view";
import { cn } from "@/lib/utils";

// Map 번들은 라우트 단 진입 시에만 로드 → Plan 뷰 첫 페인트 빠르게.
const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="h-[60vh] flex items-center justify-center text-xs text-[color:var(--color-fg-muted)]">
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
    <div className="flex-1 px-5 pt-4 pb-24">
      <div className="flex items-center gap-3 mb-3">
        <Link
          href="/"
          aria-label="뒤로"
          className="w-9 h-9 -ml-2 flex items-center justify-center rounded-full text-[color:var(--color-fg-muted)] hover:bg-[color:var(--color-surface)]"
        >
          ←
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold tracking-tight truncate">{effective.title}</h1>
          <p className="text-[11px] text-[color:var(--color-fg-muted)] font-mono">
            {dayMarker(effective.startDate)} — {dayMarker(effective.endDate)} ·{" "}
            {effective.timezone.replace("Asia/", "")}
          </p>
        </div>
        <Link
          href={`/trips/${effective.id}/edit`}
          className="text-xs text-[color:var(--color-fg-muted)] hover:text-white"
        >
          편집
        </Link>
      </div>

      <div className="flex items-center gap-2 text-[10px] font-mono tracking-wider uppercase text-[color:var(--color-fg-muted)] mb-4">
        <span className="px-2 py-1 rounded bg-[color:var(--color-surface)]">
          {effective.days.length} DAYS
        </span>
        <span className="px-2 py-1 rounded bg-[color:var(--color-surface)]">
          {totalPlaces} PLACES
        </span>
        {unassigned > 0 && (
          <span className="px-2 py-1 rounded bg-[color:var(--color-accent-amber)]/10 text-[color:var(--color-accent-amber)]">
            {unassigned} 미배치
          </span>
        )}
      </div>

      <div className="flex gap-1 mb-5 p-1 rounded-full bg-[color:var(--color-surface)] border border-[color:var(--color-border)] w-fit">
        <TabButton active={tab === "plan"} onClick={() => setTab("plan")}>
          Plan
        </TabButton>
        <TabButton active={tab === "map"} onClick={() => setTab("map")}>
          Map
        </TabButton>
      </div>

      {tab === "plan" ? <PlanView trip={effective} /> : <MapView trip={effective} />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-4 py-1.5 rounded-full text-xs font-bold tracking-wide transition",
        active
          ? "bg-[color:var(--color-fg)] text-[color:var(--color-bg)]"
          : "text-[color:var(--color-fg-muted)] hover:text-white",
      )}
    >
      {children}
    </button>
  );
}
