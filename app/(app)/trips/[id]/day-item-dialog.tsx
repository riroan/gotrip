"use client";

// Place + DayItem 통합 편집 시트.
// 한 row 의 정보를 한 곳에서 편집 — 이름·주소는 검색 결과에서 자동 채워지므로 read-only.
import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence, useDragControls } from "motion/react";
import { useState, useEffect } from "react";
import {
  useUpdateDayItem,
  useUpdatePlace,
  type TripDetail,
} from "@/lib/hooks/use-trip-data";
import { Button, Input, Textarea, Label } from "@/components/ui";

type Props = {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  item: TripDetail["days"][number]["items"][number] | null;
  place: TripDetail["places"][number] | null;
};

export function DayItemDialog({
  tripId,
  open,
  onOpenChange,
  item,
  place,
}: Props) {
  const updateItem = useUpdateDayItem(tripId);
  const updatePlace = useUpdatePlace(tripId);
  const [startTime, setStartTime] = useState("");
  const [durationMin, setDurationMin] = useState<string>("");
  const [notes, setNotes] = useState("");
  // 드래그(스와이프-닫기)는 상단 grab 핸들 전용. 내용 영역은 네이티브 스크롤.
  const dragControls = useDragControls();

  useEffect(() => {
    if (!open) return;
    setStartTime(item?.startTime ?? "");
    setDurationMin(item?.durationMin != null ? String(item.durationMin) : "");
    setNotes(place?.notes ?? "");
  }, [open, item, place]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item || !place) return;
    const dur = durationMin.trim() ? Number.parseInt(durationMin, 10) : null;
    const nextNotes = notes.trim() || null;
    const placeChanged = nextNotes !== (place.notes ?? null);
    try {
      await Promise.all([
        updateItem.mutateAsync({
          id: item.id,
          startTime: startTime.trim() || null,
          durationMin: Number.isFinite(dur) ? dur : null,
        }),
        placeChanged
          ? updatePlace.mutateAsync({ id: place.id, notes: nextNotes })
          : Promise.resolve(),
      ]);
      onOpenChange(false);
    } catch {
      /* toast from hook */
    }
  }

  const pending = updateItem.isPending || updatePlace.isPending;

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
                className="fixed z-50 left-0 right-0 bottom-0 max-h-[88dvh] flex flex-col rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)]"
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
                <div
                  onPointerDown={(e) => dragControls.start(e)}
                  className="shrink-0 flex justify-center pt-3 pb-2 cursor-grab active:cursor-grabbing touch-none"
                  style={{ touchAction: "none" }}
                >
                  <div className="w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                </div>

                <div
                  // 하단 패딩에 safe-area 가산: 홈 인디케이터에 저장 버튼이 가려지지 않게.
                  style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)" }}
                  className="px-5 overflow-y-auto flex-1"
                >
                  <Dialog.Title className="text-[var(--text-title)] font-bold truncate">
                    {place?.name ?? "항목 편집"}
                  </Dialog.Title>
                  {place?.address && (
                    <p className="text-[var(--text-micro)] text-[var(--color-text-4)] mt-1 truncate">
                      {place.address}
                    </p>
                  )}
                  <Dialog.Description className="sr-only">
                    시간·소요시간·메모 편집.
                  </Dialog.Description>

                  <form onSubmit={submit} className="space-y-4 mt-4">
                    {/* type=time / number 외관을 globals.css 에서 normalize 했으므로
                        모바일에서도 2열 배치 가능. */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <Label htmlFor="di-time">시작 시간 (현지)</Label>
                        <Input
                          id="di-time"
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                        />
                      </div>
                      <div className="min-w-0">
                        <Label htmlFor="di-dur">소요 (분)</Label>
                        <Input
                          id="di-dur"
                          type="number"
                          min={0}
                          max={1440}
                          step={5}
                          value={durationMin}
                          onChange={(e) => setDurationMin(e.target.value)}
                          placeholder="90"
                        />
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="di-notes" optional>
                        메모
                      </Label>
                      <Textarea
                        id="di-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    <Button
                      type="submit"
                      size="md"
                      full
                      disabled={pending}
                    >
                      {pending ? "저장 중…" : "저장"}
                    </Button>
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
