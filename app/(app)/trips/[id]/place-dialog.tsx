"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence } from "motion/react";
import { useState, useEffect, useRef, useCallback } from "react";
import { usePlacesAutocomplete, inferCategory, type AutocompletePrediction } from "@/lib/hooks/use-places-autocomplete";
import { useCreatePlace, useUpdatePlace, useDeletePlace, type TripDetail } from "@/lib/hooks/use-trip-data";
import { cn } from "@/lib/utils";

type Category = "food" | "sight" | "cafe" | "stay" | "etc";
const CATEGORIES: Array<{ key: Category; label: string; dot: string }> = [
  { key: "food", label: "식당", dot: "var(--color-cat-food)" },
  { key: "sight", label: "관광", dot: "var(--color-cat-sight)" },
  { key: "cafe", label: "카페", dot: "var(--color-cat-cafe)" },
  { key: "stay", label: "숙소", dot: "var(--color-cat-stay)" },
  { key: "etc", label: "기타", dot: "var(--color-fg-muted)" },
];

type Mode = { kind: "create" } | { kind: "edit"; place: TripDetail["places"][number] };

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
  const [category, setCategory] = useState<Category>((init?.category as Category) ?? "etc");
  const [link, setLink] = useState(init?.link ?? "");
  const [notes, setNotes] = useState(init?.notes ?? "");
  const [lat, setLat] = useState<number | null>(init === null ? null : init.lat);
  const [lng, setLng] = useState<number | null>(init === null ? null : init.lng);
  const [googlePlaceId, setGooglePlaceId] = useState<string | null>(init?.googlePlaceId ?? null);

  const createMut = useCreatePlace(tripId);
  const updateMut = useUpdatePlace(tripId);
  const deleteMut = useDeletePlace(tripId);

  const { ready, predictions, loading, error, search, clear, getDetails } = usePlacesAutocomplete();

  // 디바운스 검색
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!ready || isEdit) return; // edit 모드에선 Autocomplete 비활성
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
        await updateMut.mutateAsync({ id: (mode.place as TripDetail["places"][number]).id, ...payload });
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
    if (!confirm(`'${mode.place.name}' 을 삭제할까? 이 장소가 들어간 모든 Day에서도 제거됨.`)) return;
    try {
      await deleteMut.mutateAsync(mode.place.id);
      onOpenChange(false);
    } catch {
      /* 토스트 */
    }
  }

  const pending = createMut.isPending || updateMut.isPending || deleteMut.isPending;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/60"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              onOpenAutoFocus={(e) => e.preventDefault()}
            >
              <motion.div
                className="fixed z-50 left-0 right-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[24px] bg-[color:var(--color-bg)] border-t border-[color:var(--color-border)] pb-8"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 280 }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.2 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 600) onOpenChange(false);
                }}
              >
                <div className="flex justify-center pt-3 pb-1">
                  <div className="w-10 h-1 rounded-full bg-[color:var(--color-fg-subtle)]" />
                </div>

                <div className="px-5">
                  <Dialog.Title className="text-lg font-bold mb-1">
                    {isEdit ? "장소 편집" : "장소 추가"}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    {isEdit ? "장소 정보를 수정" : "새 장소를 이 여행의 후보 풀에 추가"}
                  </Dialog.Description>

                  <form onSubmit={submit} className="space-y-4 mt-3">
                    {!isEdit && (
                      <div>
                        <label className="block text-[11px] tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
                          Google Places 검색
                        </label>
                        <input
                          type="text"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={ready ? "예: 이노다 커피, Kyoto Tower…" : (error ?? "Places 로딩 중…")}
                          disabled={!ready}
                          className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base focus:outline-none focus:border-[color:var(--color-accent-cyan)] disabled:opacity-60"
                        />
                        {error && (
                          <p className="text-[11px] text-[color:var(--color-cat-food)] mt-1">{error}</p>
                        )}
                        {loading && query && (
                          <p className="text-[11px] text-[color:var(--color-fg-muted)] mt-1">검색 중…</p>
                        )}
                        {predictions.length > 0 && (
                          <ul className="mt-2 rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] divide-y divide-[color:var(--color-border)] overflow-hidden">
                            {predictions.map((p) => (
                              <li key={p.placeId}>
                                <button
                                  type="button"
                                  onClick={() => pickPrediction(p)}
                                  className="w-full text-left px-3 py-2 hover:bg-[color:var(--color-surface-raised)]"
                                >
                                  <div className="font-medium text-sm">{p.mainText}</div>
                                  <div className="text-[11px] text-[color:var(--color-fg-muted)] truncate">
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
                      <label className="block text-[11px] tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
                        이름
                      </label>
                      <input
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base focus:outline-none focus:border-[color:var(--color-accent-cyan)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
                        주소
                      </label>
                      <input
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base focus:outline-none focus:border-[color:var(--color-accent-cyan)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
                        카테고리
                      </label>
                      <div className="flex gap-2 flex-wrap">
                        {CATEGORIES.map((c) => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => setCategory(c.key)}
                            className={cn(
                              "px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition",
                              category === c.key
                                ? "border-[color:var(--color-fg)] bg-[color:var(--color-fg)]/10"
                                : "border-[color:var(--color-border)] hover:border-[color:var(--color-fg-muted)]",
                            )}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ background: c.dot }}
                            />
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
                        링크 (선택)
                      </label>
                      <input
                        type="url"
                        value={link}
                        onChange={(e) => setLink(e.target.value)}
                        placeholder="https://…"
                        className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-base focus:outline-none focus:border-[color:var(--color-accent-cyan)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] tracking-wide uppercase text-[color:var(--color-fg-muted)] mb-1.5">
                        메모 (선택)
                      </label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={3}
                        className="w-full rounded-lg bg-[color:var(--color-surface)] border border-[color:var(--color-border)] px-3 py-2.5 text-sm focus:outline-none focus:border-[color:var(--color-accent-cyan)] resize-none"
                      />
                    </div>

                    {(lat != null && lng != null) && (
                      <p className="text-[11px] font-mono text-[color:var(--color-fg-subtle)]">
                        좌표: {lat.toFixed(4)}°N, {lng.toFixed(4)}°E
                      </p>
                    )}

                    <div className="flex gap-2 pt-2">
                      {isEdit && (
                        <button
                          type="button"
                          onClick={onDelete}
                          disabled={pending}
                          className="px-4 py-2.5 rounded-lg border border-[color:var(--color-cat-food)]/40 text-[color:var(--color-cat-food)] hover:bg-[color:var(--color-cat-food)]/10 disabled:opacity-60"
                        >
                          삭제
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={pending || !name.trim()}
                        className="flex-1 rounded-lg bg-[color:var(--color-accent-cyan)] text-[color:var(--color-bg)] font-semibold py-2.5 disabled:opacity-60"
                      >
                        {pending ? "저장 중…" : isEdit ? "저장" : "추가"}
                      </button>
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
