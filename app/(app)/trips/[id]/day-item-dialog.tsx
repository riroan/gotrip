"use client";

// Place + DayItem 통합 편집 시트.
// 한 row 의 정보를 한 곳에서 편집 — 이름·주소는 검색 결과에서 자동 채워지므로 read-only.
// 대신 별명(alias)으로 목록에 보일 이름을 직접 정할 수 있음.
import { useState } from "react";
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
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { formatDayMarker } from "@/lib/trip-helpers";

type Props = {
  tripId: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  item: TripDetail["days"][number]["items"][number] | null;
  place: TripDetail["places"][number] | null;
  // 다른 날로 옮기기·일정에서 빼기 (Plan 뷰가 제공). 없으면 섹션 숨김.
  days?: TripDetail["days"];
  onMoveToDay?: (itemId: number, dayId: number) => void;
  onRemoveFromDay?: (itemId: number) => void;
};

export function DayItemDialog({
  tripId,
  open,
  onOpenChange,
  item,
  place,
  days,
  onMoveToDay,
  onRemoveFromDay,
}: Props) {
  const currentDayId = days?.find((d) => d.items.some((it) => it.id === item?.id))?.id;
  const updateItem = useUpdateDayItem(tripId);
  const updatePlace = useUpdatePlace(tripId);
  const [startTime, setStartTime] = useState("");
  const [durationMin, setDurationMin] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [alias, setAlias] = useState("");

  // 시트가 열리는 순간에만 폼을 초기화 (React 권장 "prop 변화 시 state 조정" 패턴 — 렌더 중
  // 이전 값과 비교). effect 로 하면 렌더가 한 번 더 돌고, 열린 동안 백그라운드 refetch 로
  // item 이 바뀔 때마다 입력 중인 값이 덮어써졌음.
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStartTime(item?.startTime ?? "");
      setDurationMin(item?.durationMin != null ? String(item.durationMin) : "");
      setNotes(place?.notes ?? "");
      setAlias(place?.alias ?? "");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item || !place) return;
    const dur = durationMin.trim() ? Number.parseInt(durationMin, 10) : null;
    const nextNotes = notes.trim() || null;
    const nextAlias = alias.trim() || null;
    const notesChanged = nextNotes !== (place.notes ?? null);
    const aliasChanged = nextAlias !== (place.alias ?? null);
    const placeChanged = notesChanged || aliasChanged;
    try {
      const save = Promise.all([
        updateItem.mutateAsync({
          id: item.id,
          startTime: startTime.trim() || null,
          durationMin: Number.isFinite(dur) ? dur : null,
        }),
        placeChanged
          ? updatePlace.mutateAsync({
              id: place.id,
              ...(notesChanged ? { notes: nextNotes } : {}),
              ...(aliasChanged ? { alias: nextAlias } : {}),
            })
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
        <span className="block truncate">
          {place ? placeLabel(place) : "항목 편집"}
        </span>
      }
      srDescription="별명·시간·소요시간·메모 편집."
    >
      {place && placeSubLabel(place) && (
        <p className="text-[var(--text-micro)] text-[var(--color-text-4)] mt-1 truncate">
          {placeSubLabel(place)}
        </p>
      )}

      <form onSubmit={submit} className="space-y-4 mt-4">
        <div>
          <Label htmlFor="di-alias" optional>
            별명
          </Label>
          <Input
            id="di-alias"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            maxLength={100}
            enterKeyHint="done"
            // 원래 이름을 placeholder 로 — 비워두면 이 이름이 그대로 쓰인다는 힌트.
            placeholder={place?.name ? `예: 우리 숙소 (기본: ${place.name})` : "예: 우리 숙소"}
          />
        </div>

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

      {/* 다른 날로 옮기기 — 긴 일정에서 드래그 대신 (Wanderlog "Move to day").
          옮기면 입력 중인 시간·메모는 저장되지 않으므로 시트를 닫음. */}
      {item && days && (onMoveToDay || onRemoveFromDay) && (
        <section className="mt-6 pt-5 border-t border-[var(--color-line)]">
          {onMoveToDay && days.length > 1 && (
          <>
          <h3 className="text-[var(--text-caption)] font-semibold text-[var(--color-text-3)] mb-2">
            다른 날로 옮기기
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {days.map((d, i) => {
              const current = d.id === currentDayId;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={current}
                  onClick={() => {
                    onMoveToDay(item.id, d.id);
                    onOpenChange(false);
                  }}
                  aria-label={`Day ${i + 1} ${formatDayMarker(d.date)} 로 옮기기`}
                  className={
                    current
                      ? "px-2.5 h-8 rounded-[var(--radius-pill)] text-[var(--text-micro)] font-mono font-bold bg-[var(--color-cyan)] text-[var(--color-app)]"
                      : "pressable tap-target px-2.5 h-8 rounded-[var(--radius-pill)] text-[var(--text-micro)] font-mono border border-[var(--color-line-2)] text-[var(--color-text-2)] hover:text-[var(--color-text)] hover:bg-[var(--color-elevated)]"
                  }
                >
                  D{i + 1} · {formatDayMarker(d.date)}
                </button>
              );
            })}
          </div>
          </>
          )}
          {onRemoveFromDay && (
            <button
              type="button"
              onClick={() => {
                onRemoveFromDay(item.id);
                onOpenChange(false);
              }}
              className="pressable tap-target mt-3 text-[var(--text-caption)] text-[var(--color-text-3)] hover:text-[var(--color-text)] underline-offset-4 hover:underline"
            >
              일정에서 빼기 (장소는 &ldquo;어느 날에도 없는 장소&rdquo;에 남음)
            </button>
          )}
        </section>
      )}
    </DraggableSheet>
  );
}
