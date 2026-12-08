"use client";

// 새 장소를 target Day 에 추가하는 시트.
// 검색 결과 탭 → 즉시 저장 (단일 경로). 카테고리/메모 등 세부 편집은 추가된 row 를
// 다시 탭해 통합 편집 시트(DayItemDialog) 로 진입.
import { useState, useEffect, useRef, useCallback } from "react";
import {
  usePlacesAutocomplete,
  inferCategory,
  type AutocompletePrediction,
} from "@/lib/hooks/use-places-autocomplete";
import {
  useCreatePlace,
  useLayoutMutation,
  tripKey,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import type { TripLayout, DayItemLayout } from "@/lib/schemas/layout";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { searchBias } from "@/lib/search-bias";
import { useToast } from "@/lib/toast";
import { Input, DraggableSheet } from "@/components/ui";

export function PlaceDialog({
  tripId,
  open,
  onOpenChange,
  dayId,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  // null = 날짜 미정 ("가고 싶은 곳") — 장소만 만들고 어느 Day 에도 넣지 않음.
  dayId: number | null;
}) {
  const [query, setQuery] = useState("");
  // 추가 중인 prediction placeId — 항목별 spinner / disabled 표시용.
  const [addingId, setAddingId] = useState<string | null>(null);

  const createMut = useCreatePlace(tripId);
  const layoutMut = useLayoutMutation(tripId);
  const qc = useQueryClient();
  const { show } = useToast();

  // target Day 라벨 (토스트·헤더용)
  const cachedTrip = qc.getQueryData<TripDetail>(tripKey(tripId));
  const targetDayLabel = (() => {
    if (dayId == null) return "날짜 미정";
    const day = cachedTrip?.days.find((d) => d.id === dayId);
    return day ? `Day ${day.order + 1}` : "Day";
  })();
  // 이미 이 여행에 있는 장소 (Google place_id 기준) → 검색 결과에 "Day 2 에 있음" 표시.
  // 같은 곳을 두 번 넣는 실수를 막되, 일부러 두 날 가는 경우도 있어 추가 자체는 허용.
  const existingWhere = new Map<string, string>();
  if (cachedTrip) {
    for (const p of cachedTrip.places) {
      if (!p.googlePlaceId) continue;
      const di = cachedTrip.days.findIndex((d) => d.items.some((it) => it.placeId === p.id));
      existingWhere.set(p.googlePlaceId, di >= 0 ? `Day ${di + 1} 에 있음` : "날짜 미정에 있음");
    }
  }

  // 새 Place 를 target Day 의 끝에 DayItem 으로 추가하는 layout 패치.
  // createMut 이후 호출 — qc 에 새 Place 가 invalidate-refetch 되기 전이라도
  // placeId 만 알면 layout 만 갱신해 서버에서 reconcile.
  async function appendPlaceToTargetDay(newPlaceId: number) {
    const trip = qc.getQueryData<TripDetail>(tripKey(tripId));
    if (!trip || dayId == null) return;
    const layout: TripLayout = {
      days: trip.days.map((d) => {
        const items = d.items.map<DayItemLayout>((it) => ({
          id: it.id > 0 ? it.id : undefined,
          placeId: it.placeId,
          startTime: it.startTime,
          durationMin: it.durationMin,
          memo: it.memo,
        }));
        if (d.id === dayId) {
          items.push({
            placeId: newPlaceId,
            startTime: null,
            durationMin: null,
            memo: null,
          });
        }
        return { dayId: d.id, items };
      }),
    };
    await layoutMut.mutateAsync(layout);
  }

  // 검색 input ref — 시트 열림과 quick add 후 자동 focus.
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { ready, predictions, loading, error, search, clear, getDetails } =
    usePlacesAutocomplete();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (query.trim()) {
        const t = qc.getQueryData<TripDetail>(tripKey(tripId));
        search(query, t ? searchBias(t.places, t.timezone) : null);
      }
      else clear();
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, ready, search, clear, qc, tripId]);

  // 검색 결과 탭 → form 입력 단계 생략하고 즉시 저장. 시트는 유지하여 연속 추가 가능.
  const quickAddFromPrediction = useCallback(
    async (p: AutocompletePrediction) => {
      if (addingId) return; // 중복 방지
      setAddingId(p.placeId);
      try {
        const details = await getDetails(p.placeId);
        if (!details) {
          setAddingId(null);
          return;
        }
        const inferredName = details.name || p.mainText;
        const created = await createMut.mutateAsync({
          name: inferredName,
          address: details.address ?? p.secondaryText ?? null,
          lat: details.lat ?? null,
          lng: details.lng ?? null,
          category: inferCategory(details.types),
          link: null,
          notes: null,
          googlePlaceId: details.placeId,
        });
        await appendPlaceToTargetDay(created.id);
        show({
          variant: "success",
          title: dayId == null ? "날짜 미정으로 모아둠" : `${targetDayLabel} 에 추가됨`,
          description: inferredName,
        });
        setQuery("");
        clear();
        // 다음 검색 바로 가능하게 input 다시 focus.
        searchInputRef.current?.focus();
      } catch {
        /* useCreatePlace onError 가 토스트 처리 */
      } finally {
        setAddingId(null);
      }
    },
    // appendPlaceToTargetDay 는 closure 로 dayId/qc 참조
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [addingId, getDetails, createMut, show, clear, dayId],
  );

  // 시트가 열리는 순간 검색어 초기화 (렌더 중 조정 패턴 — effect 안 setState 회피).
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setQuery("");
  }

  useEffect(() => {
    if (!open) return;
    clear();
    // 시트 진입 모션 끝난 뒤 검색창 focus → 즉시 입력 가능.
    // iOS Safari 는 user gesture 외 focus 시 키보드를 띄우지 않지만
    // 데스크탑/Android 에선 흐름 단축됨.
    const t = setTimeout(() => searchInputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [open, clear]);

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      title={dayId == null ? "가고 싶은 곳 모아두기" : `${targetDayLabel} 에 장소 추가`}
      description={
        dayId == null
          ? "날짜는 나중에 — Plan 위쪽 목록에서 Day 로 보내기"
          : "검색 결과를 탭하면 즉시 추가됨"
      }
    >
      <div className="mt-4">
        <Input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            ready ? "장소·주소 검색…" : (error ?? "Places 로딩 중…")
          }
          disabled={!ready}
          autoComplete="off"
          enterKeyHint="search"
        />
        {error && (
          <p className="text-[var(--text-micro)] text-[var(--color-danger)] mt-1.5">
            {error}
          </p>
        )}
        {loading && query && predictions.length === 0 && (
          <p className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1.5">
            검색 중…
          </p>
        )}
        {predictions.length > 0 && (
          <ul className="mt-2 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
            {predictions.map((p) => {
              const isAdding = addingId === p.placeId;
              const isAnyAdding = addingId !== null;
              return (
                <li key={p.placeId}>
                  <button
                    type="button"
                    onClick={() => quickAddFromPrediction(p)}
                    disabled={isAnyAdding}
                    className={cn(
                      "pressable w-full text-left px-3 py-3 min-h-[56px]",
                      "flex items-center gap-3 transition",
                      "hover:bg-[var(--color-elevated)] active:bg-[var(--color-elevated)]",
                      "disabled:opacity-60 disabled:cursor-not-allowed",
                    )}
                    aria-label={`${p.mainText} ${targetDayLabel} 에 추가`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-medium text-[var(--text-body-s)] leading-tight truncate">
                          {p.mainText}
                        </span>
                        {existingWhere.has(p.placeId) && (
                          <span className="shrink-0 text-[var(--text-micro)] font-semibold text-[var(--color-amber)]">
                            {existingWhere.get(p.placeId)}
                          </span>
                        )}
                      </div>
                      <div className="text-[var(--text-micro)] text-[var(--color-text-3)] truncate mt-0.5">
                        {p.secondaryText}
                      </div>
                    </div>
                    <span
                      aria-hidden
                      className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--color-elevated)] text-[var(--color-cyan)]"
                    >
                      {isAdding ? (
                        <svg
                          viewBox="0 0 24 24"
                          className="w-4 h-4 animate-spin"
                          fill="none"
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="9"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeOpacity="0.25"
                          />
                          <path
                            d="M21 12a9 9 0 0 1-9 9"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          className="w-4 h-4"
                        >
                          <path
                            d="M12 5v14M5 12h14"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {ready && !query && predictions.length === 0 && (
          <p className="text-[var(--text-micro)] text-[var(--color-text-4)] mt-2 leading-relaxed">
            예: 이노다 커피, Kyoto Tower, 강남역
          </p>
        )}
      </div>
    </DraggableSheet>
  );
}
