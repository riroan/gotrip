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
  useUpdatePlace,
  useDeletePlace,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";
import { Button, Input, Textarea, Label, useConfirm } from "@/components/ui";

type Category = "food" | "sight" | "cafe" | "stay" | "etc";
const CATEGORIES: Array<{ key: Category; label: string; dot: string }> = [
  { key: "food", label: "식당", dot: "var(--color-food)" },
  { key: "sight", label: "관광", dot: "var(--color-sight)" },
  { key: "cafe", label: "카페", dot: "var(--color-cafe)" },
  { key: "stay", label: "숙소", dot: "var(--color-stay)" },
  { key: "etc", label: "기타", dot: "var(--color-text-3)" },
];

type Mode =
  | { kind: "create" }
  | { kind: "edit"; place: TripDetail["places"][number] };

export function PlaceDialog({
  tripId,
  open,
  onOpenChange,
  mode,
}: {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: Mode;
}) {
  const isEdit = mode.kind === "edit";
  const init = isEdit ? mode.place : null;

  const [query, setQuery] = useState("");
  const [name, setName] = useState(init?.name ?? "");
  const [address, setAddress] = useState(init?.address ?? "");
  const [category, setCategory] = useState<Category>(
    (init?.category as Category) ?? "etc",
  );
  const [link, setLink] = useState(init?.link ?? "");
  const [notes, setNotes] = useState(init?.notes ?? "");
  const [lat, setLat] = useState<number | null>(init === null ? null : init.lat);
  const [lng, setLng] = useState<number | null>(init === null ? null : init.lng);
  const [googlePlaceId, setGooglePlaceId] = useState<string | null>(
    init?.googlePlaceId ?? null,
  );

  const createMut = useCreatePlace(tripId);
  const updateMut = useUpdatePlace(tripId);
  const deleteMut = useDeletePlace(tripId);
  const confirm = useConfirm();

  const { ready, predictions, loading, error, search, clear, getDetails } =
    usePlacesAutocomplete();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready || isEdit) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (query.trim()) search(query);
      else clear();
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, ready, isEdit, search, clear]);

  const pickPrediction = useCallback(
    async (p: AutocompletePrediction) => {
      const details = await getDetails(p.placeId);
      if (!details) return;
      setName(details.name || p.mainText);
      setAddress(details.address ?? p.secondaryText ?? "");
      setLat(details.lat ?? null);
      setLng(details.lng ?? null);
      setGooglePlaceId(details.placeId);
      setCategory(inferCategory(details.types));
      setQuery("");
      clear();
    },
    [getDetails, clear],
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
    clear();
  }, [clear]);

  useEffect(() => {
    if (open && mode.kind === "create") reset();
    if (open && mode.kind === "edit") {
      const p = mode.place;
      setName(p.name);
      setAddress(p.address ?? "");
      setCategory((p.category as Category) ?? "etc");
      setLink(p.link ?? "");
      setNotes(p.notes ?? "");
      setLat(p.lat ?? null);
      setLng(p.lng ?? null);
      setGooglePlaceId(p.googlePlaceId ?? null);
    }
  }, [open, mode, reset]);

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
      if (isEdit) {
        await updateMut.mutateAsync({
          id: (mode.place as TripDetail["places"][number]).id,
          ...payload,
        });
      } else {
        await createMut.mutateAsync(payload);
      }
      onOpenChange(false);
    } catch {
      /* 토스트는 훅에서 */
    }
  }

  async function onDelete() {
    if (!isEdit) return;
    const ok = await confirm({
      title: `"${mode.place.name}" 을 삭제할까?`,
      description:
        "이 장소가 배치된 모든 Day에서도 함께 제거됨. 되돌릴 수 없음.",
      confirmLabel: "삭제",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteMut.mutateAsync(mode.place.id);
      onOpenChange(false);
    } catch {
      /* 토스트 */
    }
  }

  const pending =
    createMut.isPending || updateMut.isPending || deleteMut.isPending;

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

                <div className="px-5 pb-8 overflow-y-auto flex-1">
                  <Dialog.Title className="text-[var(--text-title)] font-bold mb-1">
                    {isEdit ? "장소 편집" : "장소 추가"}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    {isEdit
                      ? "장소 정보를 수정"
                      : "새 장소를 이 여행의 후보 풀에 추가"}
                  </Dialog.Description>

                  <form onSubmit={submit} className="space-y-5 mt-4">
                    {!isEdit && (
                      <div>
                        <Label>Google Places 검색</Label>
                        <Input
                          type="text"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={
                            ready
                              ? "예: 이노다 커피, Kyoto Tower…"
                              : (error ?? "Places 로딩 중…")
                          }
                          disabled={!ready}
                        />
                        {error && (
                          <p className="text-[var(--text-micro)] text-[var(--color-danger)] mt-1.5">
                            {error}
                          </p>
                        )}
                        {loading && query && (
                          <p className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1.5">
                            검색 중…
                          </p>
                        )}
                        {predictions.length > 0 && (
                          <ul className="mt-2 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-surface)] divide-y divide-[var(--color-line)] overflow-hidden">
                            {predictions.map((p) => (
                              <li key={p.placeId}>
                                <button
                                  type="button"
                                  onClick={() => pickPrediction(p)}
                                  className="w-full text-left px-3 py-2.5 hover:bg-[var(--color-elevated)] transition"
                                >
                                  <div className="font-medium text-[var(--text-body-s)] leading-tight">
                                    {p.mainText}
                                  </div>
                                  <div className="text-[var(--text-micro)] text-[var(--color-text-3)] truncate mt-0.5">
                                    {p.secondaryText}
                                  </div>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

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
                      <Label>카테고리</Label>
                      <div className="flex gap-1.5 flex-wrap">
                        {CATEGORIES.map((c) => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => setCategory(c.key)}
                            className={cn(
                              "pressable px-3 h-8 rounded-[var(--radius-pill)] text-[var(--text-caption)] font-semibold border inline-flex items-center gap-1.5 transition-colors",
                              category === c.key
                                ? "border-[var(--color-text-2)] bg-[var(--color-elevated)] text-[var(--color-text)]"
                                : "border-[var(--color-line)] text-[var(--color-text-3)] hover:border-[var(--color-line-2)] hover:text-[var(--color-text-2)]",
                            )}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ background: c.dot }}
                            />
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="pd-link" optional>
                        링크
                      </Label>
                      <Input
                        id="pd-link"
                        type="url"
                        value={link}
                        onChange={(e) => setLink(e.target.value)}
                        placeholder="https://…"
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

                    {lat != null && lng != null && (
                      <p className="text-[var(--text-micro)] font-mono text-[var(--color-text-4)] tabular-nums">
                        좌표 · {lat.toFixed(4)}°N {lng.toFixed(4)}°E
                      </p>
                    )}

                    <div className="flex gap-2 pt-2">
                      {isEdit && (
                        <Button
                          type="button"
                          variant="danger"
                          size="md"
                          onClick={onDelete}
                          disabled={pending}
                        >
                          삭제
                        </Button>
                      )}
                      <Button
                        type="submit"
                        size="md"
                        disabled={pending || !name.trim()}
                        className="flex-1"
                      >
                        {pending ? "저장 중…" : isEdit ? "저장" : "추가"}
                      </Button>
                    </div>
                  </form>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
