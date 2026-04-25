"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useTripData, type TripDetail } from "@/lib/hooks/use-trip-data";
import { PlanView } from "./plan-view";
import { IconButton, Tabs } from "@/components/ui";
import { useToast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const MapView = dynamic(() => import("./map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => (
    <div className="mx-5 my-5 h-[60vh] rounded-[var(--radius-xl)] bg-[var(--color-surface)] border border-[var(--color-line)] flex items-center justify-center text-[var(--text-caption)] text-[var(--color-text-3)]">
      지도 로딩 중…
    </div>
  ),
});

const weekday = ["일", "월", "화", "수", "목", "금", "토"];
function dayMarker(iso: string) {
  const d = new Date(iso);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday[d.getUTCDay()]}`;
}

// 오늘이 어느 Day 인지 계산 (Trip.timezone 기준).
// Day.date 는 UTC 자정으로 저장된 해당 날짜. 현지 기준의 "오늘"을
// 같은 UTC 자정 문자열로 변환해서 매칭.
function todayDayIndex(days: TripDetail["days"], timezone: string): number {
  try {
    const now = new Date();
    // Intl 로 현지 YYYY-MM-DD 추출
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const localISO = fmt.format(now);
    for (let i = 0; i < days.length; i += 1) {
      const dayISO = days[i].date.slice(0, 10);
      if (dayISO === localISO) return i;
    }
    return -1;
  } catch {
    return -1;
  }
}

type Props = {
  initial: TripDetail;
  flash?: "created" | "updated" | null;
};

export function TripDetailClient({ initial, flash }: Props) {
  const { data: trip } = useTripData(initial.id, initial);
  const [tab, setTab] = useState<"plan" | "map">("plan");
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(null);
  const { show } = useToast();
  const effective = trip ?? initial;

  // 생성/수정 직후 한 번만 토스트
  useEffect(() => {
    if (flash === "created") {
      show({
        variant: "success",
        title: "여행이 만들어졌어",
        description: "이제 후보지를 추가하고 Day에 배치해봐.",
      });
    } else if (flash === "updated") {
      show({
        variant: "success",
        title: "여행 정보 저장됨",
      });
    }
    // flash 는 URL 에서 온 값이라 재실행 없음
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flash]);

  const totalPlaces = effective.places.length;
  const placedIds = new Set<number>();
  for (const d of effective.days) for (const it of d.items) placedIds.add(it.placeId);
  const unassigned = effective.places.filter((p) => !placedIds.has(p.id)).length;
  const todayIdx = todayDayIndex(effective.days, effective.timezone);

  return (
    <div className="flex-1 flex flex-col">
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

        <div className="flex items-center gap-3">
          {/* stats — 가로 스크롤 대신 flex-wrap 으로 자연스럽게 2줄 래핑. 좁은 폭에서 공간이
              모자라면 칩이 다음 줄로 떨어지고 Tabs 는 shrink-0 으로 오른쪽 고정. */}
          <div className="flex-1 min-w-0 flex items-center gap-x-2.5 gap-y-1.5 flex-wrap text-[var(--text-micro)] font-mono tracking-wider uppercase text-[var(--color-text-3)]">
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
            {todayIdx >= 0 && (
              <Stat tone="live">
                TODAY · D{todayIdx + 1}
              </Stat>
            )}
          </div>

          <div className="shrink-0">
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
      </div>

      <div className="flex-1 flex flex-col">
        {tab === "plan" ? (
          <div className="px-5 pt-5 pb-28">
            <PlanView
              trip={effective}
              todayIdx={todayIdx}
              selectedPlaceId={selectedPlaceId}
              onFocusMap={(placeId) => {
                setSelectedPlaceId(placeId);
                setTab("map");
              }}
            />
          </div>
        ) : (
          <MapView
            trip={effective}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={(id) => {
              setSelectedPlaceId(id);
            }}
            onBackToPlan={(placeId) => {
              setSelectedPlaceId(placeId);
              setTab("plan");
            }}
          />
        )}
      </div>
    </div>
  );
}

function Stat({
  children,
  tone,
  className,
}: {
  children: React.ReactNode;
  tone?: "warn" | "live";
  className?: string;
}) {
  const style =
    tone === "warn"
      ? {
          background:
            "color-mix(in oklab, var(--color-warn) 14%, transparent)",
          color: "var(--color-warn)",
        }
      : tone === "live"
        ? {
            background:
              "color-mix(in oklab, var(--color-cyan) 18%, transparent)",
            color: "var(--color-cyan)",
          }
        : {
            background: "var(--color-elevated)",
            // 헤더 배경과 같은 surface 이면 칩끼리 한 덩어리로 보여 — elevated + 보더 로 분리.
            boxShadow: "inset 0 0 0 1px var(--color-line)",
          };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] whitespace-nowrap shrink-0",
        className,
      )}
      style={style}
    >
      {children}
    </span>
  );
}
