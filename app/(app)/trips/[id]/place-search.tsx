"use client";

// Plan 탭 장소 찾기 — 장소가 많은 긴 여행에서 "그 라멘집 며칠째였지?" 를 바로.
// 이름·별명·주소·메모로 거르고 ("라멘" 메모만 달아 둔 곳도), 고르면 그 행으로 스크롤 + 잠깐 강조 (onPick).
import { Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { TripDetail } from "@/lib/hooks/use-trip-data";
import { placeLabel, placeSubLabel } from "@/lib/place-label";

export function PlaceSearch({ trip, onPick }: { trip: TripDetail; onPick: (placeId: number) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const dayOf = useMemo(() => {
    // 같은 장소가 여러 날에 있을 수 있음 → Day 번호 목록
    const m = new Map<number, number[]>();
    trip.days.forEach((d, i) =>
      d.items.forEach((it) => {
        const list = m.get(it.placeId) ?? [];
        if (!list.includes(i + 1)) list.push(i + 1);
        m.set(it.placeId, list);
      }),
    );
    return m;
  }, [trip.days]);

  const results = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return [];
    // 정확히 같은 이름 → 이름이 그걸로 시작 → 이름에 포함 → 주소·메모에만 있음 순.
    // 예전엔 저장 순서라 '가게 4'를 치면 가게 41·42·43 뒤에 나왔고, Enter 는 첫 결과로 갔음.
    const rank = (p: TripDetail["places"][number]) => {
      const names = [p.alias, p.name].filter(Boolean).map((v) => v!.toLowerCase());
      if (names.some((n) => n === k)) return 0;
      if (names.some((n) => n.startsWith(k))) return 1;
      if (names.some((n) => n.includes(k))) return 2;
      return [p.address, p.notes].some((v) => v?.toLowerCase().includes(k)) ? 3 : -1;
    };
    return trip.places
      .map((p) => ({ p, r: rank(p) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || (a.p.alias ?? a.p.name).length - (b.p.alias ?? b.p.name).length)
      .map((x) => x.p)
      .slice(0, 8);
  }, [q, trip.places]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        className="pressable tap-target inline-flex items-center gap-1 text-micro text-[var(--color-text-3)] hover:text-[var(--color-text)] px-1"
      >
        <Search aria-hidden className="w-3.5 h-3.5" />
        장소 찾기
      </button>
    );
  }
  return (
    <div className="relative flex-1">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && !e.nativeEvent.isComposing && results[0]) {
              onPick(results[0].id);
              setOpen(false);
              setQ("");
            }
          }}
          type="search"
          enterKeyHint="search"
          placeholder="장소 이름·주소로 찾기"
          aria-label="장소 찾기"
          className="flex-1 min-w-0 h-9 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface)] border border-[var(--color-line)] text-body-s outline-none focus:border-[var(--color-cyan)]"
        />
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setQ("");
          }}
          className="pressable tap-target text-micro text-[var(--color-text-3)] px-1"
        >
          닫기
        </button>
      </div>
      {q.trim() && (
        <ul
          aria-label="찾은 장소"
          className="absolute z-40 left-0 right-0 mt-1 rounded-[var(--radius-md)] border border-[var(--color-line-2)] bg-[var(--color-overlay)] on-overlay shadow-[var(--shadow-float)] overflow-hidden"
        >
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-caption text-[var(--color-text-3)]">없어</li>
          ) : (
            results.map((p) => {
              const days = dayOf.get(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(p.id);
                      setOpen(false);
                      setQ("");
                    }}
                    className="pressable w-full text-left px-3 py-2 flex items-baseline gap-2 hover:bg-[var(--color-elevated)]"
                  >
                    <span className="shrink-0 font-mono text-micro text-[var(--color-cyan)] w-12">
                      {days ? `DAY ${days.join("·")}` : "미정"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-s">{placeLabel(p)}</span>
                      {placeSubLabel(p) && (
                        <span className="block truncate text-micro text-[var(--color-text-3)]">{placeSubLabel(p)}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
