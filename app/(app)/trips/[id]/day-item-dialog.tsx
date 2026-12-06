"use client";

// Place + DayItem 통합 편집 시트.
// 한 row 의 정보를 한 곳에서 편집 — 이름·주소는 검색 결과에서 자동 채워지므로 read-only.
import { useState, useEffect } from "react";
import {
  useUpdateDayItem,
  useUpdatePlace,
  type TripDetail,
  settleUnlessOffline,
  isBusy,
} from "@/lib/hooks/use-trip-data";
import {
  Button,
  Input,
  Textarea,
  Label,
  DraggableSheet,
} from "@/components/ui";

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
      const save = Promise.all([
        updateItem.mutateAsync({
          id: item.id,
          startTime: startTime.trim() || null,
          durationMin: Number.isFinite(dur) ? dur : null,
        }),
        placeChanged
          ? updatePlace.mutateAsync({ id: place.id, notes: nextNotes })
          : Promise.resolve(),
      ]);
      await settleUnlessOffline(save);
      onOpenChange(false);
    } catch {
      /* toast from hook */
    }
  }

  const pending = isBusy(updateItem) || isBusy(updatePlace);

  return (
    <DraggableSheet
      open={open}
      onOpenChange={onOpenChange}
      maxHeightDvh={88}
      title={
        <span className="block truncate">{place?.name ?? "항목 편집"}</span>
      }
      srDescription="시간·소요시간·메모 편집."
    >
      {place?.address && (
        <p className="text-[var(--text-micro)] text-[var(--color-text-4)] mt-1 truncate">
          {place.address}
        </p>
      )}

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

        <Button type="submit" size="md" full disabled={pending}>
          {pending ? "저장 중…" : "저장"}
        </Button>
      </form>
    </DraggableSheet>
  );
}
