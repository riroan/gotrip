"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls } from "motion/react";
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
import { useToast } from "@/lib/toast";
import { Button, Input, Textarea, Label } from "@/components/ui";

type Category = "food" | "sight" | "cafe" | "stay" | "etc";

export function PlaceDialog({
  tripId,
  open,
  onOpenChange,
  dayId,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  dayId: number;
}) {
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState<Category>("etc");
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [googlePlaceId, setGooglePlaceId] = useState<string | null>(null);

  const createMut = useCreatePlace(tripId);
  const layoutMut = useLayoutMutation(tripId);
  const qc = useQueryClient();
  const { show } = useToast();

  // target Day 라벨 (토스트·헤더용)
  const targetDayLabel = (() => {
    const trip = qc.getQueryData<TripDetail>(tripKey(tripId));
    const day = trip?.days.find((d) => d.id === dayId);
    return day ? `Day ${day.order + 1}` : "Day";
  })();

  // 새 Place 를 target Day 의 끝에 DayItem 으로 추가하는 layout 패치.
  // createMut 이후 호출 — qc 에 새 Place 가 invalidate-refetch 되기 전이라도
  // placeId 만 알면 layout 만 갱신해 서버에서 reconcile.
  async function appendPlaceToTargetDay(newPlaceId: number) {
    const trip = qc.getQueryData<TripDetail>(tripKey(tripId));
    if (!trip) return;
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
  // form 펼침 여부. 기본 닫힘 — 사용자가 "직접 입력" 클릭 시 펼쳐짐.
  const [showManual, setShowManual] = useState(false);
  // 추가 중인 prediction placeId — 항목별 spinner / disabled 표시용.
  const [addingId, setAddingId] = useState<string | null>(null);

  const { ready, predictions, loading, error, search, clear, getDetails } =
    usePlacesAutocomplete();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (query.trim()) search(query);
      else clear();
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, ready, search, clear]);

  // 검색 결과 탭 → form 입력 단계 생략하고 즉시 저장. 시트는 유지하여 연속 추가 가능.
  // 카테고리/메모 등 세부 편집은 추가된 칩을 다시 탭해서 통합 편집 시트로 진입.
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
          title: `${targetDayLabel} 에 추가됨`,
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

  const reset = useCallback(() => {
    setQuery("");
    setName("");
    setAddress("");
    setCategory("etc");
    setLink("");
    setNotes("");
    setLat(null);
    setLng(null);
    setGooglePlaceId(null);
    setShowManual(false);
    clear();
  }, [clear]);

  useEffect(() => {
    if (!open) return;
    reset();
    // 시트 진입 모션 끝난 뒤 검색창 focus → 즉시 입력 가능.
    // iOS Safari 는 user gesture 외 focus 시 키보드를 띄우지 않지만
    // 데스크탑/Android 에선 흐름 단축됨.
    const t = setTimeout(() => searchInputRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, [open, reset]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      address: address.trim() || null,
      lat,
      lng,
      category,
      link: link.trim() || null,
      notes: notes.trim() || null,
      googlePlaceId,
    };
    try {
      const created = await createMut.mutateAsync(payload);
      await appendPlaceToTargetDay(created.id);
      show({
        variant: "success",
        title: `${targetDayLabel} 에 추가됨`,
        description: payload.name,
      });
      onOpenChange(false);
    } catch {
      /* 토스트는 훅에서 */
    }
  }

  const pending = createMut.isPending;

  // 드래그(스와이프-닫기)를 상단 grab 핸들에서만 시작하도록. 이전엔 sheet 전체가 drag 리스너라
  // 내용 영역 세로 스크롤과 경합해 모바일에서 스크롤이 끊기던 문제 수정.
  const dragControls = useDragControls();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild onOpenAutoFocus={(e) => e.preventDefault()}>
              <motion.div
                className="fixed z-50 left-0 right-0 bottom-0 max-h-[92dvh] flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
                style={{ boxShadow: "var(--shadow-float)" }}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 280 }}
                drag="y"
                dragControls={dragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.2 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 600)
                    onOpenChange(false);
                }}
              >
                {/* 스와이프-닫기 전용 핸들 — 여기서만 드래그 시작. 내용 영역은 네이티브 스크롤. */}
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="shrink-0 flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing touch-none"
                  style={{ touchAction: "none" }}
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                </div>

                <div
                  // 하단 패딩에 safe-area 가산: 홈 인디케이터에 저장/삭제 버튼이 가려지지 않게.
                  style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)" }}
                  className="px-5 overflow-y-auto flex-1"
                >
                  <Dialog.Title className="text-[var(--text-title)] font-bold">
                    {`${targetDayLabel} 에 장소 추가`}
                  </Dialog.Title>
                  <Dialog.Description className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1">
                    검색 결과를 탭하면 즉시 추가됨
                  </Dialog.Description>

                  {/* ── 검색 (메인 경로) ── */}
                  <div className="mt-4">
                    <Input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        ready
                          ? "장소·주소 검색…"
                          : (error ?? "Places 로딩 중…")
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
                                  <div className="font-medium text-[var(--text-body-s)] leading-tight truncate">
                                    {p.mainText}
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

                  {/* ── 직접 입력 disclosure ── */}
                  {!showManual && (
                    <button
                      type="button"
                      onClick={() => setShowManual(true)}
                      className="pressable tap-target mt-5 w-full text-left text-[var(--text-body-s)] text-[var(--color-text-3)] hover:text-[var(--color-text)] py-2 inline-flex items-center gap-2"
                    >
                      <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" aria-hidden>
                        <path
                          d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      직접 입력하기
                    </button>
                  )}

                  {showManual && (
                    <form onSubmit={submit} className="space-y-5 mt-5">
                      <div>
                        <Label htmlFor="pd-name">이름</Label>
                        <Input
                          id="pd-name"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor="pd-address" optional>
                          주소
                        </Label>
                        <Input
                          id="pd-address"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                        />
                      </div>

                      <div>
                        <Label htmlFor="pd-notes" optional>
                          메모
                        </Label>
                        <Textarea
                          id="pd-notes"
                          rows={3}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                        />
                      </div>

                      <div className="flex gap-2 pt-2">
                        <Button
                          type="submit"
                          size="md"
                          disabled={pending || !name.trim()}
                          className="flex-1"
                        >
                          {pending ? "저장 중…" : "추가"}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
