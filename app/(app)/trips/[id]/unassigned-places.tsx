"use client";

// 어느 Day 에도 배치되지 않은 장소 — 예전에 기간을 줄여 Day 가 지워졌거나, 장소 추가 중
// 배치 저장이 실패한 경우 생김. 예전엔 이런 장소를 보여주는 화면이 없어 사실상 사라진 상태였음.
// 여기서 원하는 Day 끝으로 보내거나 삭제.
import { memo } from "react";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui";
import { placeLabel, placeSubLabel } from "@/lib/place-label";
import { formatDayMarker } from "@/lib/trip-helpers";
import type { TripDetail } from "@/lib/hooks/use-trip-data";

function UnassignedPlacesImpl({
  places,
  days,
  onAssign,
  onDelete,
}: {
  places: TripDetail["places"];
  days: TripDetail["days"];
  onAssign: (placeId: number, dayId: number) => void;
  onDelete: (placeId: number, label: string) => void;
}) {
  if (places.length === 0) return null;
  return (
    <section
      aria-label="배치 안 된 장소"
      className="mb-5 rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line-2)] p-3"
    >
      <h2 className="px-1 pb-2 text-[var(--text-caption)] font-semibold text-[var(--color-text-3)]">
        어느 날에도 없는 장소 {places.length}
      </h2>
      <ul className="space-y-1.5">
        {places.map((p) => {
          const label = placeLabel(p);
          const sub = placeSubLabel(p);
          return (
            <li
              key={p.id}
              className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-app)] border border-[var(--color-line)]"
            >
              <div className="flex-1 min-w-0">
                <div className="text-[var(--text-body-s)] font-medium truncate">{label}</div>
                {sub && (
                  <div className="text-[var(--text-micro)] text-[var(--color-text-3)] truncate">{sub}</div>
                )}
              </div>
              <Menu>
                <MenuTrigger asChild>
                  <button
                    type="button"
                    className="pressable tap-target shrink-0 px-2.5 h-8 rounded-[var(--radius-pill)] border border-[var(--color-cyan)] text-[var(--color-cyan)] text-[var(--text-micro)] font-semibold"
                    aria-label={`${label} 배치`}
                  >
                    Day 로 보내기
                  </button>
                </MenuTrigger>
                <MenuContent>
                  {days.map((d, i) => (
                    <MenuItem key={d.id} onSelect={() => onAssign(p.id, d.id)}>
                      Day {i + 1} · {formatDayMarker(d.date)}
                    </MenuItem>
                  ))}
                  <MenuSeparator />
                  <MenuItem tone="danger" onSelect={() => onDelete(p.id, label)}>
                    장소 삭제
                  </MenuItem>
                </MenuContent>
              </Menu>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export const UnassignedPlaces = memo(UnassignedPlacesImpl);
