"use client";

// 발자취 — 여행 후 회고 화면의 지도 + Day 별 동선. 다녀온 곳만 (체크를 안 썼으면 계획 전부).
import { useEffect, useMemo, useState } from "react";
import { Play, Square } from "lucide-react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { footprint } from "@/lib/footprint";
import { formatKm } from "@/lib/geo";
import { formatDayMarker } from "@/lib/trip-helpers";
import { useShareText } from "@/lib/hooks/use-share-text";
import { LazyMapView } from "./map-view-lazy";

const noop = () => {};
// 한 달 살기는 30줄 — 처음엔 이만큼만
const FOLD = 7;

export function Footprint({ trip }: { trip: TripDetail }) {
  const fp = useMemo(() => footprint(trip), [trip]);
  // 지도엔 발자취에 든 곳만 — '날짜 미정'·안 간 곳 핀은 뺌
  const mapTrip = useMemo(() => {
    const keep = new Set(fp.days.flatMap((d) => d.stops.map((s) => s.placeId)));
    return {
      ...trip,
      places: trip.places.filter((p) => keep.has(p.id)),
      days: trip.days.map((d) => ({ ...d, items: d.items.filter((it) => (!fp.visitedOnly || it.visitedAt) && keep.has(it.placeId)) })),
    };
  }, [trip, fp]);
  const [all, setAll] = useState(false);
  // 재생 — 지도에 찍히는 순서(Day 순, 좌표 있는 곳)대로 하나씩. step = 지금까지 찍은 개수.
  const flat = useMemo(() => {
    const hasPos = new Set(trip.places.filter((p) => p.lat != null && p.lng != null).map((p) => p.id));
    return fp.days.flatMap((d) => d.stops.filter((s) => hasPos.has(s.placeId)).map((s) => ({ dayIdx: d.dayIdx, date: d.date, label: s.label })));
  }, [fp, trip.places]);
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    if (step == null) return;
    // 끝나면 잠깐 전체를 보여 주고 원래대로. 한 달 치(100곳+)도 20초 안쪽으로.
    const done = step >= flat.length;
    const t = setTimeout(() => setStep(done ? null : step + 1), done ? 1500 : Math.min(700, Math.max(150, 20000 / flat.length)));
    return () => clearTimeout(t);
  }, [step, flat.length]);
  const cur = step != null && step > 0 ? flat[Math.min(step, flat.length) - 1] : null;
  const shareText = useShareText();
  if (fp.days.length === 0) return null;
  const busiest = fp.days.reduce((m, d) => (d.stops.length > m.stops.length ? d : m));
  const shown = all ? fp.days : fp.days.slice(0, FOLD);

  return (
    <section aria-label="발자취" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-surface)] overflow-hidden">
      <div className="p-4 pb-3 flex items-start justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-1">
          <span className="text-caption font-semibold text-[var(--color-text-3)]">발자취</span>
          <span className="font-semibold tabular-nums">
            {fp.places}곳 · {fp.days.length}일{fp.km >= 1 && ` · 이동 약 ${formatKm(fp.km)}`}
          </span>
          <span className="text-body-s text-[var(--color-text-2)] tabular-nums">
            {fp.visitedOnly ? "다녀온 곳만" : "계획한 곳 전부"} · 가장 바빴던 날 Day {busiest.dayIdx + 1} ({busiest.stops.length}곳)
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            void shareText({
              title: `${trip.title} 발자취`,
              text: [
                `${trip.title} 발자취 — ${fp.places}곳`,
                ...fp.days.map((d) => `Day ${d.dayIdx + 1} (${formatDayMarker(d.date)}) ${d.stops.map((s) => s.label).join(" → ")}`),
              ].join("\n"),
              copied: "발자취를 복사했어",
            })
          }
          className="pressable tap-target shrink-0 text-micro text-[var(--color-cyan)]"
        >
          공유
        </button>
      </div>
      <div className="relative h-60 has-[[data-map-down]]:h-9">
        {flat.length >= 2 && (
          <button
            // 지도를 못 불러왔으면 재생할 것도 없음
            type="button"
            onClick={() => setStep(step == null ? 0 : null)}
            aria-label={step == null ? "발자취 재생" : "재생 멈춤"}
            className="pressable tap-target [:has([data-map-down])>&]:hidden absolute z-[1] left-3 top-3 h-9 px-3 rounded-[var(--radius-pill)] inline-flex items-center gap-1.5 border border-[var(--color-line-2)] backdrop-blur text-caption font-semibold"
            style={{ background: "color-mix(in oklab, var(--color-app) 90%, transparent)", boxShadow: "var(--shadow-2)" }}
          >
            {step == null ? <Play aria-hidden className="w-3.5 h-3.5" /> : <Square aria-hidden className="w-3.5 h-3.5" />}
            {step == null ? "재생" : cur ? <span className="max-w-[11rem] truncate tabular-nums">Day {cur.dayIdx + 1} · {cur.label}</span> : "시작"}
          </button>
        )}
        <LazyMapView
          reveal={step ?? undefined}
          trip={mapTrip}
          compact
          hideDayTabs
          dayIdx="all"
          onDayIdxChange={noop}
          selectedPlaceId={null}
          onSelectPlace={noop}
          onBackToPlan={noop}
        />
      </div>
      <ol className="px-4 py-2">
        {shown.map((d) => (
          <li key={d.dayIdx} className="py-2 border-t border-[var(--color-line)] first:border-t-0">
            <div className="text-micro font-semibold text-[var(--color-text-3)] tabular-nums">
              Day {d.dayIdx + 1} · {formatDayMarker(d.date)}
              {d.km >= 1 && ` · ${formatKm(d.km)}`}
            </div>
            <div className="text-body-s text-[var(--color-text-2)] leading-relaxed">
              {d.stops.map((s, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-[var(--color-text-4)]"> → </span>}
                  {s.label}
                  {s.rating != null && s.rating >= 4 && <span className="text-[var(--color-amber)]"> ★{s.rating}</span>}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {fp.days.length > FOLD && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="pressable tap-target w-full h-10 border-t border-[var(--color-line)] text-caption font-semibold text-[var(--color-text-3)]"
        >
          {all ? "접기" : `나머지 ${fp.days.length - FOLD}일 더 보기`}
        </button>
      )}
    </section>
  );
}
