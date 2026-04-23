"use client";

// Day 에 배치된 DayItem 의 시간·소요시간·메모 편집 시트.
// Place 자체(이름/주소/카테고리)는 별도 PlaceDialog.
import * as Dialog from "@radix-ui/react-dialog";
import { motion, AnimatePresence } from "motion/react";
import { useState, useEffect } from "react";
import {
  useUpdateDayItem,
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
  const update = useUpdateDayItem(tripId);
  const [startTime, setStartTime] = useState("");
  const [durationMin, setDurationMin] = useState<string>("");
  const [memo, setMemo] = useState("");

  useEffect(() => {
    if (!open || !item) return;
    setStartTime(item.startTime ?? "");
    setDurationMin(item.durationMin != null ? String(item.durationMin) : "");
    setMemo(item.memo ?? "");
  }, [open, item]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const dur = durationMin.trim() ? Number.parseInt(durationMin, 10) : null;
    try {
      await update.mutateAsync({
        id: item.id,
        startTime: startTime.trim() || null,
        durationMin: Number.isFinite(dur) ? dur : null,
        memo: memo.trim() || null,
      });
      onOpenChange(false);
    } catch {
      /* toast from hook */
    }
  }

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
                className="fixed z-50 left-0 right-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[28px] bg-[var(--color-overlay)] border-t border-[var(--color-line-2)] pb-8"
                style={{ boxShadow: "var(--shadow-float)" }}
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 280 }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.2 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 600)
                    onOpenChange(false);
                }}
              >
                <div className="flex justify-center pt-3 pb-1">
                  <div className="w-10 h-1 rounded-full bg-[var(--color-text-4)]" />
                </div>

                <div className="px-5">
                  <Dialog.Title className="text-[var(--text-title)] font-bold truncate">
                    {place?.name ?? "항목 편집"}
                  </Dialog.Title>
                  <Dialog.Description className="text-[var(--text-micro)] text-[var(--color-text-3)] mt-1">
                    이 Day 의 시간·메모. 장소 자체는 후보지에서 편집.
                  </Dialog.Description>

                  <form onSubmit={submit} className="space-y-5 mt-5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="di-time">시작 시간 (현지)</Label>
                        <Input
                          id="di-time"
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                        />
                      </div>
                      <div>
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
                      <Label htmlFor="di-memo" optional>
                        메모 (이 방문 한정)
                      </Label>
                      <Textarea
                        id="di-memo"
                        rows={3}
                        value={memo}
                        onChange={(e) => setMemo(e.target.value)}
                        placeholder="예: 대기 길면 스킵, 2층 좌석"
                      />
                    </div>

                    <Button
                      type="submit"
                      size="md"
                      full
                      disabled={update.isPending}
                    >
                      {update.isPending ? "저장 중…" : "저장"}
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
